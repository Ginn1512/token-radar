# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Ginn1512/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it ranks every DeFi protocol that records no token by what its token would be worth if
it were priced like the traded protocols of its own kind, and gives each one a farm plan with costs and times.

- **Value model** (`lib/radar.ts`): implied = TVL x peer multiple x growth x runway. The peer multiple is the
  median market cap / TVL of the protocols in the same category whose token trades (a thin category borrows its
  family's peers), shrunk toward the market median; growth uses the 7-day TVL change (capped); runway rewards a
  long record with no token. A low/high band comes from the peers' quartiles and a confidence score lists every
  deduction. No protocol name is hard-coded.
- **Board**: the whole house watchlist plus every pre-token protocol below the floor; exchanges, versioned
  pools and wrapped, staked or bridged products are set aside with their reason; traded tokens are shown apart.
- **Farm plans** (`lib/farm.ts`): 5-6 steps per protocol, each with an action, a cost and a time, on the
  cheapest chain it lists, sized against its TVL; gas and fee figures are stated assumptions.
- **Dashboard** (`dashboard/`): static, no network, sortable and filterable, a detail view per protocol.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
test/determinism.sh <kit>/input/snapshot.json   # two runs, same bytes
tools/shoot.sh out                              # refresh the three screenshots, then run main.ts again
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
