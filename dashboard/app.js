// Token Radar dashboard: reads window.RADAR (data.js, written by main.ts from the snapshot) and renders
// four views from the URL hash, so every view (and every filter) is a link:
//   #/board?q=&cat=&chain=&tier=&watch=1&sort=implied&dir=desc   the ranked board, sortable and filterable
//   #/p/<slug>                                                 one protocol: value breakdown, peers, farm plan
//   #/traded                                                   protocols whose token already trades (the peers)
//   #/method                                                   the model, its parameters and assumptions
(function () {
  'use strict';
  var R = window.RADAR;
  var view = document.getElementById('view');
  if (!R) { view.textContent = 'data.js is missing: run main.ts first.'; return; }
  var bySlug = {};
  R.rows.forEach(function (r) { bySlug[r.slug] = r; });
  var peerByCat = {};
  R.peers.forEach(function (p) { peerByCat[p.category] = p; });

  // ---------- formatting ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function money(n) {
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) { return n === null ? '<span class="muted">n/a</span>' : '<span class="' + (n >= 0 ? 'up' : 'down') + '">' + (n >= 0 ? '+' : '') + n.toFixed(1) + '%</span>'; }
  function days(n) { return n === null ? '<span class="muted">unknown</span>' : n >= 365 ? (n / 365).toFixed(1) + ' y' : n + ' d'; }
  function mult(n) { return '×' + n.toFixed(3); }
  function conf(r) { return '<span class="conf c-' + r.confidence_tier + '"><i></i>' + r.confidence + ' ' + r.confidence_tier + '</span>'; }
  function chains(list) { return esc(list.slice(0, 2).join(', ')) + (list.length > 2 ? ' <span class="muted">+' + (list.length - 2) + '</span>' : ''); }

  // ---------- routing ----------
  function parse() {
    var h = location.hash.replace(/^#\/?/, '');
    var q = {}, path = h, i = h.indexOf('?');
    if (i >= 0) {
      path = h.slice(0, i);
      h.slice(i + 1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    }
    return { parts: path.split('/').filter(Boolean), q: q };
  }
  function link(q) {
    var s = Object.keys(q).filter(function (k) { return q[k] !== '' && q[k] !== undefined; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
    return '#/board' + (s ? '?' + s : '');
  }

  // ---------- header ----------
  function header(active) {
    document.getElementById('asof').textContent = 'snapshot ' + R.meta.as_of + ' · model ' + R.meta.model;
    var tabs = [['board', 'Board'], ['traded', 'Already trading'], ['method', 'Method']];
    document.getElementById('tabs').innerHTML = tabs.map(function (t) { return '<a href="#/' + t[0] + '" class="' + (active === t[0] ? 'on' : '') + '">' + t[1] + '</a>'; }).join('');
    var total = R.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var watched = R.rows.filter(function (r) { return r.on_watchlist; }).length;
    var k = [
      [R.meta.board_rows, 'pre-token protocols ranked'],
      [watched + ' / ' + R.meta.watchlist, 'watchlist covered'],
      [money(total), 'sum of implied values'],
      [R.meta.traded, 'traded tokens kept apart (peers)'],
      [R.set_aside.length, 'wrapped / staked / bridged set aside'],
    ];
    document.getElementById('kpis').innerHTML = k.map(function (x) { return '<div class="kpi"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('');
    document.getElementById('foot').innerHTML = 'Source: ' + esc(R.meta.source) + '. Every figure is computed from that snapshot; costs in farm plans rest on the stated assumptions on the Method tab. A protocol here <em>records no token</em> on DefiLlama, which is not proof it has none. Implied value is this board’s estimate, not advice.';
  }

  // ---------- board ----------
  var COLS = [
    ['rank', '#', 'num', function (r) { return r.rank; }],
    ['name', 'Protocol', '', function (r) { return r.name.toLowerCase(); }],
    ['category', 'Category', 'hide-s', function (r) { return r.category; }],
    ['tvl', 'TVL', 'num', function (r) { return r.tvl_usd; }],
    ['growth', '7d TVL', 'num', function (r) { return r.change_7d === null ? -1e9 : r.change_7d; }],
    ['age', 'No token for', 'num hide-s', function (r) { return r.age_days === null ? -1 : r.age_days; }],
    ['implied', 'Implied value (low-high)', 'num', function (r) { return r.implied_value_usd; }],
    ['multiple', 'Value / TVL', 'num hide-s', function (r) { return r.value_per_tvl; }],
    ['confidence', 'Confidence', '', function (r) { return r.confidence; }],
  ];

  function filterRows(q) {
    var needle = (q.q || '').toLowerCase();
    var minTvl = Number(q.mintvl || 0);
    return R.rows.filter(function (r) {
      if (needle && r.name.toLowerCase().indexOf(needle) < 0 && r.slug.indexOf(needle) < 0) return false;
      if (q.cat && r.category !== q.cat) return false;
      if (q.chain && r.chains.indexOf(q.chain) < 0) return false;
      if (q.tier && r.confidence_tier !== q.tier) return false;
      if (q.watch === '1' && !r.on_watchlist) return false;
      if (q.watch === '0' && r.on_watchlist) return false;
      if (minTvl && r.tvl_usd < minTvl) return false;
      return true;
    });
  }

  function sortRows(rows, q) {
    var col = COLS.filter(function (c) { return c[0] === (q.sort || 'implied'); })[0] || COLS[6];
    var dir = q.dir === 'asc' ? 1 : q.dir === 'desc' ? -1 : (col[0] === 'rank' || col[0] === 'name' || col[0] === 'category' ? 1 : -1);
    return rows.slice().sort(function (a, b) {
      var x = col[3](a), y = col[3](b);
      return (x < y ? -1 : x > y ? 1 : 0) * dir || a.rank - b.rank;
    });
  }

  function options(values, chosen, all) {
    return '<option value="">' + all + '</option>' + values.map(function (v) { return '<option' + (v === chosen ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }

  function board(q) {
    header('board');
    var cats = {}, chs = {};
    R.rows.forEach(function (r) { cats[r.category] = 1; r.chains.forEach(function (c) { chs[c] = (chs[c] || 0) + 1; }); });
    var chainList = Object.keys(chs).sort(function (a, b) { return chs[b] - chs[a] || (a < b ? -1 : 1); }).slice(0, 40);
    var rows = sortRows(filterRows(q), q);
    var maxHigh = Math.max.apply(null, rows.map(function (r) { return r.implied_high_usd; }).concat([1]));
    var active = ['q', 'cat', 'chain', 'tier', 'watch', 'mintvl'].filter(function (k) { return q[k]; });
    var html = '<div class="panel"><div class="bar">' +
      '<input type="search" id="f-q" placeholder="Search protocol" value="' + esc(q.q || '') + '">' +
      '<select id="f-cat">' + options(Object.keys(cats).sort(), q.cat, 'All categories') + '</select>' +
      '<select id="f-chain">' + options(chainList, q.chain, 'All chains') + '</select>' +
      '<select id="f-tier">' + options(['High', 'Medium', 'Low'], q.tier, 'Any confidence') + '</select>' +
      '<select id="f-watch"><option value="">Watchlist + below floor</option><option value="1"' + (q.watch === '1' ? ' selected' : '') + '>Watchlist only</option><option value="0"' + (q.watch === '0' ? ' selected' : '') + '>Below the floor only</option></select>' +
      '<select id="f-mintvl">' + [['', 'Any TVL'], ['10000000', 'TVL ≥ $10M'], ['50000000', 'TVL ≥ $50M'], ['250000000', 'TVL ≥ $250M']].map(function (o) { return '<option value="' + o[0] + '"' + ((q.mintvl || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      (active.length ? active.map(function (k) { return '<span class="chip f">' + k + ': ' + esc(q[k]) + '</span>'; }).join('') + ' <a href="#/board">clear</a>' : '') +
      '<span class="count">' + rows.length + ' of ' + R.rows.length + ' protocols · click a row for its farm plan</span></div>' +
      '<table><thead><tr>' + COLS.map(function (c) {
        var on = (q.sort || 'implied') === c[0];
        var next = on && q.dir !== 'asc' ? 'asc' : 'desc';
        return '<th class="' + c[2] + '" data-sort="' + c[0] + '" data-dir="' + next + '"' + (on ? ' aria-sort="' + (q.dir === 'asc' ? 'ascending' : 'descending') + '"' : '') + '>' + c[1] + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        var lo = r.implied_low_usd / maxHigh * 100, hi = r.implied_high_usd / maxHigh * 100, mid = r.implied_value_usd / maxHigh * 100;
        return '<tr data-slug="' + esc(r.slug) + '">' +
          '<td class="num">' + r.rank + '</td>' +
          '<td><div class="name">' + esc(r.name) + (r.on_watchlist ? ' <span class="chip watch">watchlist</span>' : '') + '</div><div class="sub">' + chains(r.chains) + '</div></td>' +
          '<td class="hide-s">' + esc(r.category) + '</td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td>' +
          '<td class="num">' + pct(r.change_7d) + '</td>' +
          '<td class="num hide-s">' + days(r.age_days) + '</td>' +
          '<td class="num"><b>' + money(r.implied_value_usd) + '</b> <span class="sub">' + money(r.implied_low_usd) + '-' + money(r.implied_high_usd) + '</span>' +
          '<div class="band"><i style="left:' + lo.toFixed(2) + '%;width:' + Math.max(0.5, hi - lo).toFixed(2) + '%"></i><em style="left:' + mid.toFixed(2) + '%"></em></div></td>' +
          '<td class="num hide-s">' + mult(r.value_per_tvl) + '</td>' +
          '<td>' + conf(r) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    view.innerHTML = html;

    function set(key, value) { var n = Object.assign({}, q); n[key] = value; location.hash = link(n); }
    ['cat', 'chain', 'tier', 'watch', 'mintvl'].forEach(function (k) { document.getElementById('f-' + k).onchange = function (e) { set(k, e.target.value); }; });
    var search = document.getElementById('f-q');
    search.onchange = function () { set('q', search.value.trim()); };
    view.querySelectorAll('th[data-sort]').forEach(function (th) { th.onclick = function () { var n = Object.assign({}, q, { sort: th.dataset.sort, dir: th.dataset.dir }); location.hash = link(n); }; });
    view.querySelectorAll('tbody tr').forEach(function (tr) { tr.onclick = function () { location.hash = '#/p/' + tr.dataset.slug; }; });
  }

  // ---------- detail ----------
  function detail(slug) {
    header('board');
    var r = bySlug[slug];
    if (!r) { view.innerHTML = '<div class="card">No protocol <b>' + esc(slug) + '</b> on this board. <a href="#/board">Back to the board</a></div>'; return; }
    var p = peerByCat[r.category] || R.market;
    var growthIn = r.change_7d === null ? 'no 7d figure: ×1' : 'capped ' + R.params.growth_min_pct + '% to +' + R.params.growth_max_pct + '%, weight ' + R.params.growth_weight;
    var runwayIn = r.age_days === null ? 'no listing date' : r.age_days + ' days with no token';
    view.innerHTML = '<p><a href="#/board">← Board</a> · <a href="' + link({ cat: r.category }) + '">More ' + esc(r.category) + '</a></p>' +
      '<div class="detail"><div class="stack">' +
      '<div class="card"><h2>#' + r.rank + ' ' + esc(r.name) + '</h2><div class="sub">' + esc(r.category) + ' · ' + esc(r.chains.join(', ')) + (r.on_watchlist ? ' · <span class="chip watch">watchlist</span>' : ' · <span class="chip">below the floor or off the list</span>') + '</div>' +
      '<p class="muted" style="margin:12px 0 2px">Implied token value if its record stayed as it is</p><div class="big">' + money(r.implied_value_usd) + '</div>' +
      '<div class="sub">range ' + money(r.implied_low_usd) + ' to ' + money(r.implied_high_usd) + ' (peer quartiles) · ' + conf(r) + '</div>' +
      '<div class="formula">' +
      '<div class="term"><b>' + money(r.tvl_usd) + '</b><span>TVL (snapshot)</span></div><span class="op">×</span>' +
      '<div class="term"><b>' + r.factors.peer_multiple.toFixed(3) + '</b><span>' + 'peer mcap/TVL: ' + esc(p.basis.split(' (')[0]) + ' (n=' + p.n + ')</span></div><span class="op">×</span>' +
      '<div class="term"><b>' + r.factors.growth.toFixed(3) + '</b><span>growth: ' + growthIn + '</span></div><span class="op">×</span>' +
      '<div class="term"><b>' + r.factors.runway.toFixed(3) + '</b><span>runway: ' + runwayIn + '</span></div><span class="op">=</span>' +
      '<div class="term"><b>' + money(r.implied_value_usd) + '</b><span>implied value</span></div></div></div>' +
      '<div class="card"><h3>Farm plan: ' + r.farm.length + ' steps, each with cost and time</h3><ol class="plan">' +
      r.farm.map(function (s) { return '<li><div>' + esc(s.do) + '</div><div class="meta"><span>Cost <b>' + esc(s.cost) + '</b></span><span>Time <b>' + esc(s.time) + '</b></span></div></li>'; }).join('') + '</ol></div>' +
      '</div><div class="stack">' +
      '<div class="card"><h3>Priced against: ' + esc(p.basis === p.category ? p.category : p.basis) + ', tokens that trade</h3>' +
      (p.peers.length ? '<table><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">Mcap</th><th class="num">Mcap/TVL</th></tr></thead><tbody>' +
        p.peers.map(function (x) { return '<tr><td>' + esc(x.name) + (x.symbol ? ' <span class="sub">' + esc(x.symbol) + '</span>' : '') + '</td><td class="num">' + money(x.tvl_usd) + '</td><td class="num">' + money(x.mcap_usd) + '</td><td class="num">' + mult(x.multiple) + '</td></tr>'; }).join('') + '</tbody></table>'
        : '<p class="muted">No token in this category trades in the snapshot, so the market median is used.</p>') +
      '<p class="sub">Peer median ' + (p.n ? mult(p.median) : 'n/a') + ' over ' + p.n + ' traded protocols, shrunk toward the market median ' + mult(R.market.used) + ' with ' + R.params.shrink_k + ' pseudo-peers → ' + mult(p.used) + '.</p></div>' +
      '<div class="card"><h3>Confidence ' + r.confidence + ' / 100</h3>' + (r.confidence_notes.length ? '<ul class="notes">' + r.confidence_notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '<p class="muted">No deductions: deep peer set, dated record, reported growth.</p>') + '</div>' +
      '<div class="card"><h3>Snapshot record</h3><dl class="kv">' +
      [['slug', r.slug], ['tvl_usd', r.tvl_usd], ['change_7d', r.change_7d === null ? 'null' : r.change_7d], ['listed_at', r.listed_at || 'null'], ['token', 'none recorded (gecko_id, symbol, mcap null)'], ['as_of', R.meta.as_of]].map(function (kv) { return '<dt>' + kv[0] + '</dt><dd>' + esc(kv[1]) + '</dd>'; }).join('') +
      '</dl></div></div></div>';
    window.scrollTo(0, 0);
  }

  // ---------- traded ----------
  function traded() {
    header('traded');
    view.innerHTML = '<div class="panel"><div class="bar"><b>Protocols whose token already trades</b><span class="count">' + R.live.length + ' with a market cap · these price the board, they are never ranked on it</span></div>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Mcap</th><th class="num">Mcap/TVL</th><th class="num">7d TVL</th></tr></thead><tbody>' +
      R.live.slice(0, 80).map(function (x) { return '<tr><td><span class="name">' + esc(x.name) + '</span> <span class="sub">' + esc(x.symbol || '') + '</span></td><td>' + esc(x.category) + '</td><td class="num">' + money(x.tvl_usd) + '</td><td class="num">' + money(x.mcap_usd) + '</td><td class="num">' + mult(x.multiple) + '</td><td class="num">' + pct(x.change_7d) + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }

  // ---------- method ----------
  function method() {
    header('method');
    var P = R.params, A = R.assumptions;
    var reasons = {};
    R.set_aside.forEach(function (s) { reasons[s.reason] = (reasons[s.reason] || 0) + 1; });
    view.innerHTML = '<div class="detail"><div class="stack"><div class="card"><h3>How a row is valued</h3>' +
      '<p><b>implied = TVL × peer multiple × growth × runway</b>, every input from the snapshot.</p><ul class="notes">' +
      '<li><b>Peer multiple</b>: median mcap/TVL of the category’s protocols whose token trades, blended in log space with the market median (' + mult(R.market.used) + ') using ' + P.shrink_k + ' pseudo-peers, kept in ' + P.multiple_min + '-' + P.multiple_max + '. Low/high use the 25th/75th percentiles the same way.</li>' +
      '<li><b>Growth</b>: 1 + ' + P.growth_weight + ' × 7d TVL change, the change capped to ' + P.growth_min_pct + '%..+' + P.growth_max_pct + '%.</li>' +
      '<li><b>Runway</b>: ' + P.runway_floor + ' + ' + (1 - P.runway_floor).toFixed(1) + ' × log(1+days)/log(1+' + P.runway_full_days + '), capped at 1; ' + P.runway_unknown + ' with no listing date. A long record with no token is a proven, still-unpriced business.</li>' +
      '<li><b>Confidence</b> starts at 100 and loses points for thin peers, missing dates or growth, a young or volatile record, TVL under $10M, or sitting above the floor yet off the house list.</li></ul>' +
      '<p class="sub">No name is hard-coded: change the snapshot and every rank, value and plan changes with it. Ranks break ties by TVL, then slug, so two runs write the same bytes.</p></div>' +
      '<div class="card"><h3>Kept off the board</h3><ul class="notes">' + Object.keys(reasons).sort().map(function (k) { return '<li>' + esc(k) + ': ' + reasons[k] + '</li>'; }).join('') + '</ul><p class="sub">Exchanges, versioned pools and wrapped, staked or bridged products record no token of their own but ride one that trades (WBTC is Bitcoin).</p></div></div>' +
      '<div class="stack"><div class="card"><h3>Farm-plan assumptions (not in the snapshot)</h3><dl class="kv">' +
      [['test position', '$' + A.test_position_usd], ['core position', '$' + A.core_position_usd], ['gas, L1', A.gas_l1_usd], ['gas, L2/alt-L1', A.gas_l2_usd], ['swap fee', A.swap_fee], ['bridge hop', A.bridge_fee]].map(function (kv) { return '<dt>' + kv[0] + '</dt><dd>' + esc(kv[1]) + '</dd>'; }).join('') +
      '</dl><p class="sub">Plans act on the cheapest chain the protocol lists and size the position against its TVL.</p></div>' +
      '<div class="card"><h3>Peer multiples by category</h3><table><thead><tr><th>Category</th><th>Priced against</th><th class="num">Peers</th><th class="num">Median</th><th class="num">Used</th></tr></thead><tbody>' +
      R.peers.slice().sort(function (a, b) { return b.n - a.n || (a.category < b.category ? -1 : 1); }).map(function (p) { return '<tr><td>' + esc(p.category) + '</td><td class="sub">' + esc(p.basis === p.category ? 'own category' : p.basis.split(' (')[0]) + '</td><td class="num">' + p.n + '</td><td class="num">' + (p.n ? mult(p.median) : 'n/a') + '</td><td class="num">' + mult(p.used) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div></div>';
  }

  function render() {
    var r = parse();
    if (r.parts[0] === 'p' && r.parts[1]) detail(decodeURIComponent(r.parts[1]));
    else if (r.parts[0] === 'traded') traded();
    else if (r.parts[0] === 'method') method();
    else board(r.q);
  }
  window.addEventListener('hashchange', render);
  render();
})();
