/*
 * Pitch Odds — browser wiring. No framework, no build step.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var state = {
    method: 'power',
    american: false,
    names: ['Home', 'Draw', 'Away'],
    prices: ['1.90', '3.50', '4.20']
  };

  function pct(x, dp) { return (x * 100).toFixed(dp === undefined ? 1 : dp) + '%'; }

  function readRows() {
    var rows = document.querySelectorAll('.row');
    var prices = [];
    rows.forEach(function (row) {
      var v = row.querySelector('.price').value.trim();
      if (v === '') return;
      var n = Number(v);
      if (!isFinite(n)) throw new Error('not a price: ' + v);
      prices.push(state.american ? Odds.americanToDecimal(n) : n);
    });
    return prices;
  }

  function renderRows() {
    var body = $('rows');
    body.innerHTML = '';
    state.prices.forEach(function (p, i) {
      var row = document.createElement('div');
      row.className = 'row';
      row.innerHTML =
        '<input class="name" value="' + (state.names[i] || ('Outcome ' + (i + 1))) + '" aria-label="outcome name">' +
        '<input class="price" inputmode="decimal" value="' + p + '" aria-label="decimal odds">' +
        '<button class="del" title="remove outcome" aria-label="remove outcome">&times;</button>';
      row.querySelector('.del').addEventListener('click', function () {
        state.prices.splice(i, 1);
        state.names.splice(i, 1);
        renderRows();
        render();
      });
      row.querySelector('.name').addEventListener('input', function (e) {
        state.names[i] = e.target.value;
      });
      row.querySelector('.price').addEventListener('input', function (e) {
        state.prices[i] = e.target.value;
        render();
      });
      body.appendChild(row);
    });
    $('addRow').disabled = state.prices.length >= 8;
  }

  function render() {
    var error = $('error');
    var table = $('out');
    error.textContent = '';
    var prices;
    try {
      prices = readRows();
      if (prices.length < 2) {
        table.innerHTML = '<p class="muted">Add at least two prices.</p>';
        $('summary').textContent = '';
        return;
      }
      prices.forEach(function (d) {
        if (!(d > 1)) throw new Error('every price must be greater than 1');
      });
    } catch (e) {
      error.textContent = e.message;
      return;
    }

    var r;
    try {
      r = Odds.analyse(prices, state.method);
    } catch (e) {
      error.textContent = e.message;
      return;
    }

    $('summary').innerHTML =
      '<span class="pill">overround ' + pct(r.overround - 1) + '</span>' +
      '<span class="pill">book margin ' + pct(r.margin) + '</span>' +
      '<span class="pill">' + prices.length + ' outcomes</span>';

    var rows = r.quoted.map(function (q, i) {
      var edge = r.edge[i];
      var cls = edge > 0.005 ? 'good' : (edge < -0.005 ? 'bad' : 'flat');
      return '<tr>' +
        '<td class="nm">' + escapeHtml(state.names[i] || 'Outcome ' + (i + 1)) + '</td>' +
        '<td>' + q.toFixed(2) + '</td>' +
        '<td>' + pct(r.raw[i]) + '</td>' +
        '<td class="strong">' + pct(r.fairProb[i]) + '</td>' +
        '<td class="strong">' + r.fairOdds[i].toFixed(2) + '</td>' +
        '<td class="' + cls + '">' + (edge >= 0 ? '+' : '') + (edge * 100).toFixed(1) + '%</td>' +
        '</tr>';
    }).join('');

    table.innerHTML =
      '<table><thead><tr>' +
      '<th>Outcome</th><th>Quoted</th><th>Raw %</th><th>Fair %</th><th>Fair odds</th><th>Edge</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';

    renderDutch(prices);
    renderKelly(r);
  }

  function renderDutch(prices) {
    var d = Odds.dutch(prices);
    var stake = Number($('bank').value) || 0;
    var rows = d.stakes.map(function (s, i) {
      return '<tr><td class="nm">' + escapeHtml(state.names[i] || 'Outcome ' + (i + 1)) + '</td>' +
        '<td>' + pct(s) + '</td>' +
        '<td>' + (s * stake).toFixed(2) + '</td></tr>';
    }).join('');
    $('dutch').innerHTML =
      '<table><thead><tr><th>Outcome</th><th>Share</th><th>Stake</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="muted">Stake ' + stake.toFixed(2) + ' in total and every outcome returns ' +
      (stake * d.returnRate).toFixed(2) + ' — a ' + pct(d.returnRate - 1) + ' loss. That is the margin, made visible.</p>';
  }

  function renderKelly(r) {
    var back = Number($('back').value) || 0;
    var i = Math.max(0, Math.min(back, r.quoted.length - 1));
    var f = Odds.kelly(r.fairProb[i], r.quoted[i]);
    $('kelly').innerHTML = f > 0
      ? '<p>Back <b>' + escapeHtml(state.names[i] || 'Outcome ' + (i + 1)) + '</b> at ' + r.quoted[i].toFixed(2) +
        ' with a fair chance of ' + pct(r.fairProb[i]) + '.</p>' +
        '<p>Kelly: <b>' + pct(f) + '</b> of bankroll. Half Kelly: <b>' + pct(f / 2) + '</b>.</p>'
      : '<p class="muted">No edge on that outcome at this price. Kelly says stake nothing.</p>';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setMethod(m) {
    state.method = m;
    document.querySelectorAll('[data-method]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.method === m);
    });
    render();
  }

  function setFormat(american) {
    // Convert the visible values so the numbers on screen stay the same price.
    state.prices = state.prices.map(function (p) {
      var n = Number(p);
      if (!isFinite(n)) return p;
      try {
        return american ? String(Odds.decimalToAmerican(n)) : Odds.americanToDecimal(n).toFixed(2);
      } catch (e) { return p; }
    });
    state.american = american;
    document.querySelectorAll('[data-format]').forEach(function (b) {
      b.classList.toggle('on', (b.dataset.format === 'american') === american);
    });
    renderRows();
    render();
  }

  document.querySelectorAll('[data-method]').forEach(function (b) {
    b.addEventListener('click', function () { setMethod(b.dataset.method); });
  });
  document.querySelectorAll('[data-format]').forEach(function (b) {
    b.addEventListener('click', function () { setFormat(b.dataset.format === 'american'); });
  });
  $('addRow').addEventListener('click', function () {
    if (state.prices.length >= 8) return;
    state.names.push('Outcome ' + (state.prices.length + 1));
    state.prices.push('');
    renderRows();
    render();
  });
  $('bank').addEventListener('input', render);
  $('back').addEventListener('input', render);

  renderRows();
  render();
})();
