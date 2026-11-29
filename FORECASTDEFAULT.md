# Friday service challenge · Overriding the previous forecast

Two trucks and three depots have ten dispatches to cover a five-day working week. After a depot reopens, a route change can earn more while leaving a Friday delivery out of reach. The previous forecast decides whether to accept each real offer vetoed by aggregate fit 211. This edition learns when switching away from that decision improves the outcome. [Try a service target](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#challenge) · [Read the paired results](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#results)

## Compare dispatchers at a service target

The starting target matches the dispatcher that takes every offered switch. Set a minimum number of Friday deliveries or a percentage of the 262,144 signed Friday contracts. Percentages round up to whole deliveries. Among agents that qualify, the leaderboard ranks total net credits after driving costs and missed-contract fees. A shared target URL opens that same comparison for another visitor. The public page also reports the paired tests of superiority against the frozen aggregate fit 211 and taking every switch. [Inspect decisions](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#controls)

## Enter your agent

Use Node.js 22 or newer. Each JavaScript or Python dispatcher receives the public current state and legal moves and returns a move ID within one second. You can operate the fleet throughout the week. The starter agents and simulator use standard libraries. Begin with the development bank.

```sh
git clone --branch forecastdefault-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite forecastdefault --split validation --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out practice.json
node tools/reserve.mjs --verify practice.json
```

Use your own policy module or a JSON Lines process. Run the fresh bank once after fixing your policy. If you tune on the public cases, disclose that in your comparison.

```sh
node tools/reserve.mjs --suite forecastdefault --split test --policy ./examples/fleetweek-agent.mjs --name 'JavaScript dispatcher' --out fresh.json
node tools/reserve.mjs --verify fresh.json
node tools/reserve.mjs --suite forecastdefault --split test --name 'Python dispatcher' --out python-fresh.json -- python3 examples/fleetweek_agent.py
node tools/reserve.mjs --verify python-fresh.json
```

Import the fresh JSON in the service challenge. The browser replays your actions before ranking your dispatcher. It can export or share a scorecard, and recipients can inspect example weeks. Share the original JSON for full independent replay. [Import a report](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#own-agent) · [JavaScript starter](examples/fleetweek-agent.mjs) · [Python starter](examples/fleetweek_agent.py) · [Interface](FLEETWEEK.md#agent-interface)

## Cases and comparisons

| Split | Weeks | Purpose |
| --- | ---: | --- |
| `validation` | 256 | Integration testing on two development patterns |
| `test` | 131,072 | Sixteen unseen closure patterns, including eight final demand turns |
| `clean` | 4,096 | Same fresh patterns on distinct seeds with open depots |
| `archive` | 4,096 | Double-return pattern with open depots |

| CLI policy | Meaning |
| --- | --- |
| `rl`, `fit-73` | Preregistered primary trained guard |
| `fit-101`, `fit-211` | Two independently trained guards |
| `diagnostic-73`, `diagnostic-101`, `diagnostic-211` | More permissive settings selected before testing |
| `forecast` | Exact previous forecast, including the frozen seed-73 VetoSave active decision rule |
| `publicPrior`, `diagnostic-prior` | The primary or diagnostic seed-73 thresholds using the old forecast |
| `alwaysChallenge` | Always flip the previous forecast at a real aggregate veto |
| `parent211`, `always` | Frozen aggregate fit 211 and taking every offered switch |
| `keep73`, `guard73`, `previous`, `reopen73`, `planner`, `fit211` | Earlier guards, positioning and reopening policies and the rolling planner |

The historic positioning policy `fit211`, the frozen aggregate comparison `parent211` and this study’s independently trained `fit-211` have different checkpoints. The results include earnings and Friday deliveries for all three. The older 13 catches and three useful restorations can be inspected separately from the fresh test. [Historical replay](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#history)

## Reproduce the experiment

```sh
npm run audit:forecastdefault:fits
npm run audit:forecastdefault:study
npm run audit:forecastdefault:ledgers
```

The repository includes the simulation, checkpoints, training and scoring source and the public week manifests. Fit, screening, confirmation and test weeks have separate identities. Built-in agents choose from publicly observed orders, positions, history and bulletins. [Registered endpoints](training/forecastdefault/PROTOCOL.md) · [Training protocol](training/forecastdefault/TRAINING.md) · [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#forecastdefault) · [MIT license](LICENSE)
