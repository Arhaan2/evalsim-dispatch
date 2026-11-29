# Benchmark a Friday switch after reopening

Two trucks have one morning to prepare for Friday afternoon’s loads. When a depot has reopened, the research agent can keep positioning fit 101’s dispatch or take the preceding Friday agent’s proposed switch. Benchmark entrants can dispatch on all ten boards. [Published study and comparisons](https://arhaan2.github.io/evalsim-dispatch/reopenswitch.html#results)

## Run a dispatcher

Use Node.js 22 or newer. The tagged checkout includes the simulator, trained agents and fixed reference results. The JavaScript starter uses the Node standard library.

```sh
git clone --branch reopenswitch-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite reopenswitch --split validation --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the starter with your own decision function. It receives `(observation, legalActions)` and returns a legal joint-action ID within one second. A JavaScript `createPolicy()` factory can reset state each week. A Python dispatcher reads one JSON line per decision, prints and flushes one action ID, and resets at epoch zero. [JavaScript example](examples/fleetweek-agent.mjs) · [Python example](examples/fleetweek_agent.py) · [Full interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite reopenswitch --split test --out my-fridays.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify my-fridays.json
```

Import the JSON report in the study page to verify its decisions, inspect individual weeks and share a scorecard. [Open the scorecard](https://arhaan2.github.io/evalsim-dispatch/reopenswitch.html#own-agent)

## Choose a bank

| Split | Weeks | Use |
| --- | ---: | --- |
| `validation` | 256 | Develop against two closure schedules |
| `test` | 32,768 | Evaluate across eight held-out closure schedules, half with a persistent final demand hub and half with a turn |
| `clean` | 4,096 | Replay those eight patterns on different, closure-free weeks |
| `archive` | 4,096 | Check the original double-return pattern with depots open |

The simulator pairs each policy on identical freight and incidents. Each policy supplies its own truck positions through its actions. Weekly net credits include loaded travel, empty travel and the 34-credit penalty for each missed contract. Friday saves and misses compare the exact AM and PM contracts. Confidence intervals keep each entire week together within its schedule. The test bank is now public. Disclose which banks you used to train or tune a submitted agent.

## Compare dispatchers

| Policy name | Decision rule |
| --- | --- |
| `rl`, `fit-73` | Primary learned reopening gate |
| `fit-101`, `fit-211` | Independent fits of the new gate |
| `previous` | Frozen positioning fit 101, which keeps the incumbent dispatch |
| `publicPrior` | Primary’s thresholds and proposal source using the rolling planner’s demand probabilities |
| `always` | Takes the frozen Friday agent’s proposal whenever the depot has reopened on Friday morning |
| `return73` | Frozen Friday agent from the preceding study, including its interventions while still closed |
| `fit211` | Frozen positioning fit 211, the Friday service comparator |
| `planner` | Rolling closure planner |

```sh
node tools/reserve.mjs --suite reopenswitch --split test --policy rl --out primary.json
node tools/reserve.mjs --verify primary.json
npm run audit:reopenswitch:fits
npm run audit:reopenswitch:study
npm run audit:reopenswitch:ledgers
```

The study records the hypotheses, learning and selection data, frozen checkpoints and matched controls. [Registered protocol](training/reopenswitch/PROTOCOL.md) · [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#reopenswitch) · [MIT license](LICENSE)
