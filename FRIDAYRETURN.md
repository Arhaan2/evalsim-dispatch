# Benchmark a Friday morning dispatcher

Two trucks have two dispatches left. A closed or recently reopened depot can change where the trucks will be useful on Friday afternoon. The study asks whether dispatching differently this morning delivers more Friday contracts than positioning fit 211, earns more than the rolling planner and preserves positioning fit 101’s weekly earnings and service. [Read the study](https://arhaan2.github.io/evalsim-dispatch/fridayreturn.html#results)

## Run a dispatcher

Use Node.js 22 or newer. The tagged checkout contains the simulator, trained policies, reference banks and starters. The JavaScript example has no external dependencies.

```sh
git clone --branch fridayreturn-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite fridayreturn --split validation --policy ./examples/fleetweek-agent.mjs --name "My dispatcher" --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the starter with your own JavaScript decision function. It takes `(observation, legalActions)` and returns a legal joint-action ID. A `createPolicy()` factory can reset state each week. In Python, read one JSON line per decision, flush one legal action ID and reset at epoch zero. Each decision gets one second. Entrants can act on any of the ten boards. The research policies follow positioning fit 101 until Friday morning. [JavaScript starter](examples/fleetweek-agent.mjs) · [Python starter](examples/fleetweek_agent.py) · [Agent interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite fridayreturn --split test --out my-fridays.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify my-fridays.json
```

The CLI compares exact Friday saves and misses, full-week deliveries, net credits and paired uncertainty. In the study, import the report to verify every decision, inspect individual weeks and export a scorecard. [Verify your scorecard](https://arhaan2.github.io/evalsim-dispatch/fridayreturn.html#own-agent)

## Fixed banks

| Split | Weeks | Conditions |
| --- | ---: | --- |
| `validation` | 256 | Two development schedules with a repair incident |
| `test` | 32,768 | Eight new freight schedules, one Tuesday, Wednesday or Thursday closure warning per week |
| `clean` | 4,096 | Same eight schedules, different seeds, no closure |
| `archive` | 4,096 | New draws from the original double-return schedule, no closure |

Use `--manifest` with the suite and split to list the fixed cases. Each half-day issues one signed delivery. Friday saves and misses compare the exact AM or PM load on the same simulated week. Weekly credits include all travel costs and the 34-credit penalty for every missed contract. Both Friday loads stay together when computing the paired 95% intervals. The test bank is public for reproducibility. When sharing a result, disclose which banks you used for tuning.

## Reference policies

| CLI policy | Dispatcher |
| --- | --- |
| `rl`, `fit-73` | New primary Friday morning dispatcher |
| `publicPrior` | Same primary dispatcher settings and action search using the planner’s demand and repair probabilities |
| `fit-101`, `fit-211` | Other two independently trained Friday morning dispatchers |
| `previous`, `fit211` | Frozen positioning fit 101 and positioning fit 211, respectively |
| `guard73` | Primary warning-time dispatcher from the preceding Friday protection study |
| `frozen73`, `planner` | Original switch-cost fit 73 and the rolling closure planner, respectively |

```sh
node tools/reserve.mjs --suite fridayreturn --split test --policy rl --out primary.json
node tools/reserve.mjs --suite fridayreturn --split test --policy previous --out positioning-101.json
npm run audit:fridayreturn:fits
npm run audit:fridayreturn:study
npm run audit:fridayreturn:ledgers
```

The study also replays each new policy with the public planner’s probabilities in place of the learned estimates. The matched control keeps the same legal actions, settings and Friday afternoon dispatcher. [Methods and controls](https://arhaan2.github.io/evalsim-dispatch/fridayreturn.html#methods) · [Registered tests](training/fridayreturn/PROTOCOL.md) · [MIT license](LICENSE)
