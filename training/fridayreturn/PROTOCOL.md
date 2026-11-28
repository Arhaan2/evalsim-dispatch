# Can a Friday morning dispatch save contracts and preserve the week’s earnings?

Use frozen positioning fit 101 as the incumbent and frozen positioning fit 211 as the Friday service comparator. The prior study’s warning-time agent recovered some Friday contracts and earned less than fit 101 on fresh weeks. This experiment moves the learned decision closer to delivery. Register the method and test before fitting, publish the trainer, then freeze every checkpoint before scoring development, test or control banks.

## One public decision

Use positioning fit 101 for every dispatch through Thursday, including the original closure warning. On Friday morning (epoch 8), intervene only when the public incident status is closed or reopened. Consider every legal joint truck action. On Friday afternoon use fit 101’s normal terminal dispatch from the resulting positions. Check that the terminal net-maximizing action, including service, empty-mile and menu-order tie breaks, reproduces frozen fit 101. Open weeks with no incident use fit 101 throughout.

Estimate the value of Friday morning actions by summing their immediate service and credits and the expected return of Friday afternoon’s frozen dispatcher. Enumerate the public hub, freight-layout, fare and repair possibilities for the final board. Learn two transition probabilities from simulated training weeks: which hub will see demand and whether the affected depot will still be closed. Use only information public at Friday morning when acting. The seed, market name, realized Friday afternoon loads and future reopening status never enter deployment features.

## Three fits and a conservative selection rule

Fit seeds 73 (designated primary), 101 and 211 on the eleven established long-repair training families. Each fit uses 16,384 learning and 8,192 separate selection weeks per family (180,224 and 90,112). With fit index starting at zero, learning begins at 1,500,000,000 + index × 5,000,000; selection begins 1,000,000 later. Within each partition add family index × partition count per family and the zero-based week number. Closure starts [3,5,7] and duration draws [1,2,3,4,4,5,5] match the predecessor’s training environment. Keep prior study test examples out of fitting and selection.

Represent the PM demand hub by rank in the Friday PM bulletin. Estimate its conditional probabilities with three nested count tables. The first uses PM bulletin strength and current hub rank. Next add Friday AM bulletin leader rank and Thursday PM observed hub rank. Finally add Thursday PM bulletin leader rank, Thursday AM hub rank and the count of the last three realized hubs matching the Friday PM bulletin leader. Shrink each table towards the preceding estimate with 128 pseudo-observations, starting from the rolling planner’s public PM hub belief. Learn PM closure probability from the public status, incident start and field update, using 128 pseudo-observations of the public repair prior.

Compare 60 prespecified rules per fit on the separate selection weeks. Blend the empirical probabilities with the public priors at learned shares [0.25,0.5,0.75,1]. Score moves by expected credits + service credit × expected signed deliveries, with service credits [0,2,5,10,20]. A proposed alternative must improve predicted net credits over the incumbent by at least the chosen hurdle [0,0.5,2] and improve the combined score strictly. Keep the incumbent on combined-score ties with it. Break remaining ties by legal menu order. All policies incur the same actual travel costs and 34-credit missed-contract penalty.

For each rule use paired whole-week differences from fit 101 and one-sided normal lower bounds (mean − 1.645 standard errors). Require lower bounds ≥ 0 for both net credits and signed deliveries, plus strictly positive mean Friday deliveries. Among qualifying settings choose the highest delivery lower bound, then net lower bound, then grid order. If none qualifies use fit 101 exactly. Publish the entire selection grid and all independent fits. These bounds screen the training candidates. Confirmatory inference uses the separate fresh bank.

## New weeks

Each family begins at bank base + 10,000 × family index, followed by consecutive seeds. Audit all ten new patterns for uniqueness against each other and prior fleet patterns under every renaming of the three depots.

| Bank | Patterns in order | Weeks | Seed base |
| --- | --- | ---: | ---: |
| Development | 0012112001, 0110102120 | 2 × 128 | 1,550,000,000 |
| Fresh closure | 0010221102, 0001202112, 0112012002, 0012121201, 0120012120, 0112010122, 0012110221, 0100112021 | 8 × 4,096 | 1,560,000,000 |
| Clean | Same eight fresh schedules, open depots | 8 × 512 | 1,570,000,000 |
| Original double-return | 0011002200, open depots | 4,096 | 1,580,000,000 |

Development closure starts are [2,4,6] with durations [1,2,3,4,5]. Fresh closure starts are [3,5,7] with durations [1,2,3,4,4,4,5,5,5]. Two ordered trucks start at Harbor and Inland. Pair policies on identical exogenous freight and repairs; each policy’s chosen dispatch determines its own truck positions. Both scheduled Friday contracts remain in the denominator even when a depot is closed. Benchmark entrants can act on all ten boards.

## Four primary tests

On all 32,768 fresh weeks, estimate each candidate-minus-baseline effect from complete paired weeks with 2,000 whole-week bootstrap draws stratified by market, seed 9713. Report two-sided 95% intervals. Require all four criteria for the joint claim.

1. More Friday signed deliveries than frozen positioning fit 211. Lower bound strictly above zero.
2. Higher net credits than the rolling closure planner. Lower bound strictly above zero.
3. Preserve frozen positioning fit 101’s weekly net credits. Lower bound at least zero with zero shortfall.
4. Preserve frozen positioning fit 101’s weekly signed deliveries. Lower bound at least zero with zero shortfall.

The two Friday decisions belong to one week. Report both exact saved/missed contract counts and weekly net differences. Weekly earnings include missed-contract penalties and all loaded and empty travel. Additional descriptive results include AM/PM effects, totals for all three fits, the earlier Friday guard, original fit 73, family breakdowns, and no-incident retention. Keep the designated primary even if another fit fares better.

## What did learning contribute?

For each trained fit keep the same prior dispatch, all-action search, frozen Friday PM continuation, chosen service weight, override hurdle, and fallback setting. Replace both learned probabilities with the public planner beliefs (learned share zero). On the same fresh weeks report trained minus this control, and control minus fit 101, on Friday deliveries, full-week service and net credits with paired intervals. Separately show the frozen baselines against the planner. This distinguishes learning from the effects of choosing a different Friday objective and intervening later. Make the study, data and benchmark public regardless of outcome.
