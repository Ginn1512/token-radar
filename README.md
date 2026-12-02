# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every DefiLlama protocol in the sealed snapshot that records no token, ranked by the market cap
its own record implies, with a band, a confidence grade and a six-step farm plan that prices every step.

- **Model (`dashboard/model.js`, radar-3).** A least-squares line of ln(market cap) on ln(TVL) across every protocol whose
  token trades (`fitValue()`, b ≈ 0.52: caps grow slower than TVL), times token odds (`fitOdds()`, a ridge logistic fit of
  years with no token, category, TVL and 7-day growth over every stand-alone protocol). A term stays only if it lowers
  both held-out errors. No list of names. The band is P10-P90 of the leave-one-out misses.
- **Back-test.** Each traded token is priced blind (line refitted without it); the page shows the median miss and how many
  real caps land inside the band.
- **One model, two readers.** `main.ts` runs `dashboard/model.js` to write `board.json`; the page runs the same file on the
  raw snapshot and checks every value against `board.json`.
- **Farm rule (`farm()`).** Deposit 0.02% of TVL, rounded to $100 and kept within $1,000-$25,000. The expected drop must
  beat gas, fees and a 1%/yr risk charge over the deposit's own yield; FARM also needs $25 an hour. A week already past
  the 25% exit rule is SKIP. Every plan states the drop share at which it breaks even.
- **Page.** Sortable, filterable board (verdict, "pays by a 15% drop", scope, category, chain, search), a detail drawer
  (how the number is built, where it sits among traded tokens, the farm plan with cost and time per step, net over drop
  share x deposit), the traded yardstick and the set-aside list with reasons.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
test/determinism.sh <kit>/input/snapshot.json   # two runs, byte for byte
tools/build.sh <kit>/input/snapshot.json        # run, screenshot (Playwright), run again
```

Implied values are this entry's estimates from the snapshot, not prices, forecasts or advice.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
