# Build the best token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/tangmingxin63-ai/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![Reward](https://make.fun/badge/token-radar-01/tangmingxin63-ai/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Fathom builds a ranked radar from the competition's frozen DefiLlama snapshot. It calibrates circulating-value scenarios with token-bearing peers, separates recorded tokens, and gives each candidate a route to verify costs and exits.

## Run

~~~sh
mkdir -p out
MAKEFUN_OUTPUT_DIR="$PWD/out" node main.ts --input sample/snapshot.json
# Open out/dashboard/index.html.
~~~

Use Node 22. The included sample is the public competition input, dated 14 November 2026. The grader uses `/input/snapshot.json` by default.

The displayed values are scenario estimates conditional on the snapshot, in USD. Fee allocations are planning limits, and the links below document the few product-specific routes. The dashboard runs fully offline.

[Steakhouse vaults](https://www.steakhouse.financial/docs/products/stablecoin-products/vaults) · [Veda Teller and queue](https://docs.veda.tech/architecture-and-flow-of-funds/core-components) · [Symbiotic vault mechanics](https://docs.symbiotic.fi/learn/core-concepts/vault)

[USDD protocol](https://docs.usdd.io/introduction) · [Bittensor market design](https://www.bittensor.com/dtao-whitepaper)

The make.fun dossier helper is vendored unchanged from its public starter kit.

Built with Codex. [Public build record](transcript/) · [Competition requirements](https://make.fun/api/competitions/token-radar-01/requirements)
