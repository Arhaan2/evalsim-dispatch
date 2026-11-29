# Which Friday switches pay after a depot reopens?

The preceding Friday dispatcher delivered extra contracts after a depot reopened but lost net credits relative to the frozen positioning policy. This study asks whether learning the return of individual proposed switches can preserve the incumbent’s weekly earnings and service, while beating the Friday service comparator and the rolling planner. The previous study motivates the design. Its evaluation cases are excluded from training and model selection.

## Decision and comparisons

Use frozen positioning fit 101 through Thursday and on every board outside the intervention. Intervene only on Friday morning (epoch eight) after the public incident status is `reopened`. The challenger is the primary frozen dispatcher from the Friday morning study (`fridayreturn-v1.0.0`, seed 73). An opportunity exists only when its legal action differs from fit 101’s. A binary gate can take that action or keep the incumbent dispatch. Both paths use the same frozen fit 101 controller from their resulting truck positions on Friday afternoon.

In training, fork both joint actions on the same exogenous week and compare their total Friday credits and signed deliveries. Use only public information available on Friday morning at deployment. Future boards, realized returns, market identity and seed cannot enter policy features. Train three independent gates (73 is designated primary, 101 and 211 are replications). Register the trainer, features, candidate grid, selection rule and complete ordered training markets before fitting; lock all three checkpoints before reading any new evaluation outcomes. Report every trained fit, including an incumbent fallback if selected.

## Fresh benchmark

Keep two trucks, three depots, ten dispatches and the same costs and service rules as the predecessor. Each digit is a latent demand-hub index for one of the ten half-days. Patterns stay hidden from acting policies. For each split and market in the listed order the first seed is the base plus 10,000 times its zero-based market index. Subsequent weeks use consecutive seeds. Check all new schedules for duplication under relabeling depots against training and prior public fleet schedules. The clean set deliberately reuses fresh schedule shapes on different weeks; the archive uses the original double return.

| Bank | Ordered schedules | Weeks | Seed base |
| --- | --- | ---: | ---: |
| Development | 0011020210, 0121011020 | 2 × 128 | 1,750,000,000 |
| Fresh closures | 0012212101, 0001201212, 0112011202, 0012211021, 0120012010, 0112101022, 0012022101, 0100112201 | 8 × 4,096 | 1,760,000,000 |
| Clean | Same eight fresh schedules with depots open | 8 × 512 | 1,770,000,000 |
| Double-return archive | 0011002200 with depots open | 4,096 | 1,780,000,000 |

Use closure starts [2,4,6] and duration draws [1,2,3,4,5] for development. Use starts [3,5,7] and durations [1,2,3,4,4,4,5,5,5] for fresh closures. Each Friday contract counts even when a depot is closed. An external agent can choose from the same legal menu on all ten boards.

## Four primary endpoints

On the entire fresh closure bank, calculate candidate minus baseline effects on identical weeks. Resample whole paired weeks within each of the eight schedules, retaining each schedule’s sample size. Use the established 2,000-draw bootstrap, seed 9713, for two-sided 95% percentile intervals. Frozen positioning fits 101 and 211 are the baselines from the preposition study. New gate fits with the same numeric seeds are distinct agents.

| Outcome | Reference | Criterion on the lower interval limit |
| --- | --- | --- |
| Friday signed deliveries per week | Frozen positioning fit 211 | Strictly above zero |
| Weekly net credits, including travel costs and missed-contract penalties | Rolling closure planner | Strictly above zero |
| Weekly net credits | Frozen positioning fit 101 | At least zero |
| Weekly signed deliveries | Frozen positioning fit 101 | At least zero |

Use zero shortfall for both retention tests. Require all four for a joint win. Count individual Friday contracts saved and lost as well as their net difference. Publish results whether the tests pass or fail. The intervals describe new simulated weeks from these eight schedules.

## What did switch selection add?

Replay fit 101 (never switch), taking every differing proposal after reopening, and the unrestricted frozen Friday morning dispatcher. Report weekly net credits, service, and Friday deliveries. Summarize the differing proposals taken and skipped. Use both simulated continuations to count profitable, tied and losing offers and their service consequences. Illustrate both sides of the decision with the first available taken/skipped gain/loss in fixed manifest order.

Compare the primary’s actual selections with choosing the same number of eligible proposals uniformly at random **within each schedule**. For each schedule multiply the return from taking all differing offers by the fraction the primary took, then sum. This is an exact descriptive expectation for a policy blind to individual switch quality. Also show how much of the advantage over the planner and fit 211 the incumbent already had. Clean and double-return weeks check that the gate leaves the incumbent’s dispatches intact in the absence of a reopening.

## Training population and exact gate

Each fit uses 8,192 learning weeks and 4,096 separate selection weeks per market across 35 training families. Start with the eleven long-repair training markets in their existing order. Append the following 24 synthetic training-only schedules in order, alternating an unchanged and a turning final hub. Check their canonical patterns under depot relabeling before training.

```
0102200100 0010111112 0012222200 0122202101 0001121100 0000000112
0012220122 0110021112 0011111122 0110222202 0012200022 0001120002
0122100022 0000010210 0111121111 0112010001 0000122222 0011100012
0001022211 0112111121 0000001122 0111210221 0122222211 0111111002
```

For fit index 0, 1 or 2, learning starts at 1,600,000,000 + index × 5,000,000. Selection starts 1,000,000 later. Within a partition use `start + familyIndex * weeksPerFamily + weekIndex`. Each fit has 286,720 learning weeks and 143,360 selection weeks. Sample closure starts [3,5,7] and duration draws [1,2,3,4,4,5,5]. All weeks count in the selection denominators. Only reopened Friday disagreements supply nonzero action contrasts.

For each proposed and incumbent morning action, enumerate the public Friday afternoon load scenarios conditional on each demand hub. Use the frozen terminal dispatcher and each action’s own end positions. Relative to the rolling planner’s hub probabilities, estimate a linear adjustment to the first and second probabilities ranked by the public PM bulletin. The third absorbs their negative sum. Predict both actions’ realized difference in Friday credits divided by 34 and signed deliveries from the same probability adjustment. Fit ridge least squares with penalty 0.005 per response row on every coefficient. Each differing offer contributes one row per return measure. Project the adjusted three probabilities onto the simplex for acting.

Use 12 public inputs for each of the two adjustments: an intercept, strong PM bulletin indicator, indicators for ranks zero and one of the current observed hub, current bulletin leader, previous observed hub and previous bulletin leader, and the public planner’s mass on ranks zero and one. The Friday afternoon outcome supplies training returns only. Fit the two return measures jointly without using the realized Friday afternoon hub as a target.

Compare 48 gates in fixed grid order: fitted-probability shares [0.5,1], strict minimum predicted credit gains [0,1,3,6], minimum predicted signed-delivery gains [0,0.025,0.10] inclusive, and [false,true] for protecting immediate service (when true, forbid an offer serving fewer AM contracts than the incumbent). All grid combinations must improve predicted net credits strictly over their chosen hurdle.

Require at least one switch, positive total Friday service gain, and paired one-sided lower bounds (mean − 1.645 standard errors) at least zero for both weekly credit and service differences on the separate selection weeks. Also require nonnegative total credits and service for each of the synthetic unchanged-ending and turning-ending training strata. Among qualifying settings choose the largest net-credit lower bound, then service lower bound, then grid order. Use frozen fit 101 exactly if none qualifies. Publish all selection rows and all three checkpoints. Do not select using any public benchmark bank.

## Prospective amendment before training

A schedule-string inspection found that seven of the eight nominated fresh schedules changed their latent demand hub at the last dispatch. To test generalization on both endings, retain the existing unchanged ending (`open-exchange`) and change the last digit of `open-relay`, `open-pivot` and `open-weave` to their penultimate hub. The other five schedules and every seed, closure draw, fit setting, endpoint and release test stay as registered. The final ordered fresh schedules are `0012212100`, `0001201212`, `0112011200`, `0012211021`, `0120012011`, `0112101022`, `0012022101`, `0100112201`. Four have a persistent final latent hub and four turn; draws of actual freight can vary within each. Publish a descriptive result for both groups. This amendment used only the schedule strings, before fitting or scoring any evaluation weeks.

Also replay each gate with its learned probability correction set to zero, keeping its selected thresholds, AM protection, proposal source, incumbent and fallback fixed. This comparison measures what the fitted values add to screening the same moves with the rolling planner’s probabilities. The four primary tests are unchanged.
