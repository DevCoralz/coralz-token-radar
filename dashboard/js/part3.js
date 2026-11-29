  function hero() {
    return el('section', { class: 'hero' },
      el('div', null,
        el('h1', { text: 'Find the protocols without a token yet.' }),
        el('p', { text: 'Every watchlist protocol appears here, ranked by an implied value derived from the same snapshot figures. Earlier pre-token protocols sit below it. Protocols whose token already trades are kept in a separate view.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, 'Watchlist covered', el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, 'Pre-token ranked', el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, 'Early below the floor', el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, 'Live tokens set aside', el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  // The scan strip gives a quick visual read of the value spread before the table.
  function scanStrip() {
    var top = DATA.rows.slice(0, 90);
    var max = top.length ? top[0].implied_value_usd : 1;
    return el('div', { class: 'scan', 'aria-hidden': 'true' }, top.map(function (row) {
      return el('i', { style: 'height:' + Math.max(4, Math.round(row.implied_value_usd / max * 100)) + '%' });
    }));
  }

  // Search, category and token-status controls write straight back into the state.
  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (row) { return row.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', placeholder: 'Name, category or chain', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var category = el('select', { 'aria-label': 'Filter by category' }, [el('option', { value: 'all', text: 'All categories' })].concat(categories.map(function (name) {
      return el('option', { value: name, text: name, selected: name === state.category ? 'selected' : null });
    })));
    category.addEventListener('change', function () { state.category = category.value; writeHash(); render(); });
    function tabButton(label, value) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === value ? 'true' : 'false', text: label, onclick: function () { state.tab = value; render(); } });
    }
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { text: 'SEARCH' }), search),
      el('div', { class: 'field' }, el('label', { text: 'CATEGORY' }), category),
      el('div', { class: 'field' }, el('label', { text: 'TOKEN' }), el('div', { class: 'tabs' }, tabButton('Pre-token', 'pre-token'), tabButton('Live token', 'live'))),
      el('span', { class: 'count', text: shown().length + ' ROWS' })
    );
  }

  // A header cell sorts the table and shows which column currently leads.
