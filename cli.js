#!/usr/bin/env node
/**
 * Pitch Odds from the terminal.
 *
 *   node cli.js 1.90 3.50 4.20
 *   node cli.js --method shin 1.90 3.50 4.20
 *   node cli.js --american +120 -160
 *   node cli.js --kelly 1.90 3.50 4.20 --back 0     (index of the outcome you want to back)
 *   node cli.js --json 1.90 3.50 4.20
 */
'use strict';

var Odds = require('./js/odds.js');

function parseArgs(argv) {
  var out = { method: 'power', american: false, json: false, kelly: null, prices: [] };
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a === '--method') out.method = argv[++i];
    else if (a === '--american') out.american = true;
    else if (a === '--json') out.json = true;
    else if (a === '--kelly') out.kelly = Number(argv[++i]);
    else if (a === '-h' || a === '--help') out.help = true;
    else out.prices.push(a);
  }
  return out;
}

function pct(x) { return (x * 100).toFixed(1) + '%'; }

function main() {
  var args = parseArgs(process.argv.slice(2));
  if (args.help || args.prices.length < 2) {
    console.log('usage: node cli.js [--method normalise|power|shin] [--american] [--json] [--kelly INDEX] <price> <price> ...');
    process.exit(args.help ? 0 : 1);
  }

  var quoted = args.prices.map(function (p) {
    var n = Number(p);
    if (!isFinite(n)) throw new Error('not a price: ' + p);
    return args.american ? Odds.americanToDecimal(n) : n;
  });

  var r = Odds.analyse(quoted, args.method);

  if (args.json) {
    console.log(JSON.stringify({
      method: r.method,
      quoted: r.quoted,
      fairProbability: r.fairProb,
      fairOdds: r.fairOdds,
      edge: r.edge,
      overround: r.overround,
      margin: r.margin
    }, null, 2));
    return;
  }

  console.log('Method: ' + r.method + '   overround: ' + pct(r.overround - 1) + '   book margin: ' + pct(r.margin));
  console.log('');
  console.log('  #   quoted    raw %    fair %   fair odds   edge');
  r.quoted.forEach(function (q, i) {
    console.log(
      '  ' + i + '   ' +
      q.toFixed(2).padStart(6) + '   ' +
      pct(r.raw[i]).padStart(6) + '   ' +
      pct(r.fairProb[i]).padStart(6) + '   ' +
      r.fairOdds[i].toFixed(2).padStart(9) + '   ' +
      (r.edge[i] * 100).toFixed(1).padStart(5) + '%'
    );
  });

  if (args.kelly !== null) {
    var i = args.kelly;
    if (!(i >= 0 && i < quoted.length)) throw new Error('--kelly index out of range');
    var f = Odds.kelly(r.fairProb[i], quoted[i]);
    console.log('');
    console.log('Kelly stake on outcome ' + i + ': ' + pct(f) + ' of bankroll' + (f === 0 ? ' (no edge, do not bet)' : ''));
    console.log('Half Kelly: ' + pct(f / 2) + ' of bankroll');
  }
}

try {
  main();
} catch (e) {
  console.error('error: ' + e.message);
  process.exit(1);
}
