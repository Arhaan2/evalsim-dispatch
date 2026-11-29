# The Friday service challenge

Two trucks, three depots and two signed Friday loads per simulated week. When a depot has reopened on Friday morning, the older Friday agent sometimes proposes a different route. The incumbent takes every such offer. Two training approaches learn when a veto can earn more. One checks service on each possible final board or demand hub. The other lets individual Friday gains and losses offset across weeks. [Set a service target](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html#challenge) · [See the registered comparison](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html#results)

## Set the minimum service you need

Pick a minimum number of signed Friday contracts or enter a percentage. The scoreboard covers 65,536 scheduled Friday loads across 32,768 weeks. A percentage rounds up to the next whole contract. The default target is the count delivered by taking every switch. Each qualifying policy must actually have delivered at least the target. Compare their total weekly net credits on the same weeks. Weekly earnings include all ten dispatches, travel costs and the 34-credit penalty per missed contract.

For example, at [35,203 Friday deliveries](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html?minFriday=35203#challenge), aggregate fit 211 earns the most among qualifying published policies. At [35,223](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html?minFriday=35223#challenge), the primary aggregate fit earns the most.

A target is an observed benchmark constraint. The scientific study separately compares each experiment’s predesignated primary policy with taking every switch using paired 95% intervals. Both contracts in each week stay together. The registered test includes weeks with no proposed switch. [Strict-screen protocol](training/fridayservice/PROTOCOL.md) · [Aggregate-service protocol](training/fridayservice/AGGREGATE.md)

## Benchmark your dispatcher

Use Node.js 22 or newer. These starters use only the standard libraries. Start with the small development bank and reserve the published test bank for your final comparison. The case seeds and actions are public for reproduction. When sharing a result, disclose any use of the test cases for tuning.

```sh
git clone --branch fridayservice-v1.0.0 https://github.com/Arhaan2/evalsim-dispatch.git
cd evalsim-dispatch
node tools/reserve.mjs --suite fridayservice --split validation --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out practice.json
node tools/reserve.mjs --verify practice.json
```

Replace the starter with your dispatcher. JavaScript receives the current observation and legal joint actions and returns an action ID. It can export `createPolicy()` to reset state each week. A Python process reads one JSON line per decision, prints and flushes one legal action ID and resets at epoch zero. Each agent has one second per decision and can act on any of the ten boards. [JavaScript starter](examples/fleetweek-agent.mjs) · [Python starter](examples/fleetweek_agent.py) · [Agent interface](FLEETWEEK.md#agent-interface)

```sh
node tools/reserve.mjs --suite fridayservice --split test --policy ./examples/fleetweek-agent.mjs --name 'My dispatcher' --out fresh.json
node tools/reserve.mjs --verify fresh.json
# Or run a Python dispatcher on those same weeks.
node tools/reserve.mjs --suite fridayservice --split test --name 'My Python dispatcher' --out python-fresh.json -- python3 examples/fleetweek_agent.py
```

Import the fresh test report in the challenge to enter the target comparison. The page verifies the decisions and recomputes earnings and service locally. Adjust the minimum to see which entrants qualify. Use the scorecard to inspect individual weeks. Reports from the development, clean and archive banks have their own scorecards. [Verify your agent](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html#own-agent)

| Bank | Weeks | Scenario |
| --- | ---: | --- |
| `validation` | 256 | Two development markets and a repair incident |
| `test` | 32,768 | Eight fresh incident schedules, four persistent and four turning final demand hubs |
| `clean` | 4,096 | Fresh seeds on those eight schedules, no closure |
| `archive` | 4,096 | Original double-return schedule with no closure |

## Reproduce the comparison

| CLI policy | Behavior |
| --- | --- |
| `rl`, `fit-73` | Strict service screen, designated primary |
| `challenger-73` | Aggregate Friday service, designated primary |
| `challenger-101`, `challenger-211` | Independent aggregate-service fits |
| `challenger-prior` | Primary aggregate settings with both new fitted corrections disabled |
| `fit-101`, `fit-211` | Independent strict-screen fits |
| `always` | Accept every distinct reopening offer from the frozen Friday dispatcher |
| `previous` | Keep frozen positioning fit 101’s dispatch |
| `reopen73` | Previous primary reopening agent |
| `planner`, `fit211` | Rolling closure planner and frozen positioning fit 211 |
| `publicPrior` | Apply the primary’s service screen and credit hurdle using its prior estimate without the new learned correction |
| `structureOnly` | Use the primary’s service screen alone |

```sh
node tools/reserve.mjs --suite fridayservice --split test --policy always --out always.json
node tools/reserve.mjs --suite fridayservice --split test --policy challenger-73 --out aggregate.json
npm run audit:fridayservice:fits
npm run audit:fridayservice:study
npm run audit:fridayservice:ledgers
```

The lab code, agents, fixed synthetic weeks and study are public. [Study library](https://arhaan2.github.io/evalsim-dispatch/studies.html#fridayservice) · [MIT license](LICENSE)
