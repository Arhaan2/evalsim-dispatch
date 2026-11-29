# EvalSim DISPATCH

[Set a Friday service target](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#challenge) · [Benchmark your dispatcher](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#own-agent) · [Browse the study library](https://arhaan2.github.io/evalsim-dispatch/studies.html) · [Play the homepage challenge](https://arhaan2.github.io/evalsim-site/#take-or-wait)

## When should the guard override the previous forecast?

On **131,072 fresh simulated weeks**, the primary guard stayed with the previous forecast on all **272 eligible vetoes** and kept **all 21 catches**. That forecast beat taking every switch by **2,583 net credits and 31 Friday deliveries**. Both paired 95% intervals cleared zero. Aggregate fit 211 earned **1,171 more credits** and delivered **10 more Friday contracts** than the guard. Fit 211’s earnings advantage cleared zero. Its delivery advantage remained uncertain.

Replaying both choices showed that 85 of the 272 overrides would have improved both credits and Friday deliveries on that week. The guard took none.

The primary retained the original 13 catches and all three helpful restorations on the previous bank. On fresh weeks the seed-101 diagnostic made one override, earned 25 extra credits and delivered one additional Friday contract relative to the previous forecast while keeping all 21 catches. Both intervals reached zero. The seed-211 diagnostic made five overrides and lost four catches. [Paired results](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#results) · [Inspect the decisions](https://arhaan2.github.io/evalsim-dispatch/forecastdefault.html#controls) · [Benchmark your dispatcher](FORECASTDEFAULT.md)

## Can the guard restore a helpful Friday veto and keep its catches?

On **131,072 fresh simulated weeks**, the primary guard restored 0 of 15 helpful vetoes and retained 13 of 13 catches. It followed the incumbent on every decision. Its paired differences were **−165 net credits and −2 Friday deliveries** against aggregate fit 211 and **+835 net credits and +5 Friday deliveries** against taking every switch. All four paired 95% intervals included zero.

On the earlier weeks, the primary restored 0 of the original 17 helpful vetoes and retained 14 of 14 catches. The separately registered active challenger restored 1 of the original 17 helpful vetoes and retained 12 of 14 catches on the same replay. On fresh weeks the challenger restored one of 15 helpful vetoes and retained all 13 catches. With the same thresholds, the previous forecast restored three helpful vetoes, kept all 13 catches and earned 146 more credits than the fitted challenger. The paired intervals for their earnings and delivery differences included zero. [Fresh results](https://arhaan2.github.io/evalsim-dispatch/vetosave.html#results) · [Replay the original 17 and 14](https://arhaan2.github.io/evalsim-dispatch/vetosave.html#history) · [Benchmark your dispatcher](VETOSAVE.md)

## Can the guard protect a good veto and catch a costly one?

Across **131,072 fresh simulated weeks**, the primary guard earned **308 fewer net credits** and delivered **3 fewer Friday contracts** than frozen aggregate fit 211. Against taking every switch, the differences were **+230 credits and +10 Friday deliveries**. All four paired 95% intervals included zero. None of the three trained guards cleared a registered test. [Four registered results](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#results)

On the same 188 parent vetoes, the new guard caught 14 of 61 service-harming vetoes and reversed 17 of 72 service-helping vetoes. The preceding guard caught 6 and reversed 11, respectively. Set a target or enter your own JavaScript or Python dispatcher. [Compare the decisions](https://arhaan2.github.io/evalsim-dispatch/vetokeep.html#controls) · [Benchmark guide](VETOKEEP.md)

## Which Friday vetoes should fit 211 give back?

On **65,536 fresh simulated weeks**, the new primary guard earned **1,100 more net credits** than taking every switch and delivered **18 more Friday contracts**. All three independently trained guards cleared the registered earnings and service tests. The frozen parent, aggregate fit 211, earned **1,617 more credits** and delivered **27 more contracts** than taking every switch on those same weeks. [Paired results and intervals](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#results)

Of 78 parent vetoes, the primary guard reversed 19. It corrected 3 of 17 vetoes that cost Friday service, but also reversed 12 that had saved a delivery. Keeping the parent earned 517 more credits and delivered nine more Friday contracts than using the guard. Set a minimum delivery count, compare all nine published policies, or enter your own JavaScript or Python dispatcher. [Friday service challenge](https://arhaan2.github.io/evalsim-dispatch/vetoguard.html#challenge) · [Benchmark guide](VETOGUARD.md)

## Can a fleet beat taking every switch and keep Friday service?

When a depot reopens, an earlier Friday agent proposes a route. The benchmark accepts every offer. On **32,768 fresh simulated closure weeks**, it delivered **35,203 of 65,536 Friday contracts** and earned 6,982,736 net credits. The primary aggregate-service agent vetoed 106 of 1,030 offers. It saved 48 Friday contracts and missed 28 that always switching delivered, for **20 extra Friday contracts and 143 fewer credits**. The strict-screen agents took every offer. [Registered results on fresh weeks](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html#results)

One independently trained aggregate agent, fit 211, earned **591 more credits** and delivered **10 more Friday contracts**. Its earnings interval cleared zero and its Friday delivery interval narrowly crossed zero. None of the six fits cleared both registered criteria. At the observed baseline service count, fit 211 ranks first among the published policies. Raising the target to 35,223 changes the highest-earning qualifying policy to the primary aggregate agent. Upload a verified JavaScript or Python report to compare your dispatcher on those same weeks. [Baseline target](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html?minFriday=35203#challenge) · [Higher target](https://arhaan2.github.io/evalsim-dispatch/fridayservice.html?minFriday=35223#challenge) · [Benchmark guide](FRIDAYSERVICE.md)

## Which Friday switches pay after a depot reopens?

The fleet followed positioning fit 101 until another dispatcher proposed a different route on a reopened Friday morning. A gate trained on the returns of both routes accepted 513 of 1,043 offers on **32,768 fresh simulated weeks**. It delivered **147 more Friday contracts than fit 211** (281 saves and 134 misses) and earned **12,230 more net credits than the rolling planner**. Against fit 101 it earned **2,888 more credits** and delivered **147 more contracts**. All three independently trained gates passed the four registered tests. [Four comparisons and paired intervals](https://arhaan2.github.io/evalsim-dispatch/reopenswitch.html#results)

Selecting the same number of offers at random within each schedule would have averaged about 1,451 extra credits and 120 extra contracts over fit 101. Taking every offer earned 2,402 extra credits and delivered 236 extra contracts. The primary’s 486-credit advantage over taking every offer had a paired interval spanning zero and it delivered 89 fewer contracts. Replay both routes or submit a JavaScript or Python dispatcher on the identical weeks. [Friday decisions](https://arhaan2.github.io/evalsim-dispatch/reopenswitch.html#replays) · [Learning and controls](https://arhaan2.github.io/evalsim-dispatch/reopenswitch.html#controls) · [Benchmark guide](REOPENSWITCH.md)

## Can Friday morning dispatch improve deliveries and preserve weekly earnings?

The fleet followed frozen positioning fit 101 through Thursday, then used learned afternoon demand and repair probabilities to decide where to send its trucks on Friday morning. On **32,768 fresh simulated closure weeks**, the primary served 535 Friday loads that positioning fit 211 missed and missed 429 that fit 211 served, a net **106 extra Friday deliveries**. It earned **9,239 more credits** than the rolling planner, or +0.282 per week (paired 95% interval +0.044 to +0.516). All three independent fits cleared both comparisons. [Fresh results and replays](https://arhaan2.github.io/evalsim-dispatch/fridayreturn.html#friday)

The primary made a different dispatch on 1,621 Friday mornings. Compared with frozen fit 101, it delivered **100 more contracts** and earned **7,654 fewer credits**. Morning changes cost 8,828 credits and afternoon dispatch recovered 1,174. It passed three of four preregistered tests. The same decision rule using the planner’s probabilities matched fit 101’s earnings and Friday deliveries. Frozen fit 101 earned 16,893 more credits than the planner on these weeks. [Matched control and forecasts](https://arhaan2.github.io/evalsim-dispatch/fridayreturn.html#methods) · [Benchmark guide](FRIDAYRETURN.md)

## Can the fleet protect Friday deliveries and keep fit 101’s weekly gains?

On **32,768 fresh simulated weeks**, the primary agent changed 197 closure-warning decisions. Comparing the same Friday contracts, it recovered five of the 22 that positioning fit 101 missed relative to original fit 73, and gave up three of fit 101’s 23 saves. Against positioning fit 211 it served 14 Friday contracts that fit 211 missed and missed 12 that fit 211 served. The two-delivery lead was inconclusive. Its **+0.218 net credits/week** over the rolling planner had a paired 95% interval of **−0.001 to +0.430**. [Read the six registered results](https://arhaan2.github.io/evalsim-dispatch/fridayguard.html#results)

The agent delivered **89 more contracts and earned 1,111 fewer credits** than fit 101 over the fresh weeks. Both differences cleared zero. It retained a delivery and earnings advantage over original fit 73, passing three of six tests. One secondary fit beat the planner on earnings at +0.236 credits/week. Frozen fit 101 already beat that planner at +0.252 credits/week. All three new fits earned less than fit 101. In the historical replay, the primary recovered 13 of the original 39 Friday misses and retained 28 of 35 earlier saves. [Compare all fits](https://arhaan2.github.io/evalsim-dispatch/fridayguard.html#fits) · [Inspect the 39 historical misses](https://arhaan2.github.io/evalsim-dispatch/fridayguard.html#historical) · [Benchmark your own JavaScript or Python agent](FRIDAYGUARD.md)

## Can moving a truck before a closure save Friday’s delivery?

A depot gives half a day’s notice before it closes. Three agents learned to estimate where the trucks would be most valuable through Friday. Each got one chance per week to change frozen fit 73’s dispatch. In the challenge, choose between two plans using the same notice the agent received, then follow both routes through Friday. [Play the Thursday decision](https://arhaan2.github.io/evalsim-dispatch/preposition.html?case=1260000146-6-8#play)

Across **32,768 fresh weeks** from eight unseen schedules, fit 101 delivered **76 more signed contracts** and earned **2,897 more net credits** than frozen fit 73. Fit 211 delivered **47 more** and earned **1,730 more credits**. All four of those paired 95% intervals cleared zero. The designated primary fit kept the parent's dispatch throughout. All three delivered more contracts than the rolling planner. Their earnings differences against the planner remained inconclusive. [Registered outcomes and independent fits](https://arhaan2.github.io/evalsim-dispatch/preposition.html#results)

Friday alone told a different story. Relative to the parent, fit 101 saved 35 Friday contracts and lost 39, while fit 211 saved 12 and lost seven. The study publishes both kinds of replay and the complete case bank for JavaScript and Python dispatchers. [Explore the deliveries](https://arhaan2.github.io/evalsim-dispatch/preposition.html#deliveries) · [Benchmark guide](PREPOSITION.md)

## Can fit 73 avoid the losses on its extra moves?

Three models trained to veto an extra long-repair move when waiting with the short expert looked better. Every candidate that avoided losses on selection weeks also gave up profitable moves. All three fits kept the parent policy under the registered rule. They retained its 15 profitable additions and repeated all six losing additions on the historical replay. [Inspect the learned decision](https://arhaan2.github.io/evalsim-dispatch/addguard.html#play)

On **65,536 fresh simulated weeks**, the parent and release made identical decisions. They caught **176 of 265 profitable moves** (66.4%), versus 165 (62.3%) for move-recall. The difference of +4.15 percentage points has a paired 95% interval of −1.81 to +10.42. The 85 additions included 38 wins, nine ties and 38 losses. The release earned **+0.438 credits per week over the rolling planner** (+0.293 to +0.587). Earnings comparisons with always short and the constant penalty were inconclusive. The release improved on-time service against all three and retained the original double-return win of **+2.355 credits per week** over the planner (+1.598 to +3.135). Six of nine registered tests passed. [Official results](https://arhaan2.github.io/evalsim-dispatch/addguard.html#results)

A separate training candidate actually vetoed three fresh additions. One veto saved 43 credits on a loss, one gave up a 17-credit winner and one tied. It caught 175 of 265 profitable moves and made 26 extra credits over its parent across the full test bank. Run it with `--policy candidate-101`. [Explore the tradeoff](https://arhaan2.github.io/evalsim-dispatch/addguard.html#tradeoff) · [Benchmark your JavaScript or Python agent](ADDGUARD.md)

## Can the fleet avoid costly switches and keep profitable ones?

On **32,768 fresh simulated weeks**, the designated release took the same actions as the previous move-recall dispatcher. None of its alternative rules reduced losing choices on selection weeks while retaining as many profitable ones. On the fresh bank, both policies took **61 losing switches** and caught **83 of 128 profitable moves** (64.8% recall). The fitted model could rank risky moves among 247 decisions it was allowed to change (loss AUROC 0.618, 95% interval 0.544 to 0.686). Training selected a rule that made zero changes. [Registered tests and switch outcomes](https://arhaan2.github.io/evalsim-dispatch/switchcost.html#detection)

One of the five fits, **seed 73**, qualified during training to veto and add moves. On the same boards it avoided 11 losses and introduced six, leaving 56. It gave up nine profitable moves and added 15, catching 89 of 128 (69.5%). The paired intervals for loss reduction (+1.81 percentage points, −0.73 to +4.73) and recall change (+4.69 points, −2.54 to +11.97) include zero. On its own routes it earned 324 extra credits and served six fewer contracts than the predecessor over all 32,768 weeks. Anyone can run this fit using `--policy fit-73`. [Benchmark the five trained agents](SWITCHCOST.md)

The designated release earned +0.015 credits/week over always short, +0.021 over the constant penalty and −0.031 against the rolling planner. All three earnings intervals include zero. It improved on-time service against all three and kept the inherited double-return win of **+2.113 credits/week** over the planner (95% interval +1.385 to +2.892). It passed five of nine criteria. [Weekly results and replays](https://arhaan2.github.io/evalsim-dispatch/switchcost.html#results)

## Can the fleet recover the profitable moves it skips?

On **32,768 fresh simulated weeks** across eight freight schedules, there were 151 profitable alternatives on the short dispatcher's route. The new agent caught **98**, up from **19** for the previous detector on those exact boards. Recall rose from 12.6% to 64.9%, a gain of 52.3 percentage points (paired 95% interval +44.3 to +60.4). The 160 extra switches produced 79 wins, 30 ties and 51 losses. Precision fell from 63.3% to 51.6%. The 67 historical misses stayed outside this experiment. [Explore the paired decisions](https://arhaan2.github.io/evalsim-dispatch/moverecall.html#detection)

On its own route the release earned 916 more credits in total than always short, or +0.028 per week (−0.002 to +0.058). The differences were +0.035 per week against the constant penalty (−0.017 to +0.084) and −0.162 against the rolling planner (−0.358 to +0.050). All three earnings intervals include zero. On-time service improved against short and the constant penalty. The planner service comparison remained inconclusive. On 4,096 fresh double-return weeks the inherited dispatcher kept its +2.687 credits/week win over the planner (+1.869 to +3.450). Four of eight preregistered tests passed. [Weekly results](https://arhaan2.github.io/evalsim-dispatch/moverecall.html#results) · [Benchmark your agent](MOVERECALL.md)

## Can the fleet spot a profitable long-repair move?

On **16,384 fresh simulated weeks**, there were 152 boards on the short dispatcher's route where the short- and long-trained policies disagreed. Trying both first moves against identical future freight showed that 72 long moves would have earned more by Friday. **The trained detector's switching rule caught 5 of those 72 and missed 67.** It chose long 10 times. Five earned more, four tied and one earned less. The detector ranked profitable moves ahead of ties or losses with an AUROC of 0.617 (95% interval 0.528 to 0.702, chance 0.5). The earlier study's 62 profitable moves stayed out of training and testing.

The release earned **63 more credits in total than always short**, or +0.00385 per week (paired 95% interval −0.00427 to +0.01257). Its earnings differences against the constant penalty (+0.0449, −0.0043 to +0.0947) and rolling planner (+0.1391, −0.1365 to +0.3998) also remained inconclusive. Service improved against the constant penalty by 0.0177 percentage points and against the planner by 0.0818 points. The short policy served the same total number of contracts as the release, with an interval of −0.00183 to +0.00183 points, leaving the zero-shortfall service criterion unresolved.

On 4,096 fresh draws of the original double-return schedule, the unchanged closure-free dispatch retained its +2.082 credits per week over the planner (+1.233 to +2.857). Three of seven registered criteria passed. [Inspect the detector](https://arhaan2.github.io/evalsim-dispatch/longmove.html#detection) · [Replay decisions](https://arhaan2.github.io/evalsim-dispatch/longmove.html#play) · [Benchmark your agent](LONGMOVE.md)

## When is it worth switching away from the short-repair dispatcher?

On **16,384 fresh simulated weeks**, the designated release earned **0.407 more net credits per week than the rolling planner** (paired 95% interval +0.152 to +0.680). Its +0.0008-credit difference from the constant penalty remained unresolved (−0.0536 to +0.0551). On-time service improved against both the planner (+0.142 percentage points, +0.100 to +0.187) and the constant penalty (+0.014 points, +0.006 to +0.023).

The release reproduced the frozen short-repair dispatcher on every move. It was trained on 3,693 paired disagreements, then compared twelve switching rules on 22,528 separate selection weeks. None cleared the prespecified earnings threshold while maintaining service. The resulting baseline wins belong to the short policy. On the fresh weeks the two expert policies disagreed 153 times. Replaying each choice through Friday showed 62 opportunities where the long move would have earned more, 58 where short earned more and 33 ties. Two secondary training fits authorized switches. Neither established an earnings advantage over always taking short.

On **4,096 fresh double-return weeks** without a closure, the release retained the historical constant policy’s +2.189 credits/week over the planner (+1.513 to +2.934). Four of five registered tests passed. [Play or replay a decision](https://arhaan2.github.io/evalsim-dispatch/shortdefault.html#play) · [Study results](https://arhaan2.github.io/evalsim-dispatch/shortdefault.html#results) · [Benchmark your agent](SHORTDEFAULT.md)

## When should the fleet stick with the constant penalty?

On **8,192 fresh closure weeks**, the trained dispatcher followed the constant penalty on 820 of 923 disagreements with the previous closure agent. It earned **0.687 more credits per week than the previous agent** (paired 95% interval +0.368 to +0.982). On the 5,474 weeks when repairs lasted four or five half-days, that advantage reached +1.146 (+0.770 to +1.539).

The release earned +0.017 credits per week versus the rolling planner (−0.383 to +0.417) and +0.031 versus the constant penalty (−0.070 to +0.138). Both earnings comparisons remain open. On-time service improved by +0.022 percentage points over the constant penalty (+0.006 to +0.039). The difference against the planner was +0.050 points (−0.012 to +0.112), leaving the zero-shortfall service test unresolved. The matched agent fitted on short repairs earned **0.092 more credits per week** (+0.009 to +0.180) than the long-repair fit. Both used identical mixed-duration calibration and selection weeks.

On **4,096 fresh double-return weeks** without closures the release followed the historical constant policy on every dispatch, retaining its +2.472 credits per week over the planner (+1.699 to +3.298). Play a disagreement, read the five registered outcomes, or run a JavaScript or Python dispatcher on the published cases. [Interactive results](https://arhaan2.github.io/evalsim-dispatch/longrepair.html#results) · [Benchmark guide](LONGREPAIR.md) · [Fitting and replay audit](training/longrepair/)

## Can two trucks recover from a depot closure?

A depot closes and the next repair update can be wrong. On **8,192 fresh simulated weeks**, the released RL agent earned 0.344 fewer credits per week than the closure-aware constant penalty (paired 95% interval −0.628 to −0.055). The earnings difference against the rolling planner was −0.272 credits (−0.745 to +0.201). RL improved the on-time rate against the planner by 0.084 percentage points (+0.011 to +0.156). The on-time difference against the constant penalty was +0.039 points (−0.004 to +0.084), leaving the zero-shortfall service test unresolved.

On **4,096 fresh, closure-free double-return weeks**, the release preserved the constant policy’s +1.396-credit advantage over the planner (+0.610 to +2.192). All ten actions on each of these weeks matched the historical constant policy. Visitors can play four decisions, benchmark any legal dispatcher and export a scorecard with paired intervals and representative weekly replays. [Study results](https://arhaan2.github.io/evalsim-dispatch/closure.html#results) · [Benchmark guide](CLOSURE.md)

## Can the fleet agent recognize a losing override?

The fleet agent earned **0.576 more net credits per week than the rolling planner** on 8,192 weeks from four unseen schedules (paired 95% interval +0.086 to +1.056). It also delivered a higher on-time rate than both the planner (+0.184 percentage points, +0.100 to +0.271) and the published constant penalty (+0.046 points, +0.010 to +0.083). The constant penalty earned 0.122 more credits per week on average. The agent-minus-penalty interval was −0.348 to +0.100, leaving that earnings comparison open. On 4,096 new double-return weeks, the agent kept its earnings win over the planner at **+2.111 credits per week** (+1.339 to +2.896).

The agent saw 1,647 proposed overrides and predicted a 40–60% chance of loss for 1,637 of them. Its ranking score (AUROC) was 0.539, where 0.5 is chance. Replacing its learned probability with a constant changed 38 decisions and yielded a paired earnings difference of +0.036 credits per week in favor of the learned probability (−0.046 to +0.116). [Results and paired decisions](https://arhaan2.github.io/evalsim-dispatch/loss.html#results) · [Reproduce the study](training/loss/)

## Should the dispatcher trust this overnight override?

The preceding fleet agent proposes an empty-truck move. The trained dispatcher estimates how far its payoff might fall below forecast, then decides whether to keep the rolling planner's choice. Across **8,192 weeks from four unseen schedules**, it earned **334.13 net credits per week** and served **73.779%** of contracts on time, versus **333.69** and **73.744%** for the planner. The paired differences were +0.443 credits (95% interval −0.015 to +0.912) and +0.035 percentage points (−0.046 to +0.121). Both the fresh earnings advantage and the zero-shortfall service match remain unproven.

On **4,096 fresh double-return weeks**, the new policy kept a **+1.525-credit** advantage over the planner (+0.788 to +2.274) and served **0.227 percentage points more contracts** (+0.090 to +0.347). The unfiltered override agent earned 1.779 more credits than the planner on those weeks. On the four unseen schedules the new policy kept the planner's move on 380 of 1,626 recommendations. The downside penalty accounted for 266 of those decisions. Its earnings differences against removing the penalty (+0.041 credits) and using a constant penalty (+0.006) both included zero in their paired intervals. [Results and four paired decisions](https://arhaan2.github.io/evalsim-dispatch/uncertainty.html#results) · [Training report](training/uncertainty/)

## When should the fleet agent override the planner?

A signed load stays with the truck the rolling planner assigned. On four nights, RL estimates whether a different empty-truck placement will earn back its cost by Friday. On **2,048 new weeks from the original double-return schedule**, the release earned **2.32 more net credits per week** than the planner (paired 95% interval +1.13 to +3.52) and served **0.420 percentage points more contracts on time** (+0.205 to +0.630). The original unrestricted fleet RL earned 5.07 more credits than the planner on those same weeks.

Across **4,096 weeks on four unseen schedules**, the override policy earned 330.20 net credits per week and served 72.70% of contracts on time. The planner earned 329.77 and served 72.65%. The differences of +0.43 credits (−0.28 to +1.16) and +0.056 percentage points (−0.078 to +0.190) cleared neither preregistered fresh-week criterion. The release did earn 1.17 more credits per week than the preceding overnight policy (+0.43 to +1.90). It accepted 851 of 8,647 eligible challenges, earning 33.32 more credits per week than forcing every alternative. [Results and paired decisions](https://arhaan2.github.io/evalsim-dispatch/override.html#results) · [Training and reproduction](training/override/)

## When is an overnight empty move worth it?

On Monday through Thursday afternoons, a trained policy can move an idle truck or let it wait. The rolling planner assigns the freight. On **2,048 unseen weeks**, the agent averaged **338.09 net credits and 74.73% on-time service**, versus **338.36 and 74.63%** for the planner. The earnings difference was −0.27 credits per week (paired 95% interval −1.16 to +0.56). The service difference was +0.093 percentage points (−0.059 to +0.249). Both differences were inconclusive under the preregistered criteria.

Allowing overnight empty moves earned **16.51 more net credits** and served **4.61 percentage points more contracts** than the same agent forced to wait. On 1,024 new weeks using the original double-return schedule, the new policy’s +0.37-credit difference from the planner was inconclusive. The former fleet agent retained a +4.81-credit advantage on those same weeks. [Results and paired forks](https://arhaan2.github.io/evalsim-dispatch/overnight.html#results) · [Five fits and reproduction](training/overnight/)

## Where should two trucks finish today?

Two trucks move between three depots across five days. Each half-day offers one contract and two spot loads. A booking changes the starting point of the next round. The agent learned position values from 26,880 simulated training weeks across five independent fits. The release checkpoint was specified before training.

On 2,048 unseen weeks the RL agent averaged **339.73 net credits and 74.20% on-time service**. The rolling planner earned **342.40 and 74.84%**, and the greedy dispatcher earned **269.05 and 57.02%**. The RL-minus-planner difference was **−2.67 credits per week** (paired 95% interval −4.60 to −0.79). RL led by 4.89 credits on the double-return schedule. The overall earnings and service test favored the planner. [Results and paired replays](https://arhaan2.github.io/evalsim-dispatch/fleetweek.html#results) · [Five training fits and frozen protocol](training/fleetweek/)


## When does a survey make the dispatcher wait too long?

The final survey study trains a stopping rule for a specific disagreement. With a single truck slot, a public-history policy would book the signed offer, but the purchased survey makes its dispatcher want to wait. The new rule estimates the return from passing and can take the offer immediately.

On fresh cold-ending reversals, the release agent beat the fee-aware planner by **0.280 net credits per shift** (paired 95% interval +0.150 to +0.416). Across 50 paid surveys it booked exactly the same freight as always skipping and spent 3.75 credits in fees. It saved 40 credits relative to following the survey's original booking advice, all on one tape tested at two prices. A rule that stopped at every disagreement made the same saves.

On fresh hot drops the planner difference was **+0.0008 credits** (−0.0726 to +0.0750). Eight early bookings cost 80 credits relative to following the original advice. The hot-drop lead remained on the earlier market schedules with new seeds, and all eleven original interrupted-drop retention checks passed. [See the paired outcomes](https://arhaan2.github.io/evalsim-dispatch/waitcost.html#benchmark) · [Replay the stopping decisions](https://arhaan2.github.io/evalsim-dispatch/waitcost.html#slot-example) · [Training and independent audit](training/waitcost/)

## Does the survey change which load the dispatcher books?

The latest agent learns when to book or wait on each of the final offers with one truck slot left. On fresh cold reversals, its paid surveys changed the booked load 21 times. Six changes earned more freight credits and 15 earned fewer. On hot-ending drops, 64 of its 101 changes increased freight earnings.

Across six positive fees, the agent gained **0.204 net credits per hot drop** against the fee-aware planner (paired 95% interval +0.112 to +0.301). It trailed the planner by **0.052 per cold reversal** (−0.098 to −0.002). Neither target established a gain over the identical agent forced to skip. On the original interrupted drop it preserved the historical gains, earning 10.80 more credits than the legacy planner and 1.40 more than Booking. [Study results](https://arhaan2.github.io/evalsim-dispatch/loadchoice.html#benchmark) · [Replay changed loads](https://arhaan2.github.io/evalsim-dispatch/loadchoice.html#slot-example) · [Methods and independent audit](training/loadchoice/)

## When is a survey worth buying with one truck slot left?

On 16,384 fresh synthetic freight tapes, the specialist beat the fee-aware planner by **0.332 credits per hot-ending drop** and **0.129 per cold-ending reversal** across six positive survey prices. Buying information gained 0.018 credits per hot drop versus the same agent always skipping, with a paired 95% interval of −0.003 to +0.037. Its only two cold-reversal purchases cost 0.15 credits in total and added zero gross freight. It retained the original interrupted-drop gains. [Play the one-slot decision](https://arhaan2.github.io/evalsim-dispatch/lastslot.html) · [Benchmark a local agent](LASTSLOT.md) · [Results and methods](training/lastslot/)

## How much should a dispatcher pay for information?

Set the survey price before a shift. The agent can book freight earlier or keep a slot for a decision informed by a fresh reading. The planner gets the same price and opportunity. [Play the variable-price desk](https://arhaan2.github.io/evalsim-dispatch/tariff.html)

Across 4,096 new freight tapes at seven prices, the trained agent bought 264 times at positive prices. It earned +0.02 net credits per run against the Bayesian planner on fresh hot-ending drops (paired 95% interval −0.07 to +0.09) and +0.03 on fresh cold reversals (−0.10 to +0.17). Both comparisons were inconclusive. It retained the historical interrupted-drop gains, earning 11.22 more than the legacy planner and 1.17 more than Booking there. [Full results and purchase rates](training/tariff/) · [Run your own agent](TARIFF.md)

## Is a fresh demand survey worth buying?

Before wave six, both dispatchers can purchase a fresh six-sample reading. Play the choice with one truck slot open, then compare the fee with what the next load actually earned. [Play the desk](https://arhaan2.github.io/evalsim-dispatch/paid.html)

At one credit, both the trained agent and the survey-aware planner skipped all 8,192 fresh surveys. When the agent was forced to buy, it changed 185 booking sequences and lost 1.04 net credits per shift. Against the survey-aware planner it earned +0.02 on fresh hot-ending drops (paired 95% interval −0.02 to +0.06) and −0.21 on fresh cold-ending reversals (−0.33 to −0.09). It recovered the historical interrupted-drop gains and finished 0.01 behind the survey-aware planner there (−0.08 to +0.05). [Study results](training/paid/) · [Run your own agent](PAID.md)

## When should a dispatcher book before the final survey?

With two truck slots and eight offers, a dispatcher who waits can earn more on a later load or end the shift with capacity to spare. The new agent learns the value of both choices on the first six offers. On the last two it uses the previously released Survey policy. [Replay the booking decisions](https://arhaan2.github.io/evalsim-dispatch/booking.html#early-decisions)

On 8,192 fresh synthetic shifts it averaged **0.72 more net credits per shift than the distribution-aware planner**. It led by 0.26 on cold-ending reversals and trailed by 1.39 on hot-ending interrupted drops. On the original interrupted drop it gained 1.50 over Survey and remained 2.04 behind Rally. The earlier cold-reversal schedules also had a positive estimate, with an interval spanning zero. [Read the results](training/booking/) · [Benchmark your own agent](BOOKING.md)

## Can the dispatcher recognize a misleading survey?

At wave seven a noisy survey arrives with information about wave five. The new agent estimates when that reading points toward the wrong closing market, then weighs the signed offer against the value of keeping a truck slot. Play matched shifts with the same posted odds and see how newer freight prices affect the decision. [Play the public lab](https://arhaan2.github.io/evalsim-dispatch/survey.html#matched-survey)

On 8,192 fresh shifts the new agent reduced the gap between confidence and ending accuracy from 30.8 percentage points to 3.3. It beat the planner by **0.84 credits per cold-ending reversal** and trailed it by **1.04 per hot-ending drop**. On the original interrupted drop the agent beat the planner by 8.88 credits and lost 2.95 against Rally, missing the one-credit retention target. A control using signed offers alone had comparable ending forecast error. [Read the results and controls](training/survey/)

Run your own Python or JavaScript policy on the same fresh, original and archived markets with the survey suite. [Benchmark guide](SURVEY.md)

## Is this rally a lasting demand turn?

Two dispatchers see the same early rally and have room to book only two loads. One shift ends hot and the other cools. The learned demand model updates its estimate after every signed offer and survey, then prices its remaining truck slots. The desk shows its probability of a hot finish, the value of booking now, and the distribution-aware planner’s decision. [Play both endings](https://arhaan2.github.io/evalsim-dispatch/rally.html)

On 8,192 fresh shifts the learned agent earned 0.64 more net credits per shift than the planner overall. It **trailed by 0.54 credits on cold-ending reversals and 1.87 on hot-ending drops**. On the original interrupted drop it beat the planner by 11.79 and retained the gains of all three earlier policies. At wave seven the model predicted the correct ending 52.1% of the time. A separately trained agent using the current offer and bulletin reached 61.7%. [Paired results and forecast accuracy](training/rally/)

```sh
node tools/reserve.mjs --suite rally --policy ./examples/reserve-agent.mjs --out rally.json
node tools/reserve.mjs --verify rally.json
```

Score your own agent on the fresh shifts, the original drop and the eight earlier Trust patterns. Upload the report to the public desk to replay its decisions locally. [Agent guide](RALLY.md)

## When should the dispatcher trust history?

The planner and the trained dispatchers sometimes disagree about booking a load. The new agent learns the value of booking versus passing at those decisions. Visitors can see the advice behind a booking and replay a matched shift. The study also trains a two-expert agent restricted to the planner and the Closes history policy.

The three-expert agent recovered the original interrupted-drop gains within the one-credit tolerance. It earned **2.54 more credits per shift than Closes** and **11.61 more than the distribution-aware planner** there. On fresh hot-ending drops, it gained 0.83 over Closes and trailed the planner by 0.66 (95% paired interval −1.16 to −0.15). The earlier reversal patterns kept a 0.69-credit lead over the planner on new seeds. On previously unseen reversal patterns the difference was −0.02 (−0.23 to +0.19). The two-expert agent met the hot-drop tolerance on fresh patterns and missed the original-drop recovery. [Read the paired results and inspect actual routing decisions](https://arhaan2.github.io/evalsim-dispatch/trust.html#benchmark)

```sh
node tools/reserve.mjs --suite trust --policy ./examples/reserve-agent.mjs --out trust.json
node tools/reserve.mjs --verify trust.json
```

Score your own agent on 8,192 fresh shifts, the original interrupted-drop test, or the eight earlier Closes markets on new seeds. [Agent guide](TRUST.md) · [Training results](training/trust/)

## Does history help when the market can finish hot or cold?

Two shifts open with the same freight offers. Demand then diverges, and your two truck slots can be worth very different amounts at closing. This benchmark crosses every new market opening with both endings. The released history agent and its no-history counterpart trained on identical freight tapes. Each competes against the distribution-aware planner on 2,048 fresh reversals and 2,048 fresh interrupted drops.

On fresh reversals the history agent earned **49.72 credits per shift**, the no-history agent **49.61** and the planner **49.11**. History added 0.70 credits on cold endings and cost 0.47 on hot endings. Across both endings its contribution was +0.11, with a paired 95% interval of −0.01 to +0.25. The history agent kept a 4.23-credit lead over the planner on fresh interrupted drops overall. Hot-ending drops favored the planner by 4.50. On the original interrupted-drop pattern it lost 2.46 credits against the earlier Turns agent, missing the retention target. [Results and paired intervals](training/closes/)

```sh
node tools/reserve.mjs --suite closes --policy ./examples/reserve-agent.mjs --out closes.json
node tools/reserve.mjs --verify closes.json
```

Try both endings in the browser, or score a JavaScript or Python agent on the full test and the three historical interrupted-drop patterns. [Agent guide](CLOSES.md) · [Study results](training/closes/)

## Can an agent recognize a turn in demand?

On 1,024 fresh shifts with early or late turns, the Turns policy earned **48.88 net credits per shift**, ahead of the previous Drift policy at **47.88** and the distribution-aware planner at **44.48**. On reversals alone it recovered 2.49 credits against Drift and trailed the planner by 0.69. It kept the original interrupted-drop advantage. On fresh rebounds its lead over the planner was 9.47 credits, but the measured range against Drift narrowly missed the study’s retention target.

Removing the agent’s history features and refitting it on the same freight offers increased average earnings by 0.54 credits. History helped on fresh rebounds. All four test markets cooled before closing, so the benchmark also rewards learning the shift clock. [Paired results and training method](training/turns/)

```sh
node tools/reserve.mjs --suite turns --policy ./examples/reserve-agent.mjs --out turns.json
node tools/reserve.mjs --verify turns.json
```

Use the same four test markets for your own JavaScript or Python agent, or replay the new policy on the original 768 Demand Shift cases. [Agent guide and pinned release](TURNS.md)

## When the demand forecast is wrong

The Demand Shift benchmark gives dispatchers a delayed market bulletin and the history of signed freight offers. Its original Q-learning policy trained on one-way steps and ramps. The test reserves three whole patterns that change direction during a shift.

On 768 synthetic test shifts, the learned policy earned **46.49 net credits per shift** and the original distribution-aware planner earned **46.22**. The paired difference was **+0.27** (95% interval −0.43 to +0.95). The pattern mattered: the learned policy lost 12.10 credits per reversal shift and gained 11.46 on interrupted drops. The original Reserve Q checkpoint, applied directly, earned 26.77. [Read the measured results](training/drift/)

```sh
node tools/reserve.mjs --suite drift --policy ./examples/reserve-agent.mjs --out drift.json
```

Replay a matched shift in the browser, verify a Python or JavaScript agent’s score locally, or inspect every case in the release. [Demand Shift agent guide](DRIFT.md)

## Should you save a truck for a better offer?

Eight freight offers arrive one at a time. Two loads can ship. Play a shift, then compare your bookings with a trained Q-learning policy and two dispatch planners on exactly the same offers.

On the 768-shift public test suite, the released policy earned **33.70 net credits per shift**. A planner that books against average future offers earned **30.21**. A planner that uses the full probability distribution earned **33.71**. RL’s largest gain over average-forecast planning was on surge shifts. All three policies tied on steady shifts. These are synthetic freight credits. [Results by demand pattern and training seed](training/reserve/)

```sh
node tools/reserve.mjs --policy ./examples/reserve-agent.mjs --out my-result.json
```

This scores your agent on the published shifts, re-runs all three reference policies and saves every decision. Open the result in the browser lab or verify it locally. JavaScript modules and external programs, including Python, use the same observations. [Agent interface and benchmark guide](RESERVE.md)

## Can your agent decide when to buy information?

One express truck leaves soon. Two customers need a delivery. Checking inventory costs a credit and a tick. Play a shift yourself, switch which yard has stock and see whether the same strategy works. Try the public planner and trained policies against the same shift, or plug in a local JavaScript agent.

```sh
node tools/lab.mjs --policy ./examples/earliest-deadline.mjs --seed 42 --pairs 16
```

The command runs a 64-shift comparison from this checkout using Node.js 22+. The original code is [MIT licensed](LICENSE) for commercial reuse. The [lab guide](LAB.md) covers the observation and action API, trace verification, self-hosting, third-party notices and a public channel to suggest a workflow for evaluation. The [CPU experiment](training/cutoff/) and [matched Qwen experiment](training/cutoff/qwen/) include their protocols, results and reproduction instructions.

On 192 held-out shifts the trained CPU policies and the observation-only planner delivered both orders in every case. Disabling the planner's inventory check reduced success to 144/192. Both curricula needed a median of 768 calls to sustain the validation target. On a common 96-case subset, frozen Qwen solved 22 shifts. Imitation solved 48, 47 and 48 across three training runs. Adding on-policy RL yielded 48 in each run. None of the Qwen checkpoints solved both halves of an uncertain pair. These measurements concern a two-order synthetic network. [Discuss a workflow with EvalSim](https://arhaan2.github.io/evalsim-site/#contact)

## Meridian Harbor

[![The Meridian Harbor map, with the East Yard to Old Town lane closed](docs/assets/dispatch-preview.png)](https://arhaan2.github.io/evalsim-dispatch/)

Close a freight lane or double a customer order. Run two dispatch policies in the same fictional harbor, pause at the decision where their plans diverge, and follow the goods to their destination. The verifier credits an order when the cargo arrives on time.

The interactive policies run directly in your browser. The exhibit also includes a separate experiment with a local 4B language model. The two experiments have different policies, training budgets and test suites.

## What the browser policy learned

We trained a 34-feature linear action policy with REINFORCE in a partially observed logistics simulation. Each of three training seeds gets 2,304 episodes under an adaptive sampler and 2,304 under a uniform sampler. The comparison uses fixed final checkpoints. Both samplers run on one CPU core per process. Every operator faces the same 168 held-out scenarios.

| Operator | All orders on time, 168 cases | All orders on time, 48 unfamiliar combinations | Mean on-time unit fraction, 168 cases |
| --- | ---: | ---: | ---: |
| Before training | 7.1% | 6.3% | 78.2% |
| Hand-coded dispatcher | 74.4% | **83.3%** | 96.7% |
| Uniform RL | **82.5%** | 61.8% | **98.1%** |
| Adaptive RL | 78.4% | 50.0% | 97.4% |
| Harbor planner, created after evaluating v1 | **100%** | **100%** | **100%** |

“All orders on time” requires every committed unit to reach the correct destination by its deadline and all resource checks to pass. The two trained rows average three runs over the same 168 scenarios. The unfamiliar cases combine closure with demand surge, or change supplier connections while delaying inbound freight and cutting carrier capacity. The later planner used public observations and knowledge of the v1 scenario structure. It also completed 700/700 additional shifts drawn from that generator. [Planner method](training/harbor-planner/) · [Frozen v1](https://github.com/Arhaan2/evalsim-dispatch/tree/harbor-v1.0.0)

The adaptive sampler uses recent operator failures to change how frequently each scenario family appears. Both mean validation curves first crossed the prespecified 85% all-orders threshold at 1,728 episodes. Adaptive practice crossed earlier in two individual seed pairs and tied the third. This experiment establishes learning in this world. A general training-speed advantage remains an open question. [Technical report](training/RESULTS.md) · [Protocol and reproduction](training/README.md) · [Every held-out outcome](docs/data/test-outcomes.json)

## A second agent selects the challenge

We also trained a scenario-selection policy to choose feasible disruptions and opening demand levels that exposed weaknesses in its operator. Each of six runs had a budget of exactly 32,768 operator calls. The learned challenger's operators achieved 75.2% complete success on a fresh test suite, compared with 77.4% under matched uniform sampling. Visitors can sample a scenario from the saved challenger. [Protocol, results and reproduction](training/challenger/README.md)

## What changed for a 4B language model

We trained two rank-four action-selection adapters on Qwen3-4B. Each received 72 complete episodes with a different practice schedule. Twenty new test scenarios were shared across all four operators.

| Operator | Complete shifts | Units delivered on time |
| --- | ---: | ---: |
| Frozen Qwen3-4B | 0 / 20 | 467 / 657 |
| Qwen, balanced practice | 2 / 20 | 542 / 657 |
| Qwen, adaptive practice | 1 / 20 | 509 / 657 |
| Dispatcher | 16 / 20 | 647 / 657 |

The balanced arm used 1,018 training tool calls and the adaptive arm used 951. Neither reached the prespecified 85% validation threshold. These are paired pilot measurements from one training seed. See the choices and rejected bookings in the [recorded comparison](https://arhaan2.github.io/evalsim-dispatch/language-model.html). [Balanced results](docs/data/llm/results.json) · [Adaptive results](docs/data/llm-curriculum/results.json) · [Model, method and local inference](training/language-model/README.md)

**Can the simulator teach an individual decision?** In a separate 60-episode experiment, we scored the consequences of 5,964 possible actions by asking what would happen if the dispatcher finished each alternative shift. Those training branches took another 70,100 simulated tool calls. On 21 previously unused test shifts, the new adapter completed 4, frozen Qwen completed 2, and the dispatcher completed 17. The adapter delivered 555 of 665 units on time, up from 468. Four shifts changed from failure to success, and two changed from success to failure. The test suite and method differ from the 20-case pilot above. [Decision-level results and paired cases](https://arhaan2.github.io/evalsim-dispatch/language-model.html#decision-credit) · [Training method](training/language-model/decision-credit/README.md)

## Inside the harbor

- Two suppliers, two warehouses and four customer destinations share limited inventory, transport capacity, shipping budget and time. Stock and capacity reports can go stale.
- The simulator exposes typed calls to inspect orders and stock, check suppliers and transport, reserve or release goods, purchase inventory, book a shipment, track freight, and advance the clock. The learning operator uses a finite observation-derived menu of those calls. Manual logistics features encode knowledge about quantities, deadlines and costs.
- Seeded external events follow the simulation clock. Every fourth tool call advances it, and the operator can also explicitly wait. The viewer can compare policies at the same decision index and inspect the tick reached by each one.
- The independent ledger verifier reconciles shipments, inventories, capacity, deadlines and spending. A separate full-information witness checks that every validation and final test case admits a feasible plan. Operators never see that plan.

[World, tools and verifier](docs/lib/world.js) · [Browser policy](docs/lib/policy.js) · [Small policy checkpoints](docs/data/checkpoints.json)

## Run and verify

Node.js 22 or later runs the simulator tests, benchmark and local preview with no npm dependencies or account. Open the local address printed by the preview.

```sh
npm test
npm run audit:results
npm run audit:models
npm run audit:labs
npm start
```

The first result audit replays 1,344 policy/scenario pairs and checks a feasible solution for each of 228 validation or final cases. The second audits the learned challenger and its 1,176 held-out outcomes. Both compare measured outcomes to public artifacts. See the [Qwen training and inference instructions](training/language-model/README.md) to reproduce the language-model track.

## Link from EvalSim

GitHub Pages serves the contents of `docs/` on `main`. Link directly to the stable project URL, or use an episode link to preselect the seed and both operators.

```html
<a href="https://arhaan2.github.io/evalsim-dispatch/">Try EvalSim DISPATCH</a>
```

[Example link to a route closure, seed 42](https://arhaan2.github.io/evalsim-dispatch/?scenario=route-closure&seed=42&operator=trained&compare=untrained)
