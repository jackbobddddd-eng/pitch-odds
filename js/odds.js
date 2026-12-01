/*
 * Pitch Odds — pure math, no DOM.
 *
 * Everything here works in the bookmaker convention: a decimal odd `d`
 * implies probability 1/d. Removing the overround (the margin a book builds
 * into a market) is what turns quoted prices into honest probabilities.
 *
 * Loaded as a plain <script> in the browser (exposes window.Odds) and as a
 * CommonJS module in Node (module.exports), so the tests run the same code
 * the page runs.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Odds = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS = 1e-9;

  function isFiniteNumber(x) {
    return typeof x === 'number' && isFinite(x);
  }

  /** Decimal odds -> implied probability (raw, margin still inside). */
  function impliedProbability(decimalOdds) {
    if (!isFiniteNumber(decimalOdds) || decimalOdds <= 1) {
      throw new Error('decimal odds must be a number greater than 1');
    }
    return 1 / decimalOdds;
  }

  /** Total of the raw implied probabilities: > 1 means a margin is present. */
  function overround(decimalOdds) {
    if (!Array.isArray(decimalOdds) || decimalOdds.length === 0) {
      throw new Error('overround needs at least one price');
    }
    return decimalOdds.reduce(function (sum, d) {
      return sum + impliedProbability(d);
    }, 0);
  }

  /** The book's margin as a fraction of the amount staked to return 1 unit on every outcome. */
  function margin(decimalOdds) {
    var total = overround(decimalOdds);
    return (total - 1) / total;
  }

  /**
   * Basic normalisation: divide each raw probability by the sum.
   * Simple, but it pulls longshots toward the field (favourite–longshot bias).
   */
  function normalise(decimalOdds) {
    var raw = decimalOdds.map(impliedProbability);
    var total = raw.reduce(function (a, b) { return a + b; }, 0);
    return raw.map(function (p) { return p / total; });
  }

  /**
   * Power (logarithmic) normalisation: find k so that sum((1/d)^k) == 1.
   * Keeps the relative shape of the prices instead of flattening them.
   * Solved by bisection, which is plenty for a handful of outcomes.
   */
  function powerNormalise(decimalOdds) {
    var raw = decimalOdds.map(impliedProbability);
    if (raw.length === 1) return [1];
    var lo = 1, hi = 1;
    function total(k) {
      return raw.reduce(function (s, p) { return s + Math.pow(p, k); }, 0);
    }
    // Grow hi until the powered sum drops below 1.
    for (var i = 0; i < 200 && total(hi) > 1; i++) hi *= 1.5;
    for (var j = 0; j < 200; j++) {
      var mid = (lo + hi) / 2;
      if (total(mid) > 1) lo = mid; else hi = mid;
      if (hi - lo < 1e-12) break;
    }
    var k = (lo + hi) / 2;
    return raw.map(function (p) { return Math.pow(p, k); });
  }

  /** Shin's model: assumes a share z of the book is informed money, solves for z. */
  function shinNormalise(decimalOdds) {
    var raw = decimalOdds.map(impliedProbability);
    var n = raw.length;
    if (n === 1) return [1];
    var booksum = raw.reduce(function (a, b) { return a + b; }, 0);

    // Shin's solution for a share z of informed money:
    //   p_i = (sqrt(z^2 + 4(1-z) * pi_i^2 / B) - z) / (2(1-z))
    // At z = 0 this collapses to the proportional split, which sums to 1 only
    // when the book is fair; otherwise the solution is somewhere above 0.
    function probs(z) {
      if (z < 1e-12) return normalise(decimalOdds);
      return raw.map(function (p) {
        return (Math.sqrt(z * z + 4 * (1 - z) * (p * p) / booksum) - z) / (2 * (1 - z));
      });
    }
    function total(z) {
      return probs(z).reduce(function (a, b) { return a + b; }, 0);
    }

    // A book with no margin needs no adjustment.
    if (booksum <= 1 + 1e-12) return normalise(decimalOdds);

    var lo = 0, hi = 1e-6;
    for (var g = 0; g < 200 && total(hi) > 1; g++) hi *= 1.5;
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (total(mid) > 1) lo = mid; else hi = mid;
      if (hi - lo < 1e-12) break;
    }
    var probsOut = probs((lo + hi) / 2);
    var s = probsOut.reduce(function (a, b) { return a + b; }, 0);
    return probsOut.map(function (p) { return p / s; });
  }

  var METHODS = {
    normalise: normalise,
    power: powerNormalise,
    shin: shinNormalise
  };

  /**
   * Fair decimal odds from quoted odds, plus the edge on each outcome.
   * edge = fairOdds / quotedOdds - 1 (positive: the price is generous).
   */
  function analyse(decimalOdds, method) {
    var m = method || 'power';
    var fn = METHODS[m];
    if (!fn) throw new Error('unknown method: ' + m);
    var fair = fn(decimalOdds);
    return {
      method: m,
      quoted: decimalOdds.slice(),
      raw: decimalOdds.map(impliedProbability),
      fairProb: fair,
      fairOdds: fair.map(function (p) { return 1 / p; }),
      edge: fair.map(function (p, i) { return (1 / p) / decimalOdds[i] - 1; }),
      overround: overround(decimalOdds),
      margin: margin(decimalOdds)
    };
  }

  /** Kelly stake as a fraction of bankroll for a single priced outcome. */
  function kelly(prob, decimalOdds) {
    var b = decimalOdds - 1;
    if (b <= 0) throw new Error('decimal odds must be greater than 1');
    var f = (prob * decimalOdds - 1) / b;
    return f > 0 ? f : 0;
  }

  /** One book's stake split that returns the same amount whatever happens. */
  function dutch(decimalOdds) {
    var inv = decimalOdds.map(function (d) { return 1 / d; });
    var total = inv.reduce(function (a, b) { return a + b; }, 0);
    return {
      stakes: inv.map(function (x) { return x / total; }),
      returnRate: 1 / total
    };
  }

  /**
   * Combine prices from several books, taking the best price per outcome.
   * `books` is an array of arrays: books[i][j] is book i's price for outcome j.
   */
  function bestOf(books) {
    if (!Array.isArray(books) || books.length === 0) throw new Error('bestOf needs at least one book');
    var n = books[0].length;
    var best = new Array(n).fill(-Infinity);
    books.forEach(function (row) {
      if (row.length !== n) throw new Error('every book must price the same outcomes');
      row.forEach(function (d, j) {
        impliedProbability(d); // validates
        if (d > best[j]) best[j] = d;
      });
    });
    return best;
  }

  /** American odds <-> decimal, because half the internet quotes it the other way. */
  function americanToDecimal(american) {
    if (!isFiniteNumber(american) || american === 0 || (american > -100 && american < 100)) {
      throw new Error('american odds are +/-100 or beyond, never between');
    }
    return american > 0 ? american / 100 + 1 : 100 / Math.abs(american) + 1;
  }

  function decimalToAmerican(decimalOdds) {
    if (!isFiniteNumber(decimalOdds) || decimalOdds <= 1 + EPS) {
      throw new Error('decimal odds must be greater than 1');
    }
    return decimalOdds >= 2
      ? Math.round((decimalOdds - 1) * 100)
      : -Math.round(100 / (decimalOdds - 1));
  }

  /** Parse "2.5, 3.2, 3.4" or "2.5 3.2 3.4" into numbers. */
  function parsePrices(text) {
    return String(text)
      .split(/[\s,;]+/)
      .filter(function (s) { return s.length > 0; })
      .map(function (s) {
        var n = Number(s);
        if (!isFiniteNumber(n)) throw new Error('not a price: ' + s);
        return n;
      });
  }

  return {
    impliedProbability: impliedProbability,
    overround: overround,
    margin: margin,
    normalise: normalise,
    powerNormalise: powerNormalise,
    shinNormalise: shinNormalise,
    analyse: analyse,
    kelly: kelly,
    dutch: dutch,
    bestOf: bestOf,
    americanToDecimal: americanToDecimal,
    decimalToAmerican: decimalToAmerican,
    parsePrices: parsePrices,
    METHODS: METHODS
  };
});
