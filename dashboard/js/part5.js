  function modelPanel() {
    var entries = Object.keys(DATA.model || {}).map(function (key) {
      return el('div', null, el('span', { text: key.replace(/_/g, ' ') }), el('b', { text: String(DATA.model[key]) }));
    });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How the implied value is built' }),
      el('p', { class: 'sub', text: DATA.model_note || 'Every row is scored by one function of the snapshot. No protocol name is special-cased.' }),
      el('div', { class: 'formula', text: DATA.formula || '' }),
      el('div', { class: 'eq' }, entries),
      el('ul', { class: 'notes' }, (DATA.notes || []).map(function (note) { return el('li', { text: note }); }))
    );
  }

  // The detail drawer shows the inputs, the model's parts and the full farm plan.
  var drawer = el('dialog', { class: 'detail' });
  drawer.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (item) { return item.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    drawer.textContent = '';
    drawer.appendChild(el('div', { class: 'detail-head' },
      el('div', null, el('span', { class: 'sub', text: 'RANK ' + row.rank + ' / ' + DATA.board_size }), el('h2', { text: row.name }), el('p', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains || []).join(', ') })),
      el('button', { class: 'close', text: 'Close', onclick: function () { drawer.close(); } })
    ));
    drawer.appendChild(el('section', { class: 'section' },
      el('h3', { text: 'MODEL INPUTS' }),
      el('div', { class: 'eq' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: money(row.tvl_usd) })),
        el('div', null, el('span', { text: '7D change' }), el('b', { text: pct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: age(row.age_days) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'value', text: money(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: row.explanation || '' })
    ));
    drawer.appendChild(el('section', { class: 'section' },
      el('h3', { text: 'FARM PLAN' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (step) {
        var cut = step.indexOf(' Cost: ');
        return el('li', null, el('b', { text: cut < 0 ? step : step.slice(0, cut) }), el('span', { class: 'sub', text: cut < 0 ? '' : step.slice(cut + 1) }));
      }))
    ));
    if (!drawer.open) drawer.showModal();
  }

  // Rendering rebuilds the shell from state; the dialog is reattached after each pass.
  function render() {
    app.textContent = '';
    app.appendChild(el('div', { class: 'shell' }, header(), hero(), scanStrip(), controls(), state.tab === 'live' ? liveTable() : radarTable(), state.tab === 'pre-token' ? modelPanel() : null));
    app.appendChild(drawer);
    if (state.selected && state.tab === 'pre-token') openDetail(state.selected);
  }

  // Deep links survive reloads so a screenshot can open straight into a detail or filter.
  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
