# Friday service challenge · Which vetoes should the fleet keep?

Two trucks dispatch from three depots for five simulated days. A reopened depot can give the dispatcher a choice on Friday morning. The frozen aggregate fit 211 sometimes vetoes a proposed move. This edition trains an agent to distinguish a veto that protects a Friday delivery from one that costs a delivery. It forecasts afternoon demand and compares both choices on the same possible freight boards. [Open the service challenge](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#challenge) · [Read the study](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#results)

## Set a target

Set the minimum number of Friday deliveries you require, or enter a percentage. Each of the 131,072 fresh incident weeks has two signed Friday loads. A percentage rounds up to a whole delivery out of 262,144. The board ranks qualifying dispatchers by total net credits across the five-day weeks. The starting target is the service achieved by taking every offered switch. Try the frozen parent's target as well. Use the target link to share a comparison.

The research question uses paired intervals against aggregate fit 211 and taking every switch. The primary must earn more than both, at least match the parent’s Friday service, and strictly beat taking every switch on Friday deliveries. The study also checks whether it strictly improves Friday service over the parent. All policies face identical freight and closure events, including weeks when the parent never vetoes a switch. [Preregistered design](training/vetokeep/PROTOCOL.md)

## Benchmark your own dispatcher

Use Node.js 22 or newer. The simulator and JavaScript starter need no third-party packages. Clone the tagged release and start with the 256 development weeks.

```sh
git clone --branch vetokeep-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite vetokeep --split validation --policy ./examples/fleetweek-agent.mjs --name 'Practice dispatcher' --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the example with your agent. At each of ten dispatches it receives the public observation and legal moves for both trucks and returns one action ID within one second. JavaScript can export `createPolicy()` to initialize once per week. A Python process reads one JSON line per decision, prints and flushes a legal ID, and resets its state at epoch zero. Unlike the trained veto policy, your agent can choose actions all week. [JavaScript starter](examples/fleetweek-agent.mjs) · [Python starter](examples/fleetweek_agent.py) · [Full agent interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite vetokeep --split test --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out fresh.json
node tools/reserve.mjs --verify fresh.json
# Python agents can use the same weeks through the process interface.
node tools/reserve.mjs --suite vetokeep --split test --name 'My Python dispatcher' --out python-fresh.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify python-fresh.json
```

Select the fresh report on the website. Your browser checks the bank, replays the dispatches and recalculates the totals before adding the agent to the target board. A shared scorecard lets readers replay example weeks. Readers can verify the full result locally with the original JSON. The test bank is public for reproduction, so disclose any tuning on those weeks when sharing your scores. [Enter your agent](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#own-agent)

| Bank | Weeks | Conditions |
| --- | ---: | --- |
| `validation` | 256 | Two development schedules with depot closures |
| `test` | 131,072 | Sixteen fresh closure schedules, eight with late demand turns |
| `clean` | 4,096 | The sixteen patterns on different seeds, with no closure |
| `archive` | 4,096 | The historical double-return pattern without a closure |

## Reproduce the experiments

| `--policy` | Dispatcher |
| --- | --- |
| `rl`, `fit-73` | New guard, predesignated primary |
| `fit-101`, `fit-211` | New guard, independent fits |
| `parent211` | Frozen aggregate fit 211, the parent for every veto |
| `guard73` | Primary guard from the preceding service challenge |
| `always` | Take every reopening switch |
| `publicPrior` | Primary rule and selected thresholds with the rolling planner forecast |
| `previous`, `reopen73`, `planner`, `fit211` | Historical positioning fit 101, reopening agent, rolling planner and historical positioning fit 211 |

```sh
npm run audit:vetokeep:fits
npm run audit:vetokeep:study
npm run audit:vetokeep:ledgers
```

Each fit learns a hub forecast from simulator transitions and evaluates the two candidate actions with the frozen terminal dispatcher. The experiment isolates that Friday decision. The matched control keeps the chosen thresholds and substitutes the rolling forecast. [Training source lock](https://github.com/Arhaan2/evalsim-dispatch/commit/beb3fa8) · [Scorer lock](https://github.com/Arhaan2/evalsim-dispatch/commit/4d5de4f) · [Pre-test checkpoints](https://github.com/Arhaan2/evalsim-dispatch/commit/439b068)

The simulator, training source, released checkpoints and fixed synthetic weeks are available under the MIT license. [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#vetokeep) · [Previous veto guard](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#results) · [MIT license](LICENSE)
