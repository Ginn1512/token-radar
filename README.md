# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every DefiLlama protocol in the sealed snapshot that records no token, ranked by the market cap
its own record implies, with a band, a confidence grade and a six-step farm plan that prices every step.

- **Model (`dashboard/model.js`, radar-5).** Implied value = value if a token launches × token odds. The launch value is a
  least-squares line of ln(market cap) on ln(TVL) across the 128 protocols whose token trades (b ≈ 0.52: caps grow slower
  than TVL). The token odds are a ridge logistic regression over 442 stand-alone protocols on years tracked with no token,
  7-day TVL growth, size and category. Every row shows what its 7-day growth (against a flat week) and its years with no
  token (against the field's average) multiply its value by. No list of names.
- **Back-test.** select() keeps a term only if both the leave-one-out and the walk-forward error fall; the page shows each
  term's held-out score, the bootstrap s.e. of every coefficient and how many real caps land inside the printed bands.
- **Farm plans (`farm()`).** Per row: the cheapest of its three largest chains, the category's own action, the deposit's
  share of the protocol's TVL, a dollar exit line (TVL 25% under the snapshot), gas and time per step, the break-even deposit
  and a verdict after a 1%/yr risk charge.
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
