// Token Radar dashboard: renders window.RADAR (written by main.ts into
// data.js). No network, no fetch: the whole dataset ships in the page.
// URL params drive the three views: ?slug=<slug> opens a detail,
// ?cat=<category> or ?watch=1 filters the board, ?sort=<key> sorts it.
(function () {
  var D = window.RADAR;
  if (!D) { document.getElementById('meta').textContent = 'data.js missing'; return; }
  var rows = D.rows, live = D.live;

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="flat">—</span>';
    var c = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
    return '<span class="' + c + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- header + stats ----
  $('meta').textContent = 'Snapshot ' + D.as_of + ' · DefiLlama · floor $' + (D.floor_usd / 1e6) + 'M · model ' + D.model_version;
  var top = rows[0];
  $('stats').innerHTML =
    '<div class="stat"><b>' + rows.length + '</b><span>protocols ranked</span></div>' +
    '<div class="stat"><b>' + D.watchlist_size + ' / ' + D.watchlist_size + '</b><span>watchlist covered</span></div>' +
    '<div class="stat"><b>' + money(top ? top.implied_value_usd : 0) + '</b><span>top implied value</span></div>' +
    '<div class="stat"><b>' + D.global_multiple.toFixed(2) + '×</b><span>global mcap / TVL</span></div>' +
    '<div class="stat"><b>' + D.live_size + '</b><span>live tokens tracked</span></div>';
  $('foot').textContent = 'Source: ' + D.source + '. Implied values are this radar\u2019s own claim, computed from the snapshot alone; they are not a prediction that any token will be issued. A protocol records no token — never that it has none.';

  // ---- filters ----
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $('cat').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>'); });
  chains.forEach(function (c) { $('chain').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>'); });

  var watchSet = {};
  // The watchlist slugs are the first rows only when they rank top; mark them from the board note instead:
  // main.ts guarantees every watchlist slug is on the board; the page flags them via a data attribute below.
  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '', cat: params.get('cat') || '', chain: params.get('chain') || '',
    watch: params.get('watch') === '1', sort: params.get('sort') || 'rank', slug: params.get('slug') || ''
  };
  $('q').value = state.q; $('cat').value = state.cat; $('chain').value = state.chain;
  $('watch').checked = state.watch; $('sort').value = state.sort;

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.watch && !r.watchlist) return false;
      return true;
    });
    var k = state.sort;
    var key = { rank: 'rank', value: 'implied_value_usd', tvl: 'tvl_usd', growth: 'change_7d', age: 'age_days' }[k] || 'rank';
    out.sort(function (a, b) {
      var av = a[key], bv = b[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return k === 'rank' ? av - bv : bv - av;
    });
    return out;
  }

  function renderBoard() {
    var list = filtered();
    $('row-count').textContent = list.length + ' of ' + rows.length + ' rows';
    $('board-note').textContent = state.watch
      ? 'Watchlist only: every protocol the house rule kept — TVL at or above the $50M floor, no token recorded, not a wrapped, staked or bridged product.'
      : 'Board ranks pre-token protocols only. Live-token protocols are listed separately below with the market\u2019s own values.';
    $('rows').innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '" class="' + (r.rank <= 3 ? 'top3' : '') + (state.slug === r.slug ? ' sel' : '') + '">' +
        '<td>' + r.rank + '</td>' +
        '<td>' + esc(r.name) + '<span class="slug">' + esc(r.slug) + (r.watchlist ? ' · <span class="pill">watchlist</span>' : '') + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + (r.age_days === null ? '—' : r.age_days + 'd') + '</td>' +
        '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td></tr>';
    }).join('');
    document.querySelectorAll('#rows tr').forEach(function (tr) {
      tr.addEventListener('click', function () { showDetail(tr.getAttribute('data-slug')); });
    });
  }

  // ---- detail ----
  function showDetail(slug) {
    var r = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { r = rows[i]; break; }
    if (!r) return;
    state.slug = slug;
    $('detail-slug').textContent = '#' + r.rank + ' · ' + r.slug;
    var steps = (r.farm_steps || []).map(function (s, i) {
      return '<li>' + esc(s) + '</li>';
    }).join('');
    $('detail').innerHTML =
      '<div class="d-head"><div><h3>' + esc(r.name) + '</h3>' +
      '<p class="d-sub">' + esc(r.category || 'No category') + ' · ' + esc(r.chains.join(', ')) +
      ' · TVL ' + money(r.tvl_usd) + ' · 7d ' + (r.change_7d === null ? '—' : r.change_7d.toFixed(1) + '%') +
      ' · tracked since ' + (r.listed_at || 'unknown') + ' · records no token</p></div>' +
      '<div class="big"><small>Implied value</small>' + money(r.implied_value_usd) + '</div></div>' +
      '<div class="math"><span>TVL <b>' + money(r.tvl_usd) + '</b></span><span>×</span>' +
      '<span>category multiple <b>' + r.category_multiple.toFixed(2) + '×</b></span><span>×</span>' +
      '<span>growth <b>' + r.growth_multiplier.toFixed(2) + '×</b></span><span>×</span>' +
      '<span>maturity <b>' + r.maturity_multiplier.toFixed(2) + '×</b></span><span>=</span>' +
      '<span><b>' + money(r.implied_value_usd) + '</b></span></div>' +
      '<h3 style="font-size:15px;margin:0 0 4px">Farm plan</h3>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="note">Farm it before a token exists, if one ever does. Nothing here promises an airdrop: points, snapshots and eligibility are the protocol\u2019s own rules.</p>';
    document.querySelectorAll('#rows tr').forEach(function (tr) {
      tr.classList.toggle('sel', tr.getAttribute('data-slug') === slug);
    });
  }

  // ---- live + multiples ----
  $('live-rows').innerHTML = live.map(function (p) {
    return '<tr><td>' + esc(p.name) + '<span class="slug">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num"><strong>' + money(p.mcap_usd) + '</strong></td>' +
      '<td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');
  $('mult-rows').innerHTML = D.multiples.map(function (m) {
    return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.multiple.toFixed(2) + '×</td><td class="num">' + m.live_count + '</td></tr>';
  }).join('') + '<tr><td><strong>Global fallback</strong></td><td class="num"><strong>' + D.global_multiple.toFixed(2) + '×</strong></td><td class="num">—</td></tr>';

  // ---- events ----
  $('q').addEventListener('input', function () { state.q = this.value; renderBoard(); });
  $('cat').addEventListener('change', function () { state.cat = this.value; renderBoard(); });
  $('chain').addEventListener('change', function () { state.chain = this.value; renderBoard(); });
  $('watch').addEventListener('change', function () { state.watch = this.checked; renderBoard(); });
  $('sort').addEventListener('change', function () { state.sort = this.value; renderBoard(); });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (k) { state.sort = k; $('sort').value = k; renderBoard(); }
    });
  });

  // A deep-linked detail opens at the top, so its view shows the detail first, not the board.
  if (state.slug) {
    var boardPanel = document.getElementById('board-panel');
    boardPanel.parentNode.insertBefore(document.getElementById('detail-panel'), boardPanel);
  }
  renderBoard();
  if (state.slug) showDetail(state.slug);
  else if (rows[0]) showDetail(rows[0].slug);
})();
