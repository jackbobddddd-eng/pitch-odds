# Pitch Odds

Paste the odds from a bookmaker, a prediction market, or a friend's group chat, and
see what the market actually thinks each outcome is worth once the margin is taken
out. Runs entirely in the browser. No account, no server, no network calls.

**Live:** https://jackbobddddd-eng.github.io/pitch-odds/

## What it does

A book of odds like `1.90 / 3.50 / 4.20` does not add up to 100%. Turn each price
into a probability (`1 / price`) and you get 105%, not 100%. That extra 5% is the
**overround**, and the **margin** — the slice of every stake the book keeps — is
about 4.8%.

Pitch Odds removes it and shows you the honest price:

| Outcome | Quoted | Raw % | Fair % | Fair odds | Edge |
|---|---|---|---|---|---|
| Home | 1.90 | 52.6% | 51.0% | 1.96 | +3.2% |
| Draw | 3.50 | 28.6% | 26.8% | 3.72 | +6.4% |
| Away | 4.20 | 23.8% | 22.2% | 4.51 | +7.4% |

It also does the two things people usually want next:

- **Dutch the book** — split a stake across every outcome so each one returns the
  same amount, which makes the margin visible as a guaranteed loss.
- **Kelly stake** — how much of a bankroll the fair probability says to put on one
  outcome at the quoted price.

## The three methods

The margin has to come out of *somewhere*, and there is no single right answer.

- **Proportional** — divide each raw probability by their sum. Simple, and known to
  overrate longshots (the favourite–longshot bias).
- **Power (logarithmic)** — find `k` so that `sum((1/price)^k) = 1`. Keeps the shape
  of the prices instead of flattening them. This is the default.
- **Shin** — assumes some of the money in the market is informed and solves for that
  share. Tends to land close to power on small margins and diverge on wide ones.

All three agree exactly on a book with no margin.

## A worked example

To see where the three methods diverge, take three three-way books for the same match: a tight book (`1.90 / 3.50 / 4.20`), a wide book (`1.75 / 3.60 / 4.80`), and a deliberately lopsided book (`1.20 / 7.00 / 15.00`).

```
node cli.js --method power 1.90 3.50 4.20
node cli.js --method normalise 1.90 3.50 4.20
node cli.js --method shin 1.90 3.50 4.20

node cli.js --method power 1.75 3.60 4.80
node cli.js --method normalise 1.75 3.60 4.80
node cli.js --method shin 1.75 3.60 4.80

node cli.js --method power 1.20 7.00 15.00
node cli.js --method normalise 1.20 7.00 15.00
node cli.js --method shin 1.20 7.00 15.00
```

**Tight book (`1.90 3.50 4.20`)** — margin `4.8%`

| Method | Favourite fair % | Longshot fair % | Margin |
|---|---|---|---|
| Proportional (`normalise`) | 50.1% | 22.7% | 4.8% |
| Power | 51.0% | 22.2% | 4.8% |
| Shin | 50.7% | 22.3% | 4.8% |

**Wide book (`1.75 3.60 4.80`)** — margin `5.4%`

| Method | Favourite fair % | Longshot fair % | Margin |
|---|---|---|---|
| Proportional (`normalise`) | 54.0% | 19.7% | 5.4% |
| Power | 55.3% | 19.0% | 5.4% |
| Shin | 54.9% | 19.1% | 5.4% |

**Lopsided book (`1.20 7.00 15.00`)** — margin `4.1%`

| Method | Favourite fair % | Longshot fair % | Margin |
|---|---|---|---|
| Proportional (`normalise`) | 79.9% | 6.4% | 4.1% |
| Power | 82.2% | 5.4% | 4.1% |
| Shin | 81.4% | 5.6% | 4.1% |

Proportional assumes the bookmaker applies margin uniformly across all outcomes, power assumes margin scales logarithmically with implied probability, and Shin assumes a fraction of informed bettors forces wider shading on longshots. In practice, on a tight book the methods sit within a percentage point of each other, but on a wide or lopsided book the spread between proportional and power/Shin on the favourite (`2.3%` on the lopsided example) and on the longshot (`1.0%` in probability, or `15.64` vs `18.37` in fair odds) is larger than almost any edge you are likely to find — so the choice of method changes the fair price more than the bet itself.

## Run it

There is nothing to install. The page is three static files plus one script:

```
git clone https://github.com/jackbobddddd-eng/pitch-odds.git
cd pitch-odds
open index.html          # or: python3 -m http.server 8000
```

The CLI needs Node 18 or newer and has no dependencies:

```
node cli.js 1.90 3.50 4.20
node cli.js --method shin 1.90 3.50 4.20
node cli.js --american +150 -200
node cli.js --kelly 2 1.90 3.50 4.20      # Kelly on the third outcome
node cli.js --json 1.90 3.50 4.20
```

Tests:

```
node test/odds.test.js
```

`js/odds.js` is the whole model — pure functions, no DOM, loaded by the page and by
`require()` in Node, so the tests exercise exactly the code the page runs.

## Files

```
index.html          the page
style.css           styles, no framework
js/odds.js          the maths (normalisation, margin, Kelly, dutch, conversions)
js/app.js           DOM wiring for the page
cli.js              same maths from the terminal
test/odds.test.js   19 assertions, plain assert, no dependencies
```

## Contributing

Issues labelled `good first issue` are scoped to one file each and come with
acceptance criteria. Anything in `js/odds.js` needs a test in
`test/odds.test.js` alongside it. No build step, no dependencies — please keep it
that way.

## Licence

MIT. See [LICENSE](LICENSE).

For understanding prices, not for betting advice. Every model here is an estimate;
a market can be right and you can be wrong.
