# Can the guard restore helpful Friday vetoes and keep its catches?

On the preceding public trial, the primary Veto Keep guard reversed 48 of aggregate fit 211’s 188 vetoes on 131,072 weeks. In hindsight, 17 reversals gave up a veto that would have delivered more Friday contracts, 14 correctly reversed a veto that would have delivered fewer, and 17 tied on the Friday total. The guard earned 308 fewer credits and delivered three fewer contracts than aggregate fit 211. These are historical observations. Freeze this study’s protocols and training source before fitting. Freeze the scorer and all three checkpoints before scoring any new bank. Publish all outcomes.

## A single reversible Friday decision

Two trucks operate from three depots for ten half-days. Only if the frozen primary Veto Keep guard would reverse aggregate fit 211’s veto on a reopened Friday morning may the new layer intervene. It may restore the parent veto or let the earlier reversal stand. On every other decision, follow the incumbent policy. After a Friday morning change, each path dispatches from its own truck positions under the same terminal policy and sees the same freight. Deployment sees only observed histories, currently available orders, bulletins and legal moves. It cannot see the seed, schedule name, hidden demand, afternoon realization or counterfactual returns.

The frozen aggregate parent is Friday Service fit 211, SHA-256 818004ead417b2ea852c8af92607a77df51df02a8d7064a3f2f59a0890237492. The immediate incumbent is Veto Keep fit 73, SHA-256 596e2556903cbeac36d198d2d5adda7d844bf16582554e2e5a25a8dfb4df76df. Both are distinct from historical positioning fit 211. Fit seeds 73, 101 and 211 are independent new training runs. The safety-first arm with seed 73 is primary. Each fit also freezes a separately labelled active challenger. No choice between arms or seeds is made using the benchmark.

## Registered questions

**Decision target.** Among the incumbent’s actual reversals on the same weeks, a parent veto is helpful when keeping it delivers more signed Friday contracts than accepting the proposed switch. A catch is the opposite case. A neutral week can still exchange a Friday AM contract for a PM one. Compare the identities of the decisions, including exact AM/PM deliveries and their earnings. On the fresh bank the target requires at least one helpful veto restored and zero incumbent catches lost, with both kinds of eligible cases observed. Report the two counts and denominators independently. Zero interventions cannot meet the target. Preserving every observed catch on a bank does not establish a population guarantee. After checkpoint lock, give the same descriptive accounting for the exact original 17 helpful reversals and 14 catches in the prior public bank. This retrospective is excluded from training, selection and all fresh claims.

**Earnings and Friday service.** Compare the primary guard on **all** fresh weeks, including unchanged and no-offer weeks. Use weekly net credits from all ten rounds after travel costs and missed-contract fees. Count the signed Friday morning and afternoon contracts. Report paired differences, candidate minus reference, two-sided 95% percentile intervals and the four joint acceptance conditions below.

| Compared with | Metric | Required lower bound |
| --- | --- | --- |
| Frozen aggregate fit 211 | Net credits per week | Strictly positive |
| Frozen aggregate fit 211 | Friday deliveries per week | At least zero |
| Take every switch | Net credits per week | Strictly positive |
| Take every switch | Friday deliveries per week | Strictly positive |

Estimate uncertainty by resampling whole paired weeks within each of the 16 fixed schedules with replacement, holding the number of weeks per schedule fixed. Use the established fleet bootstrap (2,000 draws, seed 9713). Multiplying its per-week interval by the fixed bank size gives an equivalent interval in total credits or contracts. Report separately any strict Friday improvement over the parent, the gains versus the immediate incumbent, and the contribution of learning relative to a matched rule without its fitted correction. Keep the decision target separate from the four benchmark tests. Publish the exact same comparisons for the active arm and both secondary fits, even if an active comparison is identical to the incumbent. The public leaderboard uses observed counts and earnings at a visitor’s chosen service target.

## Fresh case banks

Within each split, ordered family i starts at base + 10,000 × i (zero-based). Each family uses consecutive unsigned 32-bit seeds. Canonicalize patterns under all six depot permutations when checking for overlap with past studies and training/selection schedules. The archive intentionally reuses the historical double-return shape on new seeds.

| Split | Cases | Base | Closure starts and durations |
| --- | ---: | ---: | --- |
| Development | 2 × 128 | 2,200,000,000 | [2,4,6] and [1,2,3,4,5] |
| Fresh | 16 × 8,192 | 2,210,000,000 | [3,5,7] and [1,2,3,4,4,4,5,5,5] |
| Clean | 16 × 256 | 2,220,000,000 | Identical fresh schedules, no closures |
| Archive | 4,096 | 2,230,000,000 | Double-return, no closures |

Development schedules in order are 0110020000 and 0001002001. Fresh schedules are 0112012022, 0100200112, 0102200011, 0100010020, 0100022222, 0101210020, 0122022111, 0000120202, 0121011011, 0112111020, 0011001211, 0122212121, 0111021211, 0011100120, 0102101011 and 0112012121. Eight persist on the last dispatch and eight turn. The fresh bank therefore contains 262,144 signed Friday contracts across 131,072 weeks. Report ending groups descriptively, and verify the clean and archive policies reproduce the incumbent when no Friday reversal is possible.

The [training registration](TRAINING.md) specifies all training weeks, labels, model and selection rules. None of these evaluation banks or historical decisions may be used to set a threshold or choose a checkpoint.
