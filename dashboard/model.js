/* Token Radar model radar-5: implied value = launch value (fitted on traded tokens) x token odds (peers' record).
   main.ts runs this file to write board.json; the page runs it again on the raw snapshot. No imports. */
(function (root) {
  'use strict';
  var VERSION = 'radar-5';
  var DAY = 86400000;
  var WRAPPER_CATEGORIES = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  var EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
  var VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  var WRAPPED = /\b(wrapped|staked|staking)\b/i;
  var P = { catK: 6, ridge: 1, folds: 10, keepGain: 0.01, gMin: -0.5, gMax: 1, deposit: 10000, dropShare: 0.07, weeks: 12, risk: 0.01, farmPerHour: 25, exitDrop: 0.25 };
  var GAS = { Ethereum: 3.5, Bitcoin: 2, Tron: 0.6, Cardano: 0.2, Solana: 0.01, Sui: 0.01, Aptos: 0.01, Near: 0.01, Ripple: 0.01, Stellar: 0.01, TON: 0.05 };
  var L2 = /^(Arbitrum|Base|Optimism|Polygon|Linea|Scroll|zkSync Era|Unichain|Blast|Mantle|Ink|Katana|Sonic|Plasma|Monad|Hyperliquid L1|Binance|Avalanche|Berachain|Sei|Celo|xDai|Robinhood Chain|Arc|X Layer|Hemi|Plume Mainnet|Fantom|Flare|Starknet)$/;
  function gasOf(c) { return Object.prototype.hasOwnProperty.call(GAS, c) ? GAS[c] : L2.test(c) ? 0.08 : 0.25; }

  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function sorted(xs) { return xs.slice().sort(function (a, b) { return a - b; }); }
  function quantile(xs, q) { var s = sorted(xs), at = (s.length - 1) * q, lo = Math.floor(at); return s[lo] + (s[Math.ceil(at)] - s[lo]) * (at - lo); }
  function median(xs) { return quantile(xs, 0.5); }
  function mean(xs) { var t = 0; xs.forEach(function (x) { t += x; }); return t / xs.length; }
  function solve(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      var t = M[c]; M[c] = M[piv]; M[piv] = t;
      for (r = c + 1; r < n; r++) { var f = M[r][c] / M[c][c]; for (var k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    var x = new Array(n);
    for (r = n - 1; r >= 0; r--) { var s = M[r][n]; for (k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
    return x;
  }
  /** Weighted ridge least squares; the intercept is not shrunk. */
  function ridgeFit(X, y, w, lam) {
    var d = X[0].length, A = [], b = [];
    for (var i = 0; i < d; i++) { A.push(new Array(d).fill(0)); b.push(0); }
    X.forEach(function (x, n) { var wn = w ? w[n] : 1; for (var i = 0; i < d; i++) { b[i] += wn * x[i] * y[n]; for (var j = 0; j < d; j++) A[i][j] += wn * x[i] * x[j]; } });
    for (i = 1; i < d; i++) A[i][i] += lam;
    return solve(A, b);
  }
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function hasToken(p) { return p.gecko_id !== null || p.symbol !== null; }
  function catOf(p) { return p.category === null ? 'Uncategorized' : p.category; }
  function daysOf(p, asOf) { return p.listed_at ? Math.max(0, Math.round((Date.parse(asOf) - Date.parse(p.listed_at + 'T00:00:00Z')) / DAY)) : null; }
  function growth(p) { return p.change_7d === null ? 0 : clamp(p.change_7d / 100, P.gMin, P.gMax); }
  /** The house's watchlist rule, applied at every size. */
  function wrapperReason(p) {
    var c = p.category;
    if (c === 'Bridge' || c === 'Canonical Bridge') return ['bridge', 'category ' + c];
    if (c === 'CEX' || EXCHANGE.test(p.name)) return ['exchange', c === 'CEX' ? 'category CEX' : 'named for an exchange'];
    if (WRAPPER_CATEGORIES.indexOf(c) >= 0) return ['stake', 'category ' + c];
    if (VERSIONED.test(p.name)) return ['wrapped', 'a versioned deployment'];
    if (WRAPPED.test(p.name)) return ['wrapped', 'a wrapped or staked product'];
    return null;
  }

  var VTERMS = [
    { key: 'size', label: 'size curve, ln TVL' },
    { key: 'cat', label: 'category effect, shrunk' },
    { key: 'growth', label: '7-day TVL growth' },
    { key: 'age', label: 'years tracked, ln' },
    { key: 'chains', label: 'chain count, ln' }
  ];
  function vrow(q, spec) {
    var x = [1];
    if (spec.size) x.push(q.lt);
    if (spec.growth) x.push(q.g);
    if (spec.age) x.push(q.la);
    if (spec.chains) x.push(q.lc);
    return x;
  }
  /** Predictor of ln(mcap) fitted on `train`; without the size term cap/TVL is flat. */
  function fitValue(train, spec) {
    var X = train.map(function (q) { return vrow(q, spec); });
    var y = train.map(function (q) { return spec.size ? q.y : q.y - q.lt; });
    var beta = ridgeFit(X, y, null, 1e-6);
    var base = function (q) { return dot(beta, vrow(q, spec)) + (spec.size ? 0 : q.lt); };
    var off = {}, n = {};
    if (spec.cat) {
      train.forEach(function (q) { var r = q.y - base(q); off[q.cat] = (off[q.cat] || 0) + r; n[q.cat] = (n[q.cat] || 0) + 1; });
      for (var c in off) off[c] = off[c] / (n[c] + P.catK);
    }
    var f = function (q) { return base(q) + (spec.cat && off[q.cat] ? off[q.cat] : 0); };
    f.beta = beta; f.off = off; f.n = n;
    return f;
  }
  function miss(errs) { return Math.exp(median(errs.map(Math.abs))); }
  function walkSplit(S) {
    var dated = S.filter(function (q) { return q.listed; }).sort(function (a, b) { return a.listed < b.listed ? -1 : a.listed > b.listed ? 1 : a.slug < b.slug ? -1 : 1; });
    var cut = Math.floor(dated.length * 2 / 3);
    return { train: S.filter(function (q) { return !q.listed; }).concat(dated.slice(0, cut)), test: dated.slice(cut) };
  }
  /** Leave-one-out, and walk-forward: fit on the older two thirds by listing day, test the newest third. */
  function vTests(T, spec) {
    var loo = T.map(function (q, i) { return q.y - fitValue(T.filter(function (_, j) { return j !== i; }), spec)(q); });
    var split = walkSplit(T), f = fitValue(split.train, spec);
    return { loo: miss(loo), wf: miss(split.test.map(function (q) { return q.y - f(q); })), looRes: loo,
      wfRes: split.test.map(function (q) { return q.y - f(q); }), wfTrainRes: split.train.map(function (q) { return q.y - f(q); }) };
  }

  var OTERMS = [
    { key: 'age', label: 'years tracked, ln' },
    { key: 'cat', label: 'category token share, shrunk' },
    { key: 'size', label: 'size, ln TVL' },
    { key: 'growth', label: '7-day TVL growth' },
    { key: 'chains', label: 'chain count, ln' }
  ];
  function orow(q, spec, z) {
    var x = [1];
    if (spec.age) x.push((q.la - z.la[0]) / z.la[1]);
    if (spec.cat) x.push(q.cs);
    if (spec.size) x.push((q.lt - z.lt[0]) / z.lt[1]);
    if (spec.growth) x.push((q.g - z.g[0]) / z.g[1]);
    if (spec.chains) x.push((q.lc - z.lc[0]) / z.lc[1]);
    return x;
  }
  function zstats(S) {
    var z = {};
    ['la', 'lt', 'g', 'lc'].forEach(function (k) {
      var xs = S.map(function (q) { return q[k]; }), m = mean(xs), sd = Math.sqrt(mean(xs.map(function (x) { return (x - m) * (x - m); }))) || 1;
      z[k] = [m, sd];
    });
    return z;
  }
  /** Category token share as logits, from training rows only, each row leaving itself out. */
  function catShare(train, S) {
    var k = {}, n = {}, inTrain = {}, base = mean(train.map(function (q) { return q.t; }));
    train.forEach(function (q) { k[q.cat] = (k[q.cat] || 0) + q.t; n[q.cat] = (n[q.cat] || 0) + 1; inTrain[q.slug] = true; });
    S.forEach(function (q) {
      var self = inTrain[q.slug], kk = (k[q.cat] || 0) - (self ? q.t : 0), nn = (n[q.cat] || 0) - (self ? 1 : 0);
      var s = (kk + P.catK * base) / (nn + P.catK);
      q.cs = Math.log(s / (1 - s));
    });
  }
  /** IRLS with a ridge on every slope. */
  function fitOdds(train, spec) {
    var z = zstats(train), X = train.map(function (q) { return orow(q, spec, z); }), y = train.map(function (q) { return q.t; });
    var beta = X[0].map(function () { return 0; });
    for (var it = 0; it < 25; it++) {
      var w = [], zz = [];
      X.forEach(function (x, i) { var e = dot(beta, x), p = clamp(sigmoid(e), 1e-6, 1 - 1e-6); w.push(p * (1 - p)); zz.push(e + (y[i] - p) / (p * (1 - p))); });
      beta = ridgeFit(X, zz, w, P.ridge);
    }
    var f = function (q) { return sigmoid(dot(beta, orow(q, spec, z))); };
    f.beta = beta; f.z = z;
    return f;
  }
  function brier(S, f) { return mean(S.map(function (q) { var e = f(q) - q.t; return e * e; })); }
  function called(S, f) { return mean(S.map(function (q) { return (f(q) >= 0.5 ? 1 : 0) === q.t ? 1 : 0; })); }
  /** Ten-fold (rows dealt by slug order) and walk-forward Brier scores. */
  function oTests(S, spec) {
    var preds = {};
    for (var k = 0; k < P.folds; k++) {
      var tr = S.filter(function (_, i) { return i % P.folds !== k; }), te = S.filter(function (_, i) { return i % P.folds === k; });
      catShare(tr, te);
      var f = fitOdds(tr, spec);
      te.forEach(function (q) { preds[q.slug] = f(q); });
    }
    var cvf = function (q) { return preds[q.slug]; };
    var split = walkSplit(S);
    catShare(split.train, S);
    var g = fitOdds(split.train, spec);
    return { cv: brier(S, cvf), wf: brier(split.test, g), wfCalled: called(split.test, g) };
  }

  /** Forward selection: walk the terms in order, keep one only if both held-out scores improve. */
  function select(terms, test, better) {
    var spec = {}, cur = test(spec), steps = [{ label: 'baseline', res: cur, kept: true }];
    terms.forEach(function (t) {
      var trial = Object.assign({}, spec); trial[t.key] = true;
      var r = test(trial), keep = better(r, cur);
      steps.push({ key: t.key, label: t.label, res: r, kept: keep });
      if (keep) { spec = trial; cur = r; }
    });
    return { spec: spec, best: cur, steps: steps };
  }

  var ARCH = [
    ['vault', /^(Risk Curators|Onchain Capital Allocator|Yield|Yield Aggregator|Liquidity Manager|Leveraged Farming|Farm|Options Vault|Indexes)$/, 'Deposit USDC into NAME\'s largest stablecoin vault on CHAIN and keep the vault shares in this wallet', 'Add a small top-up to the same vault', 'Redeem the vault shares for'],
    ['lend', /^(Lending|Uncollateralized Lending|Collateral Markets|CDP Manager|Collateral Management)$/, 'Supply USDC to NAME on CHAIN, then borrow 20% of it against the supply (health factor above 2)', 'Repay and re-borrow the loan', 'Repay the loan, then withdraw'],
    ['stable', /^(CDP|Dual-Token Stablecoin|Stablecoin Wrapper|Algo-Stables|Stablecoin Issuer|Reserve Currency)$/, 'Mint or buy NAME\'s stablecoin on CHAIN and put it in its savings or staking module', 'Claim the accrued yield and re-deposit it', 'Redeem or sell back'],
    ['dex', /^(Dexs)$/, 'Add liquidity to a stablecoin pair on NAME on CHAIN (near-zero impermanent loss)', 'Make two swaps of about $50 through NAME\'s own router', 'Remove the liquidity:'],
    ['perp', /^(Derivatives|Options|Interest Rate Derivatives|Prediction Market|Basis Trading|Synthetics)$/, 'Deposit USDC on NAME on CHAIN: most into its liquidity vault, $200 kept as margin', 'Open and close one 1x position of about $100', 'Close any position and withdraw'],
    ['rwa', /^(RWA|CeDeFi|OTC Marketplace)$/, 'Pass NAME\'s KYC, then subscribe USDC into its tokenised fund on CHAIN (skip if KYC is closed to you)', 'Check the published NAV against your balance', 'Redeem at NAV (queues can take days):'],
    ['stake', /^(Restaking|Staking Pool|Anchor BTC|Decentralized BTC)$/, 'Stake the native asset through NAME on CHAIN and keep the receipt token in this wallet', 'Compound or restake the rewards', 'Unstake (a cooldown may apply):']
  ];
  var USE = ['use', null, 'Make NAME\'s core action on CHAIN with the deposit (deposit, mint or pay: whatever its app leads with)', 'Repeat the core action with a small amount', 'Withdraw'];
  function archOf(cat) { for (var i = 0; i < ARCH.length; i++) if (ARCH[i][1].test(cat)) return ARCH[i]; return USE; }
  function money(n) { return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function big(n) { return n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : '$' + Math.round(n / 1e3) + 'K'; }

  /** The plan at a deposit, drop share and horizon: cost, time, expected drop, verdict, all from this row's own figures. */
  function farm(r, o) {
    o = o || {};
    var D = o.deposit === 'tvl' ? Math.max(100, Math.round(r.tvl * 0.0002)) : +o.deposit || P.deposit, share = +o.dropShare || P.dropShare, weeks = +o.weeks || (r.days === null ? P.weeks : r.days < 180 ? 16 : r.days > 730 ? 8 : P.weeks);
    var near = r.chains.slice(0, 3);
    var chain = near.slice().sort(function (a, b) { return gasOf(a) - gasOf(b) || near.indexOf(a) - near.indexOf(b); })[0] || 'Ethereum';
    var gas = gasOf(chain), A = archOf(r.category), days = weeks * 7, usd = '$' + D.toLocaleString('en-US');
    var fill = function (s) { return s.replace(/NAME/g, r.name).replace(/CHAIN/g, chain); };
    var bridge = chain === 'Ethereum' ? 0 : 1 + D * 0.0005, ofTvl = D / r.tvl * 100, exitAt = r.tvl * (1 - P.exitDrop);
    var steps = [
      { when: 'Day 0', do: 'Fund a fresh wallet that holds only this farm and move ' + usd + ' of USDC to ' + chain + (chain === 'Ethereum' ? '' : ' through a canonical or major bridge') + '. Open ' + r.name + ' from its DefiLlama listing, never from a reply or an ad.', cost: bridge + gas, min: 15 },
      { when: 'Day 0', do: fill(A[2]) + ': ' + usd + ', approve and deposit. That is ' + (ofTvl < 0.01 ? ofTvl.toPrecision(1) : ofTvl.toFixed(2)) + '% of its ' + big(r.tvl) + ' TVL, the share of any drop it earns.', cost: gas * (A[0] === 'dex' ? 3 : 2), min: A[0] === 'rwa' ? 60 : 10 },
      { when: 'Weekly ×' + weeks, do: fill(A[3]) + ' once a week, and log the transaction hash and any points shown, so a later claim can be checked against what you did.', cost: gas * (A[0] === 'dex' || A[0] === 'perp' ? 2 : 1) * weeks, min: 6 * weeks },
      { when: 'Any day', do: 'Exit early if its DefiLlama TVL falls under ' + big(exitAt) + ' (' + Math.round(P.exitDrop * 100) + '% below ' + big(r.tvl) + ' in a week; 7-day change now ' + (r.chg === null ? 'unreported' : (r.chg >= 0 ? '+' : '') + r.chg.toFixed(1) + '%' + (r.chg <= -20 ? ', already near it: start only if next week holds' : '')) + ') or a token claim opens; claim only from the official domain and never pay to claim.', cost: 0, min: 0 },
      { when: 'Day ' + days, do: fill(A[4] || 'Withdraw') + ' the ' + usd + ' and bridge it back: ' + days + ' days held' + (r.days === null ? '' : ', ' + (r.days < 180 ? 'longer: a young protocol counts early users longest' : r.days > 730 ? 'shorter: ' + (r.days / 365).toFixed(1) + ' years with no token, so a cheap test' : 'a typical points season')) + '.', cost: gas * 2 + bridge, min: 20 }
    ];
    var fees = 0, active = 0;
    steps.forEach(function (s) { s.cost = Math.round(s.cost * 100) / 100; fees += s.cost; active += s.min; });
    // The drop yields value × share / TVL a year on any deposit. Under P.risk no size pays; over it, fees set the smallest that does.
    var yld = r.value * share / r.tvl, per = days / 365, br = chain === 'Ethereum' ? 0 : 0.001, slope = (yld - P.risk) * per - br, fixed = fees - D * br, hours = Math.round(active / 6) / 10;
    var capital = D * P.risk * per, drop = D * yld * per, net = drop - fees - capital, perHour = net / hours;
    var verdict = net < 0 ? 'SKIP' : perHour >= P.farmPerHour ? 'FARM' : 'MARGINAL', h = '$' + P.farmPerHour + '/h';
    var up = function (n) { return slope > 0 ? Math.ceil(n / slope / 100) * 100 : null; }, beDep = up(fixed), farmDep = up(fixed + P.farmPerHour * hours);
    var at = function (n) { return '$' + n.toLocaleString('en-US'); }, yt = 'the drop yields ' + pctOf(yld) + ' a year';
    var why = slope <= 0 ? 'No deposit size pays: ' + yt + ', under the ' + pctOf(P.risk) + ' risk charge' + (br ? ' plus bridging' : '') + '.'
      : (verdict === 'SKIP' ? 'Pays from about ' + at(beDep) + '; ' + h + ' from ' + at(farmDep) : verdict === 'MARGINAL' ? 'Pays, but under ' + h + '; reaches it from about ' + at(farmDep) : 'Clears ' + h + '; pays from about ' + at(beDep)) + ' (' + yt + ').';
    steps.push({ when: 'Budget', do: 'All in: ' + money(fees) + ' of gas and fees and a ' + money(capital) + ' risk charge (' + pctOf(P.risk) + ' a year above what the deposit earns, for ' + days + ' days) against an expected drop of ' + money(drop) + ': ' + Math.round(share * 100) + '% of the implied value, times your share of a year of its dollar-days. Net ' + money(net) + ', ' + money(perHour) + ' an hour over ' + hours.toFixed(1) + ' h: ' + verdict + '. ' + why, cost: 0, min: 0 });
    return { chain: chain, gas: gas, arch: A[0], deposit: D, days: days, weeks: weeks, share: share, steps: steps, fees: Math.round(fees * 100) / 100, capital: capital, drop: drop, net: net, hours: hours, perHour: perHour, verdict: verdict, yld: yld, beDep: beDep, farmDep: farmDep, why: why, exitAt: exitAt };
  }
  function pctOf(x) { return (x * 100 < 1 ? (x * 100).toFixed(2) : (x * 100).toFixed(1)).replace(/\.?0+$/, '') + '%'; }
  function stepText(s) {
    return s.when + ': ' + s.do + (s.when === 'Budget' ? '' : ' Cost: ' + (s.cost ? money(s.cost) + ' in gas and fees' : 'none') + '. Time: ' + (s.min ? s.min + ' min' : 'none') + '.');
  }

  /** FNV-1a of "slug:value" lines. */
  function fingerprint(rows) {
    var h = 0x811c9dc5, s = rows.map(function (r) { return r.slug + ':' + r.value; }).join('\n');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  /** Seeded bootstrap: refit both models on resampled rows; each coefficient's s.e. and how often its sign holds. */
  function bootstrap(T, vspec, S, ospec, n, Q) {
    var seed = 12345, rnd = function () { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
    var draw = function (A) { return A.map(function () { return A[Math.floor(rnd() * A.length)]; }); };
    var vb = [], ob = [], vals = [];
    for (var i = 0; i < n; i++) {
      var vf = fitValue(draw(T), vspec), Sb = draw(S);
      catShare(Sb, Sb); var of = fitOdds(Sb, ospec); catShare(Sb, Q);
      vb.push(vf.beta); ob.push(of.beta);
      vals.push(Q.map(function (q) { return Math.exp(vf(q)) * of(q); }));
    }
    function sum(B, full) {
      return full.map(function (b, j) {
        var xs = B.map(function (v) { return v[j]; }), m = mean(xs);
        return { b: b, se: Math.sqrt(mean(xs.map(function (x) { return (x - m) * (x - m); }))), holds: mean(xs.map(function (x) { return x * b > 0 ? 1 : 0; })) };
      });
    }
    return { n: n, sum: sum, vb: vb, ob: ob, vals: vals };
  }

  function build(snap) {
    var asOf = snap.as_of + 'T00:00:00Z', onList = {};
    snap.watchlist.forEach(function (s) { onList[s] = true; });
    var all = snap.protocols.map(function (p) {
      var d = daysOf(p, asOf);
      return { p: p, slug: p.slug, name: p.name, cat: catOf(p), listed: p.listed_at, days: d, t: hasToken(p) ? 1 : 0,
        lt: Math.log(Math.max(p.tvl_usd, 1)), g: growth(p), la: Math.log(1 + (d === null ? 365 : d) / 365), lc: Math.log(Math.max(1, p.chains.length)),
        y: p.mcap_usd > 0 ? Math.log(p.mcap_usd) : null, wrap: onList[p.slug] ? null : wrapperReason(p) };
    });
    var G = { watch: [], early: [], parent: [], traded: [], nocap: [], bridge: [], stake: [], exchange: [], wrapped: [] };
    all.forEach(function (q) {
      if (q.wrap) G[q.wrap[0]].push(q);
      else if (q.t) (q.y !== null ? G.traded : G.nocap).push(q);
      else if (onList[q.slug]) G.watch.push(q);
      else if (q.p.tvl_usd >= snap.floor_usd) G.parent.push(q);
      else G.early.push(q);
    });
    var T = all.filter(function (q) { return q.y !== null; });
    var vsel = select(VTERMS, function (spec) { return vTests(T, spec); }, function (r, c) { return r.loo < c.loo * (1 - P.keepGain) && r.wf < c.wf * (1 - P.keepGain); });
    var S = all.filter(function (q) { return !q.wrap; });
    var osel = select(OTERMS, function (spec) { return oTests(S, spec); }, function (r, c) { return r.cv < c.cv * (1 - P.keepGain) && r.wf < c.wf * (1 - P.keepGain); });
    var vf = fitValue(T, vsel.spec), vt = vsel.best;
    // Bands: quantiles of the leave-one-out misses.
    var band = { p10: quantile(vt.looRes, 0.1), p25: quantile(vt.looRes, 0.25), p75: quantile(vt.looRes, 0.75), p90: quantile(vt.looRes, 0.9) };
    var wb = { p10: quantile(vt.wfTrainRes, 0.1), p25: quantile(vt.wfTrainRes, 0.25), p75: quantile(vt.wfTrainRes, 0.75), p90: quantile(vt.wfTrainRes, 0.9) };
    function inside(res, lo, hi) { return mean(res.map(function (e) { return e >= lo && e <= hi ? 1 : 0; })); }
    var honesty = { loo50: inside(vt.looRes, band.p25, band.p75), loo80: inside(vt.looRes, band.p10, band.p90), wf50: inside(vt.wfRes, wb.p25, wb.p75), wf80: inside(vt.wfRes, wb.p10, wb.p90),
      wfN: vt.wfRes.length };
    var Q = G.watch.concat(G.early, G.parent), bs = bootstrap(T, vsel.spec, S, osel.spec, 60, Q);
    catShare(S, S);
    var of = fitOdds(S, osel.spec), boot = { n: bs.n, value: bs.sum(bs.vb, vf.beta), odds: bs.sum(bs.ob, of.beta) };
    var ltMin = Math.min.apply(null, T.map(function (t) { return t.lt; })), ltMax = Math.max.apply(null, T.map(function (t) { return t.lt; }));
    // What one input multiplies a row's implied value by: the row against itself with that input at a reference.
    var ageRef = of.z.la[0];
    function moved(x, k, v) { var y = Object.assign({}, x); y[k] = v; return Math.exp(vf(x) - vf(y)) * of(x) / of(y); }

    var rows = Q.map(function (x, qi) {
      var p = x.p, launch = Math.exp(vf(x)), odds = of(x);
      var r = { slug: p.slug, name: p.name, category: x.cat, chains: p.chains, tvl: p.tvl_usd, chg: p.change_7d, days: x.days, listed: p.listed_at, watch: !!onList[p.slug], off: G.parent.indexOf(x) >= 0, qi: qi,
        launch: launch, odds: odds, value: Math.max(1, Math.round(launch * odds)), catN: T.filter(function (t) { return t.cat === x.cat; }).length,
        gx: moved(x, 'g', 0), ax: moved(x, 'la', ageRef) };
      ['p10', 'p25', 'p75', 'p90'].forEach(function (k) { r[k] = Math.max(1, Math.round(r.value * Math.exp(band[k]))); });
      var c = 100, why = [];
      function cut(n, s) { c -= n; why.push('−' + n + ' ' + s); }
      if (r.off) cut(15, 'DefiLlama records a parent protocol: a token may be the parent\'s');
      if (r.catN === 0) cut(20, 'no traded peer in its category');
      else if (r.catN < 4) cut(12, 'only ' + r.catN + ' traded peer' + (r.catN > 1 ? 's' : '') + ' in its category');
      if (x.lt < ltMin || x.lt > ltMax) cut(10, 'TVL outside the traded range');
      if (x.days === null) cut(12, 'no listing date');
      else if (x.days < 90) cut(10, 'tracked under 90 days');
      if (p.change_7d === null) cut(6, 'no 7-day change');
      else if (Math.abs(p.change_7d) > 20) cut(12, 'TVL moved ' + Math.round(p.change_7d) + '% in a week');
      if (p.tvl_usd < 1e7) cut(8, 'TVL under $10M');
      r.conf = clamp(c, 5, 99); r.grade = r.conf >= 80 ? 'A' : r.conf >= 65 ? 'B' : r.conf >= 50 ? 'C' : 'D'; r.why = why;
      r.plan = farm(r);
      return r;
    });
    rows.sort(function (a, b) { return b.value - a.value || b.tvl - a.tvl || (a.slug < b.slug ? -1 : 1); });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    var ranks = rows.map(function () { return []; });
    bs.vals.forEach(function (v) {
      rows.map(function (r, i) { return i; }).sort(function (a, b) { return v[rows[b].qi] - v[rows[a].qi]; }).forEach(function (i, k) { ranks[i].push(k + 1); });
    });
    rows.forEach(function (r, i) { r.rlo = Math.round(quantile(ranks[i], 0.1)); r.rhi = Math.round(quantile(ranks[i], 0.9)); });
    var traded = G.traded.map(function (x) { return { slug: x.slug, name: x.name, category: x.cat, symbol: x.p.symbol, tvl: x.p.tvl_usd, mcap: x.p.mcap_usd, fit: Math.exp(vf(x)) }; })
      .sort(function (a, b) { return b.mcap - a.mcap || (a.slug < b.slug ? -1 : 1); });
    var aside = [];
    ['bridge', 'stake', 'exchange', 'wrapped'].forEach(function (k) { G[k].forEach(function (x) { aside.push({ name: x.name, category: x.cat, tvl: x.p.tvl_usd, group: k, why: (x.t ? 'Records a token; ' : 'No token; ') + x.wrap[1] + ': its value accrues to a token that already trades.' }); }); });
    G.nocap.forEach(function (x) { aside.push({ name: x.name, category: x.cat, tvl: x.p.tvl_usd, group: 'Token, no cap', why: 'Records a token (' + (x.p.symbol || x.p.gecko_id) + ') but no market cap: not pre-token, and no price to learn from.' }); });
    aside.sort(function (a, b) { return b.tvl - a.tvl || (a.name < b.name ? -1 : 1); });
    return {
      version: VERSION, as_of: snap.as_of, source: snap.source, floor: snap.floor_usd, n: snap.protocols.length, params: P, gas: GAS,
      counts: Object.keys(G).reduce(function (o, k) { o[k] = G[k].length; return o; }, {}), fingerprint: fingerprint(rows), boot: boot,
      value: { spec: vsel.spec, steps: vsel.steps, best: vt, beta: vf.beta, n: T.length, band: band, honesty: honesty, ltMin: ltMin, ltMax: ltMax },
      odds: { spec: osel.spec, steps: osel.steps, best: osel.best, beta: of.beta, n: S.length, base: mean(S.map(function (x) { return x.t; })), withToken: S.filter(function (x) { return x.t; }).length, ageRef: Math.exp(ageRef) - 1 },
      rows: rows, traded: traded, aside: aside, watch_n: snap.watchlist.length
    };
  }

  function boardRows(R) {
    var two = function (n) { return Math.round(n * 100) / 100; };
    return R.rows.map(function (r) {
      return { slug: r.slug, name: r.name, rank: r.rank, implied_value_usd: r.value, value_if_launch_usd: Math.round(r.launch), token_odds: Math.round(r.odds * 1e4) / 1e4,
        growth_multiplier: two(r.gx), no_token_age_multiplier: two(r.ax),
        range_p25_usd: r.p25, range_p75_usd: r.p75, confidence: r.conf, watchlist: r.watch, category: r.category,
        tvl_usd: r.tvl, change_7d: r.chg, days_tracked: r.days, farm_verdict: r.plan.verdict, farm_net_usd: two(r.plan.net), farm_breakeven_deposit_usd: r.plan.beDep,
        farm_chain: r.plan.chain, farm_exit_tvl_usd: Math.round(r.plan.exitAt), farm_steps: r.plan.steps.map(stepText) };
    });
  }

  root.RadarModel = { OTERMS: OTERMS, VERSION: VERSION, build: build, boardRows: boardRows, farm: farm, stepText: stepText, gasOf: gasOf, money: money, pctOf: pctOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
