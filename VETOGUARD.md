# Friday service challenge · Fit 211 vetoes

Two trucks dispatch across three depots, twice a day for five days. When a depot reopens on Friday morning, a dispatcher can offer a different truck move. The earlier aggregate fit 211 sometimes vetoes that switch. This edition trains a policy to reconsider a veto when it risks a Friday delivery. The challenge scores every policy on the same 65,536 incident weeks and 131,072 scheduled Friday contracts. [Set a service target](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#challenge) · [Study results](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#results)

## Set a service target

Choose a minimum count of completed Friday contracts, or enter a percentage. The board rounds percentages up to a whole delivery and ranks qualifying policies by net credits earned across all five days. Its default is the observed service count for taking every switch. Change the minimum and share the resulting target link. The study separately tests whether paired 95% intervals establish both an earnings gain and matching Friday deliveries across the 16 fixed demand patterns. [Registered protocol](training/vetoguard/PROTOCOL.md)

## Benchmark your agent

Use Node.js 22 or newer. The simulator and both example agents use only standard libraries. Start on 256 development weeks, then switch to the separate test bank when your policy is ready.

```sh
git clone --branch vetoguard-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite vetoguard --split validation --policy ./examples/fleetweek-agent.mjs --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the example with your own dispatcher. On each of ten dispatches it receives the current observation and the legal joint moves for both trucks. Return one legal action ID within one second. JavaScript agents can export `createPolicy()` to initialize per week. Python agents read a JSON line per decision, write and flush their chosen action ID, and reset their state at epoch zero. [JavaScript example](examples/fleetweek-agent.mjs) · [Python example](examples/fleetweek_agent.py) · [Agent interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite vetoguard --split test --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out fresh.json
node tools/reserve.mjs --verify fresh.json
# Python agents can run the same weeks through the process interface.
node tools/reserve.mjs --suite vetoguard --split test --name 'My Python dispatcher' --out python-fresh.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify python-fresh.json
```

Import the test JSON into the challenge. Your browser replays decisions and checks the score against the released bank before placing your agent on the board. Custom agents can act throughout the week. Each benchmark is now public, so disclose any tuning on the published test weeks when sharing scores. [Import a report](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#own-agent)

| Bank | Weeks | Conditions |
| --- | ---: | --- |
| `validation` | 256 | Two development schedules with depot closures |
| `test` | 65,536 | Sixteen fresh closure schedules, half turn on the final dispatch |
| `clean` | 4,096 | Fresh seeds on those sixteen schedules without closures |
| `archive` | 4,096 | Original double-return pattern without closures |

## Reproduce the study

Use `--policy rl` for the designated primary fit, `fit-101` and `fit-211` for independent training runs, `always` to take every offer, and `parent211` for the earlier aggregate fit. The separate `fit211` identifier is the historical positioning policy. `previous`, `reopen73` and `planner` run the positioning default, previous reopening agent and rolling planner respectively. Use `publicPrior` to keep the primary guard’s rule and thresholds while substituting the rolling planner’s original forecast probabilities.

```sh
npm run audit:vetoguard:fits
npm run audit:vetoguard:study
npm run audit:vetoguard:ledgers
```

[Preregistered design](https://github.com/Arhaan2/evalsim-dispatch/commit/9009342) · [Frozen training source](https://github.com/Arhaan2/evalsim-dispatch/commit/ae5b2ec) · [Evaluation code lock](https://github.com/Arhaan2/evalsim-dispatch/commit/d788740) · [Pre-test checkpoints](https://github.com/Arhaan2/evalsim-dispatch/commit/529f5ba)

The simulator, guard, checkpoints and case banks are free to use under the MIT license. [Previous service challenge](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html#challenge) · [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#vetoguard) · [License](LICENSE)
