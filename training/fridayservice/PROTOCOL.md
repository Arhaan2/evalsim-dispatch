# Can a dispatcher earn more than taking every switch and keep Friday service?

The previous reopening gate earned 486 more net credits than taking every offer on its fresh bank. Its paired earnings interval spanned zero and it delivered 89 fewer Friday contracts. This study makes taking every switch the incumbent. Register the tests and evaluation schedules before fitting and lock every checkpoint before opening the new evaluation weeks. Publish the outcome under either result.

## What the dispatcher knows

Two trucks dispatch twice a day from Monday through Friday. Both policies follow the frozen positioning fit 101 trajectory until a reopened depot is visible on Friday morning. When the frozen Friday morning dispatcher (`fridayreturn-v1.0.0`, primary fit 73) proposes a different legal move, the incumbent accepts. A new policy may veto that proposal and dispatch as positioning fit 101 would. Both paths use the same frozen terminal dispatcher on Friday afternoon from the truck positions their actions produce. They see the same freight, public forecast and closure notices. Training may branch and replay both alternatives. At deployment no seed, schedule name, future board or realized return is available.

## Two registered tests on the full fresh bank

1. Earn more weekly net credits than taking every switch. The lower limit of the paired 95% interval must be strictly positive.
2. Deliver at least as many signed Friday contracts. The lower limit of the paired 95% interval for the difference in deliveries per week must be at least zero. The allowed service shortfall is zero.

Both criteria must pass for a joint win. Zero gain in net earnings fails the first test. Identical Friday service passes the second. Keep every week in the analysis, including weeks that never reopen by Friday morning and weeks with no differing offer. Track exact Friday AM and PM contracts saved and missed alongside the signed total, so exchanging one delivery for another is visible. Weekly credits include loaded travel, empty travel and the standard 34-credit missed-contract penalty.

For inference, use the established fleet bootstrap (seed 9713, 2,000 draws). Resample complete paired weeks within schedule, preserving the size of each schedule and retaining both Friday contracts inside their week. Report the two-sided 95% percentile interval. The eight schedules are fixed. Primary training seed 73 is designated in advance. Publish secondary fits 101 and 211 regardless of results. All fit IDs here refer to the newly trained veto unless the historical policy is explicitly named.

## Fixed banks

Each string is a ten-half-day latent demand schedule. Allow all six permutations of depot names when checking for duplicates against the fleet’s previous markets and training families. New development and test shapes must be distinct from training and each other. For market index i, sample consecutive week seeds from base + 10,000 × i.

| Bank | Ordered schedules | Weeks | Seed base |
| --- | --- | ---: | ---: |
| Development | 0012012100, 0110202120 | 2 × 128 | 1,850,000,000 |
| Fresh closures | 0012111200, 0001202210, 0112021100, 0012210121, 0120021011, 0112101202, 0012021122, 0100122021 | 8 × 4,096 | 1,860,000,000 |
| Clean | Same eight fresh schedules, other seeds and no closure | 8 × 512 | 1,870,000,000 |
| Double-return archive | 0011002200, no closure | 4,096 | 1,880,000,000 |

In the fresh bank four schedules have a persistent final latent hub and four turn. Use the standard development closure starts [2,4,6] and durations [1,2,3,4,5]. Fresh closures use starts [3,5,7] and durations [1,2,3,4,4,4,5,5,5]. Analyze both ending groups descriptively. Verify that the new policy reproduces the incumbent on the no-incident banks.

## What did learning change?

Compare every trained fit with its matched control using the same proposed actions, decision bounds and structural restrictions but omitting the fitted value correction. Compare with taking all offers, always using positioning fit 101, the previous primary reopening gate, the rolling planner and positioning fit 211. Record how often the gate vetoes a real offer and the exact resulting weekly earnings and Friday service. Compare vetoed and accepted offers using their realized paired alternatives. Enforce legal dispatches and balanced ledgers on every replay.

## Public Friday service challenge

Publish absolute Friday contract counts and weekly earnings for competitors on the identical fresh bank. The denominator is 65,536 scheduled Friday contracts (two per week). Visitors set a minimum delivery target, see which policies meet it, and compare net earnings among qualifying policies. Use exact counts to determine eligibility and preserve ties. If no policy reaches a target, report that directly. Only a verified custom report from this same bank can enter this comparison. The user’s target changes the public scoreboard; it cannot change the registered acceptance tests or choose the released checkpoint.

## Training and selection

Train seeds 73, 101 and 211 in that order. For zero-based fit index i use training base 1,800,000,000 + 5,000,000 × i, with selection starting 1,000,000 later. Use the same 35 training markets in the same order as the reopening study: eleven established families and 24 synthetic training-only schedules, twelve each with a persistent and a turning final hub. Use 8,192 training and 4,096 separate selection weeks per market. Within each partition start a market at its zero-based index times the number of weeks per market plus the partition base. Use starts [3,5,7] and duration draws [1,2,3,4,4,5,5]. Each fit has 286,720 training weeks and 143,360 selection weeks. None of the previous or new evaluation cases participates in learning or selection.

For a public Friday-morning disagreement, train on the paired realized weekly credit difference of veto minus accept. Compute an initial expected credit difference from the preceding fixed primary reopening model. Learn the remaining error using 32 depth-two boosted regression trees with learning rate 0.1, 16 bins, minimum 48 observations per leaf and L2 penalty 12. Inputs are public at decision time, including current economics, projected terminal outcomes conditional on each hub, observable coverage differences and bulletin ranks. The trainer code freezes the exact feature definitions, binning and deterministic tie handling before any fits.

For the two proposed dispatches use the same set of 18 possible Friday-afternoon public boards (three demand hubs, three layouts, two fare bands). Simulate the frozen terminal dispatcher on each board from both resulting truck positions. Include the signed service from the observed morning menu. Compare four screens for permitting a veto:

1. Exactly equal Friday deliveries on every possible final board.
2. No reduction in Friday deliveries on any final board.
3. Nonnegative expected Friday deliveries within each of the three hubs, integrated over public layout and fare probabilities.
4. The third screen plus no immediate loss of a Friday morning delivery.

Only the first two provide a per-week service guarantee inside this simulator. The other screens protect an expectation. A candidate veto must also have a predicted net advantage strictly greater than its credit threshold. Compare the four screens × thresholds [0,2,5,10] × residual shares [0.5,1], totaling 32 settings. The matched prior omits the new residual and keeps the selected screen and threshold. Another control vetoes every eligible move that passes the selected structural service screen, without a credit test.

Require an active rule whose weekly credit difference vs taking all offers has a one-sided 95% lower bound strictly above zero and whose signed Friday difference has a lower bound at least zero on selection weeks (paired mean − 1.645 standard errors). Also require nonnegative point differences for both measures on each of the two synthetic training-ending strata separately. Rank qualifying settings by weekly credit lower bound, then service lower bound, then fixed grid order. If none qualifies, take every offer. Keep the designated primary and publish the complete selection grid and point estimates even if another fit performs better on the fresh weeks.
