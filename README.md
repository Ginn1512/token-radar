# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every DefiLlama protocol in the sealed snapshot that records no token, ranked by the market cap
its own record implies, with a band, a confidence grade and a six-step farm plan that prices every step.

- **Model (`dashboard/model.js`, radar-2).** A least-squares line of ln(market cap) on ln(TVL) across every protocol whose
  token trades (b ≈ 0.52: caps grow slower than TVL), plus the category's shrunk offset, times a 7-day growth factor and a
  track-record factor for how long the protocol has run with no token. No list of names. The band is the middle half of
  the traded tokens' misses.
- **Back-test.** Each traded token is priced blind (line refitted without it); the page shows the median miss and how many
  real caps land inside the band.
- **One model, two readers.** `main.ts` runs `dashboard/model.js` to write `board.json`; the page runs the same file on the
  raw snapshot and checks every value against `board.json`.
- **Page.** Sortable, filterable board (scope, category, chain, confidence, search), a detail drawer (how the number is
  built, where it sits among traded tokens, farm plan with cost and time per step), the traded yardstick, the set-aside
  list with reasons, and the method.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
test/determinism.sh <kit>/input/snapshot.json   # two runs, byte for byte
tools/build.sh <kit>/input/snapshot.json        # run, screenshot (Playwright), run again
```

Implied values are this entry's estimates from the snapshot, not prices, forecasts or advice.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
