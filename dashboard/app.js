/* Token Radar page. Runs model.js on the raw snapshot, checks the result against board.json, and renders the
   evidence, the ledger, the board, a detail drawer and the farm verdicts. All state lives in the URL hash. */
(function () {
  'use strict';
  var M = window.RadarModel, snap = window.RADAR_SNAPSHOT, BV = window.RADAR_BOARD || {};
  var $ = function (id) { return document.getElementById(id); };
  if (!M || !snap) { $('view').innerHTML = '<p class="empty">data.js is missing: run main.ts first.</p>'; return; }
  var R = M.build(snap), V = R.value, O = R.odds, H = V.honesty, by = {};
  R.rows.forEach(function (r) { by[r.slug] = r; });

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function usd(n) {
    var a = Math.abs(n), s = n < 0 ? '−$' : '$';
    return a >= 1e9 ? s + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? s + (a / 1e3).toFixed(1) + 'K' : s + a.toFixed(a >= 100 ? 0 : 2);
  }
  function pct(x, d) { return (x * 100).toFixed(d === undefined ? 0 : d) + '%'; }
  function chg(x) { return x === null ? '<span class="mu">n/a</span>' : '<span class="' + (x >= 0 ? 'up' : 'dn') + '">' + (x >= 0 ? '+' : '') + x.toFixed(1) + '%</span>'; }
  function age(d) { return d === null ? '<span class="mu">unknown</span>' : d < 365 ? d + ' d' : (d / 365).toFixed(1) + ' yr'; }
  function x(n) { return '×' + n.toFixed(2); }

  // ---- state in the hash
  var S = { tab: 'radar', v: 'all', scope: 'all', cat: '', chain: '', q: '', sort: 'rank', dir: '1', dep: String(R.params.deposit), share: String(Math.round(R.params.dropShare * 100)), wk: String(R.params.weeks), p: '' };
  var DEF = Object.assign({}, S);
  location.hash.slice(1).split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0 && kv.slice(0, i) in S) S[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
  function save() { var a = []; for (var k in S) if (S[k] !== DEF[k]) a.push(k + '=' + encodeURIComponent(S[k])); history.replaceState(null, '', '#' + a.join('&')); }
  function set(k, v) { S[k] = v; save(); render(); }
  function refarm() { R.rows.forEach(function (r) { r.f = M.farm(r, { deposit: S.dep === 'tvl' ? 'tvl' : +S.dep, dropShare: +S.share / 100, weeks: +S.wk }); }); }

  // ---- header, KPIs, ledger, integrity, evidence
  var total = R.rows.reduce(function (a, r) { return a + r.value; }, 0), btotal = 0, matched = 0, ordered = true, steps = true;
  R.rows.forEach(function (r, i) {
    btotal += BV[r.slug] || 0; if (BV[r.slug] === r.value) matched++;
    if (r.rank !== i + 1 || (i && r.value > R.rows[i - 1].value)) ordered = false;
    if (r.plan.steps.length < 3) steps = false;
  });
  var C = R.counts, ledger = C.watch + C.early + C.parent + C.traded + C.nocap + C.wrapper;
  $('meta').innerHTML = 'DefiLlama snapshot <b>' + esc(R.as_of) + '</b> · ' + R.n + ' protocols · model <b>' + esc(R.version) + '</b>, refitted in this browser';
  function kpi(k, v, s, ok) { return '<div class="kpi' + (ok ? ' ok' : '') + '"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>'; }
  var flat = V.steps[0].res, base = O.steps[0].res, vk = V.steps.filter(function (s, i) { return i && s.kept; }).length, ok = O.steps.filter(function (s, i) { return i && s.kept; }).length;
  function kpis() {
    var farm = R.rows.filter(function (r) { return r.f.verdict === 'FARM'; }).length, marg = R.rows.filter(function (r) { return r.f.verdict === 'MARGINAL'; }).length;
    $('kpis').innerHTML =
      kpi('Value miss, walk-forward', x(V.best.wf) + ' <small>vs ' + x(flat.wf) + ' flat</small>', 'typical miss on the newest third of traded tokens, priced from the older two thirds; leave-one-out ' + x(V.best.loo)) +
      kpi('Is the range honest?', pct(H.wf50) + ' · ' + pct(H.wf80), 'of newer caps inside P25–P75 and P10–P90 (stated 50% and 80%); leave-one-out ' + pct(H.loo50) + ' · ' + pct(H.loo80)) +
      kpi('Token odds, Brier', O.best.wf.toFixed(3) + ' <small>vs ' + base.wf.toFixed(3) + '</small>', 'walk-forward vs the base rate; ' + pct(O.best.wfCalled) + ' of newer protocols called right, base ' + pct(base.wfCalled)) +
      kpi('Terms kept by both tests', vk + ' of ' + (V.steps.length - 1) + ' · ' + ok + ' of ' + (O.steps.length - 1), 'value model · token odds; the dropped ones are shown below, not used') +
      kpi('Worth farming', farm + marg + ' <small>of ' + R.rows.length + '</small>', farm + ' farm, ' + marg + ' marginal at ' + (S.dep === 'tvl' ? '0.02% of TVL' : '$' + (+S.dep).toLocaleString('en-US')) + ', ' + S.share + '% drop, ' + S.wk + ' weeks') +
      kpi('Watchlist ranked', C.watch + ' / ' + R.watch_n, 'plus ' + C.early + ' early protocols below the floor with no token on record', C.watch === R.watch_n);
  }
  $('formula').innerHTML = '<b>Implied value</b> = value if a token launches (a size curve fitted on ' + V.n + ' traded tokens: cap grows as TVL<sup>' + V.beta[1].toFixed(2) + '</sup>) × <b>token odds</b> (the share of ' + O.n + ' stand-alone protocols like it, by years tracked, category, size and 7-day growth, that record a token). Every term was kept only if it beat both held-out tests.';
  var SEG = [['watch', 'Ranked · watchlist', '#4fd08a'], ['early', 'Ranked · early, below the floor', '#7cc0f8'], ['parent', 'Off-list, parent recorded', '#b39cff'], ['traded', 'Token trades · the yardstick', '#f4b84c'], ['nocap', 'Token, no market cap', '#8a6a35'], ['wrapper', 'Wrapper, bridge or exchange', '#3b4762']];
  function check(okv, s) { return '<span class="' + (okv ? '' : 'bad') + '">' + (okv ? '✓ ' : '✗ ') + s + '</span>'; }
  $('ledger').innerHTML = '<h4>Protocol ledger<span>all ' + R.n + ' snapshot protocols, each in exactly one group</span></h4><div class="bar">' +
    SEG.map(function (s) { return '<i style="flex:' + C[s[0]] + ';background:' + s[2] + '" title="' + s[1] + ': ' + C[s[0]] + '"></i>'; }).join('') + '</div><div class="legend">' +
    SEG.map(function (s) { return '<span><i style="background:' + s[2] + '"></i>' + s[1] + ' <b class="n">' + C[s[0]] + '</b></span>'; }).join('') + '</div><div class="checks">' +
    check(matched === R.rows.length, 'page = board.json: ' + matched + ' of ' + R.rows.length + ' values recomputed here') + check(ordered, 'ranks 1–' + R.rows.length + ', values never rise') +
    check(total === btotal, 'totals equal: ' + usd(total)) + check(C.watch === R.watch_n, 'watchlist ' + C.watch + ' of ' + R.watch_n + ' ranked') +
    check(ledger === R.n, 'ledger ' + ledger + ' of ' + R.n + ' protocols') + check(steps, 'every row has a costed, timed plan') + '</div>';
  function terms(steps, a, b, fmt) {
    return '<table class="mini"><tr><th>Term, added in order</th><th>' + a + '</th><th>' + b + '</th><th></th></tr>' + steps.map(function (s, i) {
      return '<tr><td>' + (i ? '+ ' : '') + esc(s.label) + '</td><td>' + fmt(s.res, 0) + '</td><td>' + fmt(s.res, 1) + '</td><td class="' + (i ? s.kept ? 'kept' : 'drop' : 'mu') + '">' + (i ? s.kept ? 'kept' : 'not kept' : 'baseline') + '</td></tr>';
    }).join('') + '</table>';
  }
  $('evidence').innerHTML = '<h4>Out-of-sample evidence<span>a term stays only if it lowers the held-out error in both tests by at least 1%</span></h4><div class="ev"><div><h5>Value if a token launches · typical miss, ' + V.n + ' traded tokens</h5>' +
    terms(V.steps, 'leave-one-out', 'walk-forward', function (r, k) { return x(k ? r.wf : r.loo); }) + '<p class="note">Fitted: ln cap = ' + V.beta[0].toFixed(2) + ' + ' + V.beta[1].toFixed(3) + ' ln TVL. A flat cap/TVL multiple overprices the largest vaults.</p></div>' +
    '<div><h5>Token odds · Brier score, ' + O.n + ' protocols (' + O.withToken + ' record a token)</h5>' + terms(O.steps, 'ten-fold', 'walk-forward', function (r, k) { return (k ? r.wf : r.cv).toFixed(4); }) +
    '<p class="note">Odds are the peers\' record, not a forecast: older, bigger and growing protocols in token-heavy categories record one more often.</p></div>' +
    '<div><h5>Is the printed range honest?</h5><table class="mini"><tr><th>Share of real caps</th><th>leave-one-out</th><th>walk-forward</th></tr>' +
    '<tr><td>within ×3 of the model</td><td>' + pct(H.within3) + '</td><td>' + pct(H.wfWithin3) + '</td></tr><tr><td>inside P25–P75, stated 50%</td><td>' + pct(H.loo50) + '</td><td>' + pct(H.wf50) + '</td></tr>' +
    '<tr><td>inside P10–P90, stated 80%</td><td>' + pct(H.loo80) + '</td><td>' + pct(H.wf80) + '</td></tr></table><p class="note">Walk-forward: fitted on tokens listed earliest, tested on the newest ' + H.wfN + '. The band is wide because pre-token value is uncertain; the page says so instead of hiding it.</p></div></div>';

  // ---- tabs and board
  function tabs() {
    $('tabs').innerHTML = [['radar', 'Radar', R.rows.length], ['traded', 'Token already trades', R.traded.length], ['aside', 'Set aside', R.aside.length], ['method', 'Method', '']].map(function (t) {
      return '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + (t[2] !== '' ? '<i>' + t[2] + '</i>' : '') + '</button>';
    }).join('');
  }
  var cats = {}, chains = {};
  R.rows.forEach(function (r) { cats[r.category] = (cats[r.category] || 0) + 1; r.chains.forEach(function (c) { chains[c] = (chains[c] || 0) + 1; }); });
  function opts(m, cur, all) { return '<option value="">' + all + '</option>' + Object.keys(m).sort(function (a, b) { return m[b] - m[a] || (a < b ? -1 : 1); }).map(function (k) { return '<option' + (k === cur ? ' selected' : '') + ' value="' + esc(k) + '">' + esc(k) + ' (' + m[k] + ')</option>'; }).join(''); }
  function seg(id, list, cur) { return '<span class="seg" data-seg="' + id + '">' + list.map(function (o) { return '<button data-v="' + o[0] + '" class="' + (cur === o[0] ? 'on' : '') + '">' + o[1] + (o[2] !== undefined ? '<i>' + o[2] + '</i>' : '') + '</button>'; }).join('') + '</span>'; }
  var COLS = [['rank', '#'], ['name', 'Protocol'], ['tvl', 'TVL', 'r'], ['chg', '7d', 'r'], ['days', 'No token for', 'r'], ['odds', 'Token odds'], ['launch', 'If it launches', 'r hs'], ['value', 'Implied value · P25–P75', 'r'], ['conf', 'Conf', 'r'], ['net', 'Verdict · net', 'r'], ['ph', 'Net / hour', 'r hs']];
  function key(r, k) { return k === 'net' ? r.f.net : k === 'ph' ? r.f.perHour : k === 'name' ? r.name.toLowerCase() : r[k] === null ? -1 : r[k]; }
  function rows() {
    var q = S.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      return (S.v === 'all' || r.f.verdict === S.v) && (S.scope === 'all' || (S.scope === 'watch') === r.watch) && (!S.cat || r.category === S.cat) &&
        (!S.chain || r.chains.indexOf(S.chain) >= 0) && (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { var p = key(a, S.sort), q2 = key(b, S.sort), d = +S.dir; return p < q2 ? -d : p > q2 ? d : a.rank - b.rank; });
  }
  var L0 = Math.log(Math.min.apply(null, R.rows.map(function (r) { return r.p25; }))), L1 = Math.log(Math.max.apply(null, R.rows.map(function (r) { return r.p75; })));
  function pos(v) { return (100 * (Math.log(v) - L0) / (L1 - L0)).toFixed(1); }
  function radar() {
    var rs = rows(), n = { all: R.rows.length, FARM: 0, MARGINAL: 0, SKIP: 0 };
    R.rows.forEach(function (r) { n[r.f.verdict]++; });
    var h = '<div class="ctl">' + seg('v', [['all', 'All', n.all], ['FARM', 'Farm', n.FARM], ['MARGINAL', 'Marginal', n.MARGINAL], ['SKIP', 'Skip', n.SKIP]], S.v) + seg('scope', [['all', 'All tiers'], ['watch', 'Watchlist'], ['early', 'Early, below $50M']], S.scope) +
      '<label>Deposit <select data-k="dep">' + [['1000', '$1,000'], ['2500', '$2,500'], ['10000', '$10,000'], ['25000', '$25,000'], ['tvl', '0.02% of TVL']].map(function (o) { return '<option value="' + o[0] + '"' + (S.dep === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Drop share <input type="range" data-k="share" min="2" max="15" step="1" value="' + S.share + '"><b class="n">' + S.share + '%</b></label>' +
      '<label>Horizon <input type="range" data-k="wk" min="4" max="26" step="1" value="' + S.wk + '"><b class="n">' + S.wk + ' wk</b></label></div>' +
      '<div class="ctl"><input type="search" data-k="q" placeholder="Search name, category, chain" value="' + esc(S.q) + '"><select data-k="cat">' + opts(cats, S.cat, 'All categories') + '</select><select data-k="chain">' + opts(chains, S.chain, 'All chains') + '</select>' +
      '<button class="btn" data-act="reset">Reset</button><button class="btn" data-act="csv">CSV</button><button class="btn" data-act="json">JSON</button><span class="count"><b>' + rs.length + '</b> of ' + R.rows.length + ' rows · ' + usd(rs.reduce(function (a, r) { return a + r.value; }, 0)) + ' implied</span></div>';
    h += '<div class="tw"><table><thead><tr>' + COLS.map(function (c) { return '<th data-sort="' + c[0] + '" class="' + (c[2] || '') + (S.sort === c[0] ? ' on' : '') + '">' + c[1] + (S.sort === c[0] ? (S.dir === '1' ? ' ↑' : ' ↓') : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
    h += rs.length ? rs.map(function (r) {
      var f = r.f;
      return '<tr data-p="' + esc(r.slug) + '"' + (S.p === r.slug ? ' class="sel"' : '') + '><td class="rk">' + r.rank + '</td><td><div class="pn">' + esc(r.name) + (r.watch ? '<span class="wl">WATCHLIST</span>' : '') + '</div><div class="ps">' + esc(r.category) + ' · ' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</div></td>' +
        '<td class="r n">' + usd(r.tvl) + '</td><td class="r n">' + chg(r.chg) + '</td><td class="r n">' + age(r.days) + '</td><td><span class="odds"><u><i style="width:' + pct(r.odds) + '"></i></u><span class="n">' + pct(r.odds) + '</span></span></td>' +
        '<td class="r n hs">' + usd(r.launch) + '</td><td class="r"><div class="val"><span class="band"><i style="left:' + pos(r.p25) + '%;width:' + (pos(r.p75) - pos(r.p25)).toFixed(1) + '%"></i><u style="left:' + pos(r.value) + '%"></u></span><span><span class="n" style="color:var(--amb);font-weight:600">' + usd(r.value) + '</span><small>' + usd(r.p25) + '–' + usd(r.p75).slice(1) + '</small></span></div></td>' +
        '<td class="r"><span class="g g' + r.grade + '" title="' + r.conf + '/100">' + r.grade + '</span></td><td class="r"><span class="vd v' + f.verdict + '">' + f.verdict + '</span> <span class="n ' + (f.net < 0 ? 'dn' : 'up') + '">' + usd(f.net) + '</span><div class="ps" style="margin-left:auto">' + usd(f.drop) + ' drop − ' + usd(f.fees + f.capital) + ' cost</div></td>' +
        '<td class="r n hs ' + (f.perHour < 0 ? 'dn' : 'up') + '">' + usd(f.perHour) + '</td></tr>';
    }).join('') : '<tr><td colspan="11" class="empty">No protocol matches these filters.</td></tr>';
    return h + '</tbody></table></div>';
  }

  // ---- detail drawer
  function scatter(r) {
    var W = 500, Ht = 210, pad = 40, pts = R.traded, l = Math.log10;
    var xs = pts.map(function (p) { return l(p.tvl); }).concat(l(r.tvl)), ys = pts.map(function (p) { return l(p.mcap); }).concat(l(r.p10), l(r.p90), l(r.launch));
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs)), y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    var X = function (v) { return (pad + (v - x0) / (x1 - x0) * (W - pad - 12)).toFixed(1); }, Y = function (v) { return (Ht - 26 - (v - y0) / (y1 - y0) * (Ht - 36)).toFixed(1); };
    var s = '<svg class="ch" viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="Market cap against TVL">', t;
    for (t = x0; t <= x1; t++) s += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="8" y2="' + (Ht - 26) + '" stroke="#212b3f"/><text x="' + X(t) + '" y="' + (Ht - 10) + '" fill="#8590a8" font-size="10" text-anchor="' + (t === x1 ? 'end' : t === x0 ? 'start' : 'middle') + '">' + usd(Math.pow(10, t)).replace('.0', '') + '</text>';
    for (t = y0; t <= y1; t++) s += '<line x1="' + pad + '" x2="' + (W - 12) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" stroke="#212b3f"/><text x="' + (pad - 4) + '" y="' + (+Y(t) + 3) + '" fill="#8590a8" font-size="10" text-anchor="end">' + usd(Math.pow(10, t)).replace('.0', '') + '</text>';
    var a = V.beta[0], b = V.beta[1], ln10 = Math.LN10;
    s += '<line x1="' + X(x0) + '" y1="' + Y((a + b * x0 * ln10) / ln10) + '" x2="' + X(x1) + '" y2="' + Y((a + b * x1 * ln10) / ln10) + '" stroke="#7cc0f8" stroke-dasharray="5 4" opacity=".7"/>';
    pts.forEach(function (p) { var m = p.category === r.category; s += '<circle cx="' + X(l(p.tvl)) + '" cy="' + Y(l(p.mcap)) + '" r="' + (m ? 4 : 2.5) + '" fill="' + (m ? '#b39cff' : '#4a5670') + '"><title>' + esc(p.name) + ': ' + usd(p.mcap) + ' cap, ' + usd(p.tvl) + ' TVL</title></circle>'; });
    var cx = X(l(r.tvl)), right = +cx > W * 0.6;
    s += '<line x1="' + cx + '" x2="' + cx + '" y1="' + Y(l(r.p10)) + '" y2="' + Y(l(r.p90)) + '" stroke="#f4b84c" stroke-width="3" opacity=".4" stroke-linecap="round"/><circle cx="' + cx + '" cy="' + Y(l(r.launch)) + '" r="4.5" fill="none" stroke="#7cc0f8" stroke-width="2"/><circle cx="' + cx + '" cy="' + Y(l(r.value)) + '" r="6" fill="#f4b84c" stroke="#0d121b" stroke-width="2"/>';
    s += '<text x="' + (+cx + (right ? -10 : 10)) + '" y="' + (+Y(l(r.value)) + 4) + '" text-anchor="' + (right ? 'end' : 'start') + '" fill="#f4b84c" font-size="11" font-weight="600" paint-order="stroke" stroke="#141b27" stroke-width="3">' + esc(r.name) + ' ' + usd(r.value) + '</text>';
    return s + '</svg><div class="legend"><span><i style="background:#b39cff"></i>' + esc(r.category) + ' tokens</span><span><i style="background:#4a5670"></i>other traded tokens</span><span><i style="background:#7cc0f8"></i>fitted line, value if it launches</span><span><i style="background:#f4b84c"></i>implied value, P10–P90</span></div>';
  }
  function detail(r) {
    var f = r.f;
    var h = '<div class="dh"><div><div class="kick">Rank ' + r.rank + ' of ' + R.rows.length + ' · ' + (r.watch ? 'house watchlist' : 'early find, off the list') + ' · confidence ' + r.grade + ' (' + r.conf + ')</div><h2>' + esc(r.name) + '</h2><div class="ps" style="max-width:none">' + esc(r.category) + ' · ' + esc(r.chains.join(', ')) + '</div></div><button class="btn" data-act="close">Close</button></div>';
    h += '<div class="big"><div class="hl"><div class="k">Implied value</div><div class="v">' + usd(r.value) + '</div></div><div><div class="k">If a token launches</div><div class="v">' + usd(r.launch) + '</div></div><div><div class="k">Token odds</div><div class="v">' + pct(r.odds, 1) + '</div></div><div><div class="k">P25–P75</div><div class="v">' + usd(r.p25) + '–' + usd(r.p75).slice(1) + '</div></div><div><div class="k">Farm verdict</div><div class="v"><span class="vd v' + f.verdict + '">' + f.verdict + '</span> ' + usd(f.net) + '</div></div></div>';
    h += '<div class="cols"><div><h3>How the number is built</h3><table class="calc">' +
      '<tr><td>TVL <span class="w">snapshot ' + esc(R.as_of) + '</span></td><td>' + usd(r.tvl) + '</td></tr>' +
      '<tr><td>Value if a token launches <span class="w">e^' + V.beta[0].toFixed(2) + ' × TVL^' + V.beta[1].toFixed(3) + ', ' + V.n + ' traded tokens</span></td><td>' + usd(r.launch) + ' (' + (r.launch / r.tvl).toFixed(3) + '× TVL)</td></tr>' +
      '<tr><td>Token odds <span class="w">' + (r.days === null ? 'listing date unknown' : (r.days / 365).toFixed(1) + ' years tracked') + ', ' + esc(r.category) + ', ' + usd(r.tvl) + ' TVL, 7-day ' + (r.chg === null ? 'n/a' : (r.chg >= 0 ? '+' : '') + r.chg.toFixed(1) + '%') + '</span></td><td>× ' + r.odds.toFixed(3) + '</td></tr>' +
      '<tr class="t"><td>Implied value, rank ' + r.rank + '</td><td>' + usd(r.value) + '</td></tr><tr><td>Range <span class="w">P10–P90 of held-out misses</span></td><td>' + usd(r.p10) + ' – ' + usd(r.p90) + '</td></tr></table>' +
      '<p class="note">' + (BV[r.slug] === r.value ? '<span class="up">✓</span> ' + r.value.toLocaleString('en-US') + ' USD, recomputed here, equals board.json.' : '✗ board.json carries ' + BV[r.slug]) + ' An estimate from the snapshot, not a price or a forecast that a token will launch.</p>' +
      '<h3>Among the tokens that trade</h3>' + scatter(r) +
      '<h3>Confidence ' + r.conf + '</h3>' + (r.why.length ? '<ul class="cn">' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '<p class="note">No deduction: traded peers, a listing date and a steady week.</p>') + '</div>';
    h += '<div><h3>Farm plan · ' + esc(f.chain) + ' · $' + f.deposit.toLocaleString('en-US') + ' for ' + f.days + ' days</h3><table class="plan"><tr><td>When</td><td>Step</td><td class="r">Cost</td><td class="r">Time</td></tr>' + f.steps.map(function (s) {
      return '<tr' + (s.when === 'Budget' ? ' class="b"' : '') + '><td>' + esc(s.when) + '</td><td>' + esc(s.do) + '</td><td class="r">' + (s.when === 'Budget' ? usd(f.fees + f.capital) : s.cost ? '$' + s.cost.toFixed(2) : '–') + '</td><td class="r">' + (s.when === 'Budget' ? f.hours.toFixed(1) + ' h' : s.min ? s.min + ' min' : '–') + '</td></tr>';
    }).join('') + '</table><p class="note">Gas is an assumption: $' + f.gas.toFixed(2) + ' a transaction on ' + esc(f.chain) + ', the cheapest of its three largest chains. Expected drop = implied value × drop share × your share of a year of its dollar-days. Change the deposit, drop share and horizon above the board; the plan and verdict follow.</p>';
    var peers = R.traded.filter(function (t) { return t.category === r.category; }).slice(0, 6);
    h += '<h3>' + esc(r.category) + ' tokens that trade · ' + peers.length + (r.catN > peers.length ? ' of ' + r.catN : '') + '</h3>' + (peers.length ? '<table class="calc">' + peers.map(function (t) { return '<tr><td>' + esc(t.name) + ' <span class="w">' + esc(t.symbol || '') + ' · TVL ' + usd(t.tvl) + '</span></td><td>' + usd(t.mcap) + ' · ×' + (t.mcap / t.fit).toFixed(2) + ' the line</td></tr>'; }).join('') + '</table>' : '<p class="note">None outside wrappers: the size curve alone prices it, and confidence is cut for it.</p>');
    return h + '</div></div>';
  }

  // ---- other tabs
  function traded() {
    return '<p class="note" style="margin:0 0 9px">They record a token, so they are not ranked: they are what the value line is fitted on. "Line" is the fitted value at their TVL.</p><div class="tw"><table><thead><tr><th>Protocol</th><th>Token</th><th class="r">TVL</th><th class="r">Market cap</th><th class="r">Line</th><th class="r">Cap / line</th></tr></thead><tbody>' +
      R.traded.map(function (t) { var m = t.mcap / t.fit; return '<tr><td><div class="pn">' + esc(t.name) + '</div><div class="ps">' + esc(t.category) + '</div></td><td class="mono">' + esc(t.symbol || '') + '</td><td class="r n">' + usd(t.tvl) + '</td><td class="r n">' + usd(t.mcap) + '</td><td class="r n">' + usd(t.fit) + '</td><td class="r n ' + (m >= 1 ? 'up' : 'dn') + '">×' + m.toFixed(2) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function aside() {
    return '<p class="note" style="margin:0 0 9px">Not ranked, each with its reason: the house\'s own watchlist rule, applied at every size, or a token already on record.</p><div class="tw"><table><thead><tr><th>Protocol</th><th>Group</th><th class="r">TVL</th><th>Why</th></tr></thead><tbody>' +
      R.aside.map(function (a) { return '<tr><td><div class="pn">' + esc(a.name) + '</div><div class="ps">' + esc(a.category) + '</div></td><td class="mu">' + esc(a.group) + '</td><td class="r n">' + usd(a.tvl) + '</td><td class="mu">' + esc(a.why) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function method() {
    var P = R.params;
    return '<div class="prose"><h3>What the number is</h3><p>The market cap a token would carry if the protocol issued one and the market priced it like the tokens that trade today, times the share of protocols like it that record a token. It is this entry\'s estimate from the snapshot alone, with no list of names. A protocol that records no token may still have one DefiLlama does not carry.</p>' +
      '<h3>Value if a token launches</h3><p><span class="f">ln cap = a + b ln TVL</span>, least squares over the ' + V.n + ' protocols with a market cap. Candidate terms (category effect shrunk by n/(n+' + P.catK + '), 7-day growth, years tracked, chain count) were added in order and kept only when both the leave-one-out and the walk-forward miss fell by at least 1%.</p>' +
      '<h3>Token odds</h3><p>Logistic regression, ridge ' + P.ridge + ', over every protocol that is not a wrapper, bridge or exchange product (' + O.n + '), label: records a token. Category share enters as its shrunk log-odds, learned from training rows only. Kept terms: ' + O.steps.filter(function (s, i) { return i && s.kept; }).map(function (s) { return esc(s.label); }).join(', ') + '. Scored by Brier on ten folds and walk-forward.</p>' +
      '<h3>Range</h3><p>P10, P25, P75 and P90 of the leave-one-out misses, applied to each row; the evidence panel checks them on the newest tokens.</p>' +
      '<h3>Confidence</h3><p>100, less points for few traded peers in the category, TVL outside the traded range, no listing date, under 90 days tracked, no 7-day change, a weekly move past 40% and TVL under $10M. A ≥ 80, B ≥ 65, C ≥ 50.</p>' +
      '<h3>Farm verdicts</h3><p>Six steps per protocol from its category, chains and record. Costs: gas per transaction (Ethereum $3.50, Bitcoin $2, rollups and fast L1s $0.08, Solana and similar $0.01, others $0.25), bridging $1 + 0.05%, and a risk charge of ' + (P.risk * 100) + '% a year above what the deposit earns. Expected drop = implied value × drop share × deposit × days / (TVL × 365). FARM when net is positive and at least $' + P.farmPerHour + ' an hour, MARGINAL when positive, SKIP otherwise.</p>' +
      '<h3>Source</h3><p>' + esc(R.source) + '. Not advice: farming carries contract, bridge and depeg risk, and a token may never launch.</p></div>';
  }

  function download(name, type, text) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; a.click(); }
  function exportRows(kind) {
    var rs = rows().map(function (r) { return { rank: r.rank, slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl, token_odds: +r.odds.toFixed(4), value_if_launch_usd: Math.round(r.launch), implied_value_usd: r.value, p25_usd: r.p25, p75_usd: r.p75, verdict: r.f.verdict, net_usd: +r.f.net.toFixed(2) }; });
    if (kind === 'json') return download('token-radar.json', 'application/json', JSON.stringify(rs, null, 1));
    var k = Object.keys(rs[0] || {});
    download('token-radar.csv', 'text/csv', [k.join(',')].concat(rs.map(function (r) { return k.map(function (c) { return /[,"]/.test(r[c]) ? '"' + String(r[c]).replace(/"/g, '""') + '"' : r[c]; }).join(','); })).join('\n'));
  }

  function render() {
    refarm(); kpis(); tabs();
    $('view').innerHTML = S.tab === 'traded' ? traded() : S.tab === 'aside' ? aside() : S.tab === 'method' ? method() : radar();
    var r = S.p && by[S.p];
    $('drawer').innerHTML = r ? detail(r) : '';
    $('drawer').className = 'drawer' + (r ? ' open' : ''); $('scrim').className = 'scrim' + (r ? ' open' : '');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab],[data-sort],[data-seg] button,[data-act],tr[data-p]');
    if (!t) { if (e.target.id === 'scrim') set('p', ''); return; }
    if (t.dataset.tab) { S.p = ''; return set('tab', t.dataset.tab); }
    if (t.dataset.sort) { var k = t.dataset.sort; S.dir = S.sort === k ? String(-S.dir) : k === 'rank' || k === 'name' ? '1' : '-1'; return set('sort', k); }
    if (t.dataset.v) return set(t.parentNode.dataset.seg, t.dataset.v);
    var a = t.dataset.act;
    if (a === 'close') return set('p', '');
    if (a === 'reset') { Object.assign(S, DEF); save(); return render(); }
    if (a === 'csv' || a === 'json') return exportRows(a);
    if (t.dataset.p) set('p', t.dataset.p);
  });
  document.addEventListener('change', function (e) { var k = e.target.dataset && e.target.dataset.k; if (k && k !== 'q') set(k, e.target.value); });
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.k;
    if (k === 'q' || e.target.type === 'range') { S[k] = e.target.value; save(); render(); var el = document.querySelector('[data-k="' + k + '"]'); if (el && k === 'q') { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.p) set('p', ''); });
  $('foot').textContent = 'Token Radar ' + R.version + ' · ' + R.source + ' · implied values are this entry\'s estimates, not prices or advice.';
  render();
})();
