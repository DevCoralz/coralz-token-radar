  // The page reads only the data file written beside it and keeps all state in one object.
  var DATA = window.RADAR;
  var app = document.getElementById('app');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'rank', dir: 1, selected: null };

  // Small formatters keep every figure short enough to scan in a table cell.
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    return n === null || n === undefined ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(days) {
    if (days === null || days === undefined) return 'unknown';
    return days >= 365 ? (days / 365).toFixed(1) + 'y' : Math.round(days) + 'd';
  }

  // One element builder keeps the markup short and the event wiring visible.
  function el(tag, attrs) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.indexOf('on') === 0) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    });
    // Children may be nodes, strings or arrays of nodes, in the order they were passed.
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (item) { if (item) node.appendChild(item); });
      else if (child.nodeType) node.appendChild(child);
      else node.appendChild(document.createTextNode(String(child)));
    }
    return node;
  }

  // The selected tab, search text and category drive both the table and the URL fragment.
