  function sortHeader(key, label) {
    return el('th', null, el('button', { type: 'button', text: label + (state.sort === key ? (state.dir > 0 ? ' ↑' : ' ↓') : ''), onclick: function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
      render();
    } }));
  }

  // The pre-token table exposes the model inputs beside the value it implies.
  function radarTable() {
    var rows = shown();
    if (!rows.length) return el('div', { class: 'panel empty' }, 'No protocol matches that filter.');
    var body = el('tbody');
    rows.forEach(function (row) {
      body.appendChild(el('tr', { tabindex: '0', 'aria-selected': state.selected === row.slug ? 'true' : 'false', onclick: function () { openDetail(row.slug); }, onkeydown: function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDetail(row.slug); }
      } },
        el('td', { class: 'num', text: String(row.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: row.name }), el('span', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains || []).slice(0, 2).join(', ') }))),
        el('td', { class: 'num', text: money(row.tvl_usd) }),
        el('td', { class: 'num ' + (row.change_7d === null ? '' : row.change_7d >= 0 ? 'pos' : 'neg'), text: pct(row.change_7d) }),
        el('td', { class: 'num', text: age(row.age_days) }),
        el('td', { class: 'num value', text: money(row.implied_value_usd) }),
        el('td', { class: 'withheld', text: 'NO TOKEN' })
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { text: 'Ranked pre-token protocols. Select a row for the model and the farm plan.' }),
      el('thead', null, el('tr', null, sortHeader('rank', '#'), sortHeader('name', 'PROTOCOL'), sortHeader('tvl_usd', 'TVL'), sortHeader('change_7d', '7D'), sortHeader('age_days', 'AGE'), sortHeader('implied_value_usd', 'IMPLIED'), el('th', { text: 'TOKEN' }))),
      body
    )));
  }

  // The live view is a market fact table, never a scored ranking.
  function liveTable() {
    var rows = shown();
    if (!rows.length) return el('div', { class: 'panel empty' }, 'No live-token protocol matches that filter.');
    var body = el('tbody');
    rows.forEach(function (row) {
      body.appendChild(el('tr', null,
        el('td', { class: 'num', text: '—' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: row.name }), el('span', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains || []).slice(0, 2).join(', ') }))),
        el('td', { class: 'num', text: money(row.tvl_usd) }),
        el('td', { class: 'num ' + (row.change_7d === null ? '' : row.change_7d >= 0 ? 'pos' : 'neg'), text: pct(row.change_7d) }),
        el('td', { class: 'num', text: money(row.mcap_usd) }),
        el('td', { class: 'withheld', text: 'TRADING' })
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { text: 'Tokens already trade here. Market cap is a record, not a prediction, so these rows are outside the radar.' }),
      el('thead', null, el('tr', null, el('th', { text: '#' }), el('th', { text: 'PROTOCOL' }), el('th', { text: 'TVL' }), el('th', { text: '7D' }), el('th', { text: 'MARKET CAP' }), el('th', { text: 'TOKEN' }))),
      body
    )));
  }

  // The method panel prints the model's own constants and the notes written with the data.
