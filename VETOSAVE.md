# Friday service challenge · Restoring a veto

The fleet dispatches two trucks between three depots twice a day for five days. When a depot reopens on Friday morning, aggregate fit 211 can veto a proposed route. The previous Veto Keep guard sometimes reverses that veto. This edition learns when to restore it. A restoration can recover a delivery the previous guard gave up. It can also undo a good catch and cost the fleet a Friday delivery. [Open the service challenge](https://arhaan2.github.io/evalsim-dispatch/vetosave.html#challenge) · [Read the results](https://arhaan2.github.io/evalsim-dispatch/vetosave.html#results)

## Set a service target

Choose a minimum Friday delivery count, or enter a percentage of the **262,144 scheduled Friday loads** in the test. A percentage rounds up to the next whole contract. Each entrant faces the same 131,072 weeks. The leaderboard ranks policies that reach the minimum by net credits summed over all five days, including travel costs and missed-contract penalties. The starting target is the service level for taking every switch. Open or copy a target link to share a comparison.

The research results compare the new policy with the frozen aggregate fit 211 and the dispatcher that takes every switch. They also count exactly which of the previous guard’s helpful reversals it retained and which service-improving vetoes it restored. The study library separates fresh outcomes from the replay of the 17 and 14 historical cases. [Registered criteria](training/vetosave/PROTOCOL.md) · [Training and selection](training/vetosave/TRAINING.md)

## Run your dispatcher

Use Node.js 22 or newer. The simulator and both starter policies use only standard libraries. Clone the release and start with the 256-week validation bank.

```sh
git clone --branch vetosave-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite vetosave --split validation --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the example with your own policy. At each dispatch it receives the public observation and legal joint moves, and returns one action ID within one second. JavaScript can export `createPolicy()` to initialize each week. Python reads one JSON line per decision, flushes a legal action ID, and resets its week state at epoch zero. An entrant can dispatch the fleet in all ten rounds. [JavaScript starter](examples/fleetweek-agent.mjs) · [Python starter](examples/fleetweek_agent.py) · [Agent interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite vetosave --split test --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out fresh.json
node tools/reserve.mjs --verify fresh.json
# Python uses the same bank through the process interface.
node tools/reserve.mjs --suite vetosave --split test --name 'My Python dispatcher' --out python-fresh.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify python-fresh.json
```

Import your fresh JSON in the service challenge. Your browser replays the actions and checks earnings and service before adding your dispatcher to the board. The shared scorecard includes example weeks for others to inspect. They can use the original JSON to verify every dispatch. Disclose any tuning on these public test weeks when sharing a result. [Enter your agent](https://arhaan2.github.io/evalsim-dispatch/vetosave.html#own-agent)

| Split | Weeks | Conditions |
| --- | ---: | --- |
| `validation` | 256 | Two development patterns with depot closures |
| `test` | 131,072 | Sixteen new closure schedules, eight with a final demand turn |
| `clean` | 4,096 | The fresh schedules on separate seeds without closures |
| `archive` | 4,096 | The historical double-return schedule without closures |

## Reproduce the comparison

| CLI policy | Dispatcher |
| --- | --- |
| `rl`, `fit-73` | New primary, with an independent catch-preservation check before deployment |
| `fit-101`, `fit-211` | Independent new fits, same selection method |
| `active-73`, `active-101`, `active-211` | Separately registered active challengers, with their own decisions and scores |
| `publicPrior`, `active-prior` | Corresponding seed-73 rules with the fitted forecast correction disabled |
| `keep73` | Incumbent Veto Keep guard that made the original 17 and 14 decisions |
| `parent211` | Frozen aggregate fit 211 |
| `always` | Take every offered switch |
| `guard73`, `previous`, `reopen73`, `planner`, `fit211` | Previous veto guard, historical positioning fit 101, reopening agent, rolling planner and historical positioning fit 211 |

```sh
npm run audit:vetosave:fits
npm run audit:vetosave:study
npm run audit:vetosave:ledgers
```

The MIT-licensed release includes the simulator, training and scoring source, checkpoints, and signed weekly ledgers for the challenge. [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#vetosave) · [Previous edition](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#results) · [MIT license](LICENSE)
