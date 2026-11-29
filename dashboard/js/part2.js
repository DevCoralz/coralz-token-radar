  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    state.q = params.get('q') || '';
    state.category = params.get('category') || 'all';
    state.tab = params.get('tab') === 'live' ? 'live' : 'pre-token';
    state.selected = params.get('p') || null;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    window.history.replaceState(null, '', location.pathname + location.search + (params.toString() ? '#' + params : ''));
  }

  // Filtering and sorting happen on the compact rows; rank remains the model's own claim.
  function shown() {
    var q = state.q.trim().toLowerCase();
    var source = state.tab === 'live' ? DATA.live : DATA.rows;
    return source.filter(function (row) {
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (!q) return true;
      return [row.name, row.slug, row.category, (row.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      var av = a[state.sort];
      var bv = b[state.sort];
      if (av === null || av === undefined) av = '';
      if (bv === null || bv === undefined) bv = '';
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return String(a.slug).localeCompare(String(b.slug));
    });
  }

  // The top bar names the desk, the snapshot date and the model version.
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('div', null, el('b', { text: 'Signal Index' }), el('small', { text: 'PRE-TOKEN LAUNCH RADAR' }))),
      el('div', { class: 'top-meta' }, el('span', { text: 'SNAPSHOT ' + DATA.as_of }), el('span', { text: String(DATA.watchlist_size) + ' WATCHLIST' }), el('span', { text: DATA.model_version || 'MODEL' }))
    );
  }

  // The hero states the promise and gives the four counts a reader needs first.
