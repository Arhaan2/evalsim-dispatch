# Which fit 211 vetoes should the guard keep?

On the preceding 65,536-week service challenge, frozen aggregate fit 211 vetoed 78 Friday switches. Seventeen vetoes reduced the number of Friday contracts delivered, and 43 increased it. Guard 73 reversed three of the 17 harmful vetoes and also reversed twelve of the 43 helpful ones. Its parent finished 517 credits and nine deliveries ahead. Those figures motivate the study. They come from an already-published bank.

Lock this protocol, all training source and public evaluation schedules before fitting. Lock the scorer and three checkpoints before opening any new evaluation bank. Fit 73 is the designated primary. Publish fits 101 and 211 as independent replications under every outcome. Keep selection and training code independent of evaluation data. The historical parent is **aggregate fit 211** (SHA-256 818004ead417b2ea852c8af92607a77df51df02a8d7064a3f2f59a0890237492). The previous guard is the released vetoguard fit 73 (0ee0608b27504beae3ce8552537c4a7ada6dcf9b090cb713524fb55593e5bca8). A separate historical positioning agent also uses seed 211.

## Decisions and claims

The guard can change only a veto the parent actually proposes at a reopened depot on Friday morning. It either keeps the veto or takes the offered switch. Both choices start from the same Monday–Thursday history and use the same frozen Friday afternoon dispatcher from the resulting truck positions. Policy inputs are public observations, legal actions, forecasts and history. Withhold week seeds, market names, latent schedules, future boards and realized payoffs during deployment.

Judge the primary on all 131,072 fresh weeks. Count the two distinct signed Friday loads and sum net credits for all ten dispatches, including travel costs and missed-contract penalties. Take paired differences (new agent minus comparator). For a joint pass require all four lower endpoints of paired two-sided 95% percentile intervals to clear these thresholds:

| Claim | Comparison | Required lower bound |
| --- | --- | --- |
| Earn more weekly net credits | Frozen aggregate fit 211 | Strictly above zero |
| Preserve Friday delivery count | Frozen aggregate fit 211 | At least zero deliveries per week |
| Retain the earnings win | Take every switch | Strictly above zero |
| Retain the Friday delivery win | Take every switch | Strictly above zero deliveries per week |

Also report strict Friday improvement versus the parent (>0) and the original service-matching standard versus every switch (≥0). Use the established fleet bootstrap, 2,000 resamples of complete paired weeks within schedule, seed 9713. Include all zero differences. Both Friday loads stay inside their week. Inference is conditional on these sixteen fixed schedules. No service shortfall is allowed. A point win alone does not establish an interval-based win.

Report decision overlap on the **same fresh vetoes** for the old and new guard. Count how many service-harming parent vetoes each reverses, and how many service-helping ones each keeps or gives up. Distinguish signed AM/PM swaps from a loss in the Friday total. Track newly corrected harms, old catches lost, old mistakes preserved or fixed, and the affected credits. Report stable/turning endpoints, matched forecast ablation with identical selected thresholds (original rolling planner probabilities), and clean and double-return behavior. After checkpoint lock, also replay each fit on the original published 12/17 groups. Label that replay retrospective and keep it outside all fresh tests. Never choose the released primary by either replay.

**Pre-fit amendment.** The first registration used service matching against taking every switch. The preceding primary guard achieved a strictly positive Friday delivery interval. Before fitting any new checkpoint or opening any new bank, the retention test and joint selection tier were tightened to require that same strict win. The comparison against the parent still requires at least matching service.

## Fixed evaluation cases

For each split, zero-based family index i starts at its base + 10,000 × i, with consecutive seeds within a family. The tables below list the latent hub for each of ten half-days. Compare canonical shapes across all permutations of depot names. The new test, development, training-only and selection-only schedules must be disjoint where designated. No tuning on evaluation outcomes. Sample size was doubled because the previous 65,536-week bank contained only seventeen harmful parent vetoes.

| Split | Base | Size | Closure profile |
| --- | ---: | ---: | --- |
| Development | 2,050,000,000 | 2 × 128 | Start [2,4,6], duration [1,2,3,4,5] |
| Fresh test | 2,060,000,000 | 16 × 8,192 | Start [3,5,7], duration [1,2,3,4,4,4,5,5,5] |
| Clean | 2,070,000,000 | 16 × 256 | Same fresh patterns, new seeds, no closure |
| Double-return archive | 2,080,000,000 | 4,096 | 0011002200, no closure |

Development schedules in order: 0122121111, 0111120110. Fresh schedules in order: 0101010122, 0101102020, 0122121000, 0120112012, 0011020100, 0112212212, 0001210022, 0121120112, 0120202011, 0010022012, 0100110122, 0001222202, 0100000022, 0102200120, 0111112000, 0010022121. Eight persist at the final hub and eight turn. The public challenge has 262,144 scheduled Friday contracts. Its visitor-selected minimum changes the ranking, independently of the four registered tests.

## Training and rule selection

For fit index i in [0,1,2], use base 2,000,000,000 + 5,000,000 × i. Forecast fitting uses 8,192 consecutive weeks for each of 83 families: the existing 35 training patterns and 48 new balanced training-only patterns. Selection uses 32,768 weeks for each of 16 separate, new patterns (eight persistent and eight turning), starting at base + 1,000,000. An emergency cutoff uses 2,048 natural weeks per original training family at base + 2,000,000 (all 83 families). Within each partition add the zero-based family index times that partition's weeks per family. Use earlier training closure starts [3,5,7] and duration draws [1,2,3,4,4,5,5]. Each fit has 679,936 training weeks, 524,288 selection weeks, and 169,984 independent calibration weeks. Freeze source defining the ordered families, features, solver, grid order and tie handling before learning.

Fit a model of the realized Friday afternoon demand hub using **every reopened Friday morning** as training input. Use a one-hot afternoon training label. Fit a shared depot-relative ridge correction to the rolling forecast probabilities using information available by Friday morning (recent demand, earlier bulletins, strength and agreement signals). Use squared probability error, ridge .002 per hub response, and project the result onto the probability simplex. Train the pooled model and two models using complementary schedule folds fixed in source. On each parent veto, evaluate the two possible moves over all 18 final boards. Estimate expected differences in net credits and deliveries, probability the veto costs a Friday delivery, and probability it protects one. The earlier guard used a correction learned from sparse vetoes. Here the transition forecast learns from all available training reopenings, and a decision rule uses the paired simulated returns.

Evaluate 72 rules on natural selection weeks, in source order: pooled model or conservative minimum across all three forecasts, learned share [0.5,1], minimum expected undo-credit [−6,0,3], minimum probability gap (veto harms service minus protects service) [0,0.10], and credits per expected additional Friday delivery [0,34,136]. For each forecast in a selected rule, undo only if expected credits meet the minimum, expected service change is nonnegative, the gap meets the minimum and expected credits plus delivery value is strictly positive. In the conservative variant every forecast must qualify. Record all grid outcomes and the selected tier.

Support requires at least 24 released and 24 retained parent vetoes, and at least five released vetoes in each ending stratum. For selection only, use paired mean minus 1.645 standard errors on all selection weeks. First require all four tests above on those one-sided bounds and nonnegative net and service point changes versus the parent in both ending strata. Rank by credit lower bound vs parent, then service lower bound vs parent, then fixed grid order. If no joint rule qualifies, rank supported rules retaining the earnings lower bound against always (>0) and service lower bound against parent (≥0), in the same order. Otherwise choose a supported rule maximizing the minimum of both service lower bounds and both credit lower bounds divided by 34, breaking ties by parent credit then parent service then grid order. If no ordinary rule is supported, use the upper-quintile cutoff on separate calibration vetoes for the conservative score min(net/34 + service + probability of harm − probability of protection), with all quantities oriented to undoing the veto except the explicitly named parent-veto probabilities. A matched control substitutes rolling forecast probabilities at the exact selected decision settings. The conservative agreement rule is a policy heuristic. Statistical intervals are calculated from held-out weekly returns.
