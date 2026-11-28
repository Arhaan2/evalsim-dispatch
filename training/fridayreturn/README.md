# Learn where the trucks should be on Friday afternoon

The research policy gets one decision after the depot closure warning. It follows positioning fit 101 through Thursday. On Friday morning, if the depot is closed or has reopened, it can choose any legal joint dispatch. On Friday afternoon the frozen fleet controller serves the actual freight from the positions that morning choice produced.

## Model-based reinforcement learning

The agent learns transition probabilities from simulated weeks. It uses the current demand hub, earlier observed hubs, the public demand bulletin, and the latest repair update to predict Friday afternoon demand and depot availability. The model learns how often each outcome occurs in related observations. With few examples for an observation, it gives more weight to the broader group and to the planner’s prior. The simulator’s conditional freight layouts, terminal rewards and travel costs are known.

For each Friday morning move, add its immediate credits and signed deliveries to the expected Friday afternoon return. On each possible afternoon board the frozen controller sees the actual freight and chooses a legal action. The selection rule screens proposed settings on a separate set of complete weeks using both weekly earnings and deliveries. Published checkpoints contain the learned counts, selected settings and the full selection grid. [Policy](../../docs/lib/fridayreturn-policy.js) · [Trainer](fit.mjs) · [Registered selection and evaluation](PROTOCOL.md)

## Reproduce the evidence

The experiment uses CPU simulation and Node.js 24.18.0. The public package supports Node.js 22 or newer and has no external runtime dependencies.

```sh
node training/fridayreturn/fit.mjs --check 73
node training/fridayreturn/audit-fit.mjs 73
npm run audit:fridayreturn:study
npm run audit:fridayreturn:ledgers
```

Repeat the first two commands for seeds 101 and 211, or run `npm run audit:fridayreturn:fits`. The training audit checks the learned probability counts and the returns of legal morning moves by replaying the frozen controller. The ledger audit rebuilds each policy’s week, verifies which Friday loads it actually served, and checks the registered comparisons.

The matched control replaces the learned transition probabilities with the planner’s published probabilities while retaining the action search, service weight, net-credit hurdle and fallback behavior. The separate forecast check scores the probability forecasts against what the afternoon brought. [Matched controls](controls.mjs) · [Forecast diagnostic](FORECASTS.md) · [Benchmark an external agent](../../FRIDAYRETURN.md)
