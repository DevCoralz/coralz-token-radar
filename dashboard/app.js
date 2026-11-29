(function () {
  'use strict';

  // The host page injects the board data before this script runs.
  var d = window.RADAR;
  var app = document.getElementById('app');
  var s = { q: '', c: 'all', k: 'rank', p: null, tab: 'pre-token' };

  // Money is shortened so figures stay scannable in table cells.
  function m(n) {
    if (!n && n !== 0) return 'n/a';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }

  // One builder handles elements, text children and event listeners.
  function e(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    });
    // Children may be nodes, strings or arrays of either, so lists render as elements, not one string.
    function add(ch) {
      if (!ch) return;
      if (Array.isArray(ch)) { ch.forEach(add); return; }
      el.appendChild(ch.nodeType ? ch : document.createTextNode(String(ch)));
    }
    [].slice.call(arguments, 2).forEach(add);
    return el;
  }

  // The current search and category select the visible ranked rows.
  function rows() {
    var q = s.q.trim().toLowerCase();
    return d.rows.filter(function (r) {
      if (s.c !== 'all' && (r.category || 'Other') !== s.c) return false;
      return !q || [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      if (a[s.k] < b[s.k]) return -1;
      if (a[s.k] > b[s.k]) return 1;
      return String(a.slug).localeCompare(String(b.slug));
    });
  }

  // The header names the desk and shows the snapshot and model.
  function head() {
    return e('header', { class: 'top' },
      e('div', { class: 'brand' }, e('span', { class: 'mark' }), e('div', null, e('b', { text: 'Signal Index' }), e('small', { text: 'PRE-TOKEN LAUNCH RADAR' }))),
      e('div', { class: 'top-meta' }, e('span', { text: 'SNAPSHOT ' + d.as_of }), e('span', { text: d.watchlist_size + ' WATCHLIST' }), e('span', { text: d.model_version || 'MODEL' })));
  }

  // The hero gives the promise and the four headline counts.
  function hero() {
    return e('section', { class: 'hero' },
      e('div', null, e('h1', { text: 'Find the protocols without a token yet.' }), e('p', { text: 'Every watchlist protocol is ranked here by an implied value built from the same snapshot. Tokens that already trade sit in a separate view.' })),
      e('div', { class: 'facts' },
        e('div', { class: 'fact' }, 'Watchlist covered', e('b', { text: d.watchlist_size + ' / ' + d.watchlist_size })),
        e('div', { class: 'fact' }, 'Pre-token ranked', e('b', { text: String(d.board_size) })),
        e('div', { class: 'fact' }, 'Early below floor', e('b', { text: String(d.early_size) })),
        e('div', { class: 'fact' }, 'Live set aside', e('b', { text: String(d.live_size) }))));
  }

  // A signal strip shows the spread of implied values at a glance.
  function strip() {
    var top = d.rows.slice(0, 80);
    var max = top.length ? top[0].implied_value_usd : 1;
    return e('div', { class: 'scan', 'aria-hidden': 'true' }, top.map(function (r) {
      return e('i', { style: 'height:' + Math.max(4, Math.round(r.implied_value_usd / max * 100)) + '%' });
    }));
  }

  // The two tabs keep the pre-token board apart from the protocols whose token already trades.
  function tabs() {
    function tab(key, label, count) {
      return e('button', { type: 'button', 'aria-pressed': String(s.tab === key), text: label + ' ' + count, onclick: function () {
        if (s.tab === key) return;
        s.tab = key;
        s.p = null;
        render();
      } });
    }
    return e('div', { class: 'tabs' }, tab('pre-token', 'Pre-token', d.rows.length), tab('live', 'Live', d.live.length));
  }

  // Search, category and sort controls write directly to the state.
  function controls() {
    var cats = Array.from(new Set(d.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var q = e('input', { type: 'search', value: s.q, placeholder: 'Name, category or chain', 'aria-label': 'Search' });
    q.addEventListener('input', function () { s.q = q.value; render(); });
    var c = e('select', { 'aria-label': 'Category' }, [e('option', { value: 'all', text: 'All categories' })].concat(cats.map(function (n) { return e('option', { value: n, text: n, selected: n === s.c ? 'selected' : null }); })));
    c.addEventListener('change', function () { s.c = c.value; render(); });
    var k = e('select', { 'aria-label': 'Sort' }, ['rank', 'tvl_usd', 'change_7d', 'implied_value_usd'].map(function (n) { return e('option', { value: n, text: n.replace(/_/g, ' ') }); }));
    k.addEventListener('change', function () { s.k = k.value; render(); });
    return e('div', { class: 'controls' }, tabs(), e('div', { class: 'field' }, e('label', { text: 'SEARCH' }), q), e('div', { class: 'field' }, e('label', { text: 'CATEGORY' }), c), e('div', { class: 'field' }, e('label', { text: 'SORT' }), k), e('span', { class: 'count', text: (s.tab === 'live' ? d.live.length : rows().length) + ' ROWS' }));
  }

  // Each row shows the model inputs beside the value it implies.
  function table() {
    if (s.tab === 'live') return liveTable();
    var body = e('tbody');
    rows().forEach(function (r) {
      body.appendChild(e('tr', { onclick: function () { openDetail(r.slug); } },
        e('td', { class: 'num', text: String(r.rank) }),
        e('td', null, e('div', { class: 'name' }, e('b', { text: r.name }), e('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains || []).slice(0, 2).join(', ') }))),
        e('td', { class: 'num', text: m(r.tvl_usd) }),
        e('td', { class: 'num', text: r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%' }),
        e('td', { class: 'num value', text: m(r.implied_value_usd) }),
        e('td', { class: 'withheld', text: 'NO TOKEN' })));
    });
    return e('div', { class: 'panel' }, e('div', { class: 'table-wrap' }, e('table', null,
      e('caption', { text: 'Ranked pre-token protocols. Select a row for the model and farm plan.' }),
      e('thead', null, e('tr', null, e('th', { text: '#' }), e('th', { text: 'PROTOCOL' }), e('th', { text: 'TVL' }), e('th', { text: '7D' }), e('th', { text: 'IMPLIED' }), e('th', { text: 'TOKEN' }))),
      body)));
  }

  // The Live tab keeps the protocols whose token already trades out of the ranking.
  function liveTable() {
    var q = s.q.trim().toLowerCase();
    var listed = d.live.filter(function (r) {
      if (s.c !== 'all' && (r.category || 'Other') !== s.c) return false;
      return !q || [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var body = e('tbody');
    listed.forEach(function (r, index) {
      body.appendChild(e('tr', null,
        e('td', { class: 'num', text: String(index + 1) }),
        e('td', null, e('div', { class: 'name' }, e('b', { text: r.name }), e('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains || []).slice(0, 2).join(', ') }))),
        e('td', { class: 'num', text: m(r.tvl_usd) }),
        e('td', { class: 'num', text: r.mcap_usd === null ? 'n/a' : m(r.mcap_usd) }),
        e('td', { class: 'num ' + ((r.change_7d || 0) >= 0 ? 'pos' : 'neg'), text: r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%' }),
        e('td', { class: 'withheld', text: 'TRADES' })));
    });
    return e('div', { class: 'panel' }, e('div', { class: 'table-wrap' }, e('table', null,
      e('caption', { text: 'Protocols whose token already trades, by market cap. They are listed apart and never scored.' }),
      e('thead', null, e('tr', null, e('th', { text: '#' }), e('th', { text: 'PROTOCOL' }), e('th', { text: 'TVL' }), e('th', { text: 'MCAP' }), e('th', { text: '7D' }), e('th', { text: 'TOKEN' }))),
      body)));
  }

  // The method panel states the formula and the notes from the data.
  function method() {
    return e('section', { class: 'panel model' }, e('h2', { text: 'How the implied value is built' }), e('p', { class: 'sub', text: 'One function of the snapshot scores every row. No protocol name is special-cased.' }), e('div', { class: 'formula', text: 'TVL × comparable mcap/tvl × momentum × tenure × category × chains × watchlist' }), e('ul', { class: 'notes' }, (d.notes || []).map(function (n) { return e('li', { text: n }); })));
  }

  // The dialog gives a selected protocol its factors and farm plan.
  var dialog = e('dialog', { class: 'detail' });
  function openDetail(slug) {
    var r = d.rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    s.p = slug;
    dialog.textContent = '';
    dialog.appendChild(e('div', { class: 'detail-head' }, e('div', null, e('span', { class: 'sub', text: 'RANK ' + r.rank }), e('h2', { text: r.name })), e('button', { class: 'close', text: 'Close', onclick: function () { s.p = null; dialog.close(); } })));
    dialog.appendChild(e('section', { class: 'section' }, e('h3', { text: 'MODEL INPUTS' }), e('div', { class: 'eq' },
      e('div', null, e('span', { text: 'TVL' }), e('b', { text: m(r.tvl_usd) })),
      e('div', null, e('span', { text: '7D change' }), e('b', { text: r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%' })),
      e('div', null, e('span', { text: 'Growth multiplier' }), e('b', { text: r.growth_multiplier.toFixed(2) + '×' })),
      e('div', null, e('span', { text: 'Tenure multiplier' }), e('b', { text: r.maturity_multiplier.toFixed(2) + '×' })),
      e('div', null, e('span', { text: 'Days listed, no token' }), e('b', { text: r.age_days === null ? 'unreported' : String(r.age_days) })),
      e('div', null, e('span', { text: 'Implied value' }), e('b', { class: 'value', text: m(r.implied_value_usd) })))));
    dialog.appendChild(e('section', { class: 'section' }, e('h3', { text: 'FARM PLAN' }), e('ol', { class: 'steps' }, (r.farm_steps || []).map(function (step) { return e('li', { text: step }); }))));
    if (!dialog.open) dialog.showModal();
  }

  // Rendering rebuilds the shell from the current state.
  function render() {
    app.textContent = '';
    app.appendChild(e('div', { class: 'shell' }, head(), hero(), strip(), controls(), table(), method()));
    app.appendChild(dialog);
    if (s.p) openDetail(s.p);
  }

  // A deep link can open a detail view straight away.
  var hash = window.location.hash.replace(/^#/, '');
  if (hash.indexOf('p=') === 0) s.p = decodeURIComponent(hash.slice(2));
  render();
})();
