/**
 * Run with: node test/odds.test.js   (Node 18+, no dependencies)
 */
'use strict';

var assert = require('assert');
var Odds = require('../js/odds.js');

var passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (e) {
    console.log('  FAIL ' + name + '\n       ' + e.message);
    process.exitCode = 1;
  }
}

function close(a, b, tol) {
  assert.ok(Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol), a + ' != ' + b);
}

var prices = [1.90, 3.50, 4.20];

test('implied probability is 1/odds', function () {
  close(Odds.impliedProbability(2), 0.5);
  close(Odds.impliedProbability(4), 0.25);
});

test('implied probability rejects odds of 1 or less', function () {
  assert.throws(function () { Odds.impliedProbability(1); });
  assert.throws(function () { Odds.impliedProbability(0.9); });
});

test('overround of a three-way book', function () {
  // 1/1.9 + 1/3.5 + 1/4.2 = 1.0501...
  close(Odds.overround(prices), 1 / 1.9 + 1 / 3.5 + 1 / 4.2);
  assert.ok(Odds.overround(prices) > 1);
});

test('margin is the loss rate, not the overround', function () {
  var m = Odds.margin(prices);
  close(m, (Odds.overround(prices) - 1) / Odds.overround(prices));
});

test('proportional normalisation sums to 1', function () {
  var p = Odds.normalise(prices);
  close(p.reduce(function (a, b) { return a + b; }, 0), 1);
  close(p[0], (1 / 1.9) / Odds.overround(prices));
});

test('power normalisation sums to 1 and keeps the favourite first', function () {
  var p = Odds.powerNormalise(prices);
  close(p.reduce(function (a, b) { return a + b; }, 0), 1, 1e-9);
  assert.ok(p[0] > p[1] && p[1] > p[2]);
});

test('power normalisation shrinks the favourite less than proportional', function () {
  var prop = Odds.normalise(prices);
  var power = Odds.powerNormalise(prices);
  // The longshot is pulled down, the favourite pushed up, relative to proportional.
  assert.ok(power[2] < prop[2], 'longshot should be lower under power');
  assert.ok(power[0] > prop[0], 'favourite should be higher under power');
});

test('shin normalisation sums to 1 and orders outcomes', function () {
  var p = Odds.shinNormalise(prices);
  close(p.reduce(function (a, b) { return a + b; }, 0), 1, 1e-9);
  assert.ok(p[0] > p[1] && p[1] > p[2]);
});

test('a fair book (no margin) is left alone by every method', function () {
  var fair = [2, 4, 4]; // 0.5 + 0.25 + 0.25 = 1
  ['normalise', 'power', 'shin'].forEach(function (m) {
    var r = Odds.analyse(fair, m);
    close(r.fairProb[0], 0.5, 1e-6);
    close(r.fairProb[1], 0.25, 1e-6);
    close(r.fairProb[2], 0.25, 1e-6);
    close(r.edge[0], 0, 1e-6);
  });
});

test('analyse reports edge as fair over quoted minus one', function () {
  var r = Odds.analyse(prices, 'power');
  r.edge.forEach(function (e, i) {
    close(e, (1 / r.fairProb[i]) / prices[i] - 1);
  });
  assert.ok(r.edge[2] > 0, 'the longshot is the one the book overprices');
});

test('shin and proportional agree on a small margin, power sits between', function () {
  var prop = Odds.normalise(prices);
  var shin = Odds.shinNormalise(prices);
  var power = Odds.powerNormalise(prices);
  // Both move probability toward the favourite as the margin comes out,
  // and they land within a couple of points of each other.
  assert.ok(shin[0] > prop[0], 'shin should raise the favourite above proportional');
  assert.ok(shin[2] < prop[2], 'shin should lower the longshot below proportional');
  assert.ok(Math.abs(shin[0] - prop[0]) < 0.02);
  assert.ok(power[0] > shin[0]);
});

test('unknown method throws', function () {
  assert.throws(function () { Odds.analyse(prices, 'vibes'); });
});

test('kelly is zero without an edge', function () {
  close(Odds.kelly(0.25, 4), 0);
  close(Odds.kelly(0.2, 4), 0);
});

test('kelly with an edge', function () {
  // fair 30% at 4.00: f = (0.3*4 - 1) / 3 = 0.0666...
  close(Odds.kelly(0.3, 4), (1.2 - 1) / 3);
});

test('dutch stakes equalise the return', function () {
  var d = Odds.dutch([2, 4]);
  close(d.stakes[0], 2 / 3);
  close(d.stakes[1], 1 / 3);
  close(d.returnRate, 4 / 3);
  // Every outcome returns the same amount.
  close(d.stakes[0] * 2, d.stakes[1] * 4);
});

test('best of several books takes the top price per outcome', function () {
  var best = Odds.bestOf([[1.90, 3.40, 4.00], [1.85, 3.60, 4.20]]);
  assert.deepStrictEqual(best, [1.90, 3.60, 4.20]);
});

test('best of rejects books that price a different number of outcomes', function () {
  assert.throws(function () { Odds.bestOf([[2, 3], [2]]); });
});

test('american odds convert both ways', function () {
  close(Odds.americanToDecimal(150), 2.5);
  close(Odds.americanToDecimal(-200), 1.5);
  assert.strictEqual(Odds.decimalToAmerican(2.5), 150);
  assert.strictEqual(Odds.decimalToAmerican(1.5), -200);
  assert.throws(function () { Odds.americanToDecimal(50); });
});

test('parsePrices handles commas, spaces and semicolons', function () {
  assert.deepStrictEqual(Odds.parsePrices('1.9, 3.5; 4.2'), [1.9, 3.5, 4.2]);
  assert.deepStrictEqual(Odds.parsePrices(' 2  4 '), [2, 4]);
  assert.throws(function () { Odds.parsePrices('2, abc'); });
});

console.log('\n' + passed + ' passing');
