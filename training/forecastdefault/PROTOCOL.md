# When does overriding the previous Friday forecast pay?

The starting dispatcher is the matched control from the preceding VetoSave trial. It runs frozen VetoSave seed 73 with the active rule and the previous hub forecast (`active:true, priorOnly:true`). The checkpoint SHA-256 is `3c8ddc4fd987a6d1f5cfa88f94f7228ad1ab10061c5f1742f170a03c4dbdbd79`. This default preserved 13 catches and restored three helpful vetoes on the preceding 131,072-week bank. Those public outcomes motivate the experiment. They cannot be used to fit or select a policy.

## Decision and comparisons

Two trucks make ten dispatches between three depots in one working week. An offer can change a route after a depot reopens on Friday morning. When the frozen aggregate Friday Service fit 211 vetoes that offer, the previous forecast determines whether to keep the veto or accept the switch. Train a gate that can override this decision in either direction. Only real vetoes on which the two routes differ are eligible. Outside this decision, follow the default policy. Both alternatives face identical future freight and use the same final dispatcher from their respective truck positions. A deployed agent sees only public observations and legal actions. The simulator can supply conditional rollout returns for training. Seeds, schedule labels, the actual Friday afternoon board and its contracts are unavailable when choosing an action.

The primary policy uses training seed 73. Report seeds 101 and 211 as independent fits. Freeze the training procedure before fitting. Freeze the scoring code and all checkpoint bytes before opening the new evaluation banks. Publish all outcomes. No selection between seeds or rules is allowed on the fresh bank. Where the registered selection rule defaults to the old forecast, credit the old forecast for common outcomes.

## Registered endpoints

Every earnings and service comparison uses all 131,072 paired test weeks. Weekly net credits include both trucks' travel costs and all missed contract fees across the ten dispatches. Friday service counts deliveries of the signed morning and afternoon contracts. Total credit differences equal the bank size times the mean per-week difference.

| Reference | Endpoint | Evidence for a win |
| --- | --- | --- |
| Frozen aggregate Friday Service fit 211 | Weekly net credits | Lower bound above zero |
| Frozen aggregate Friday Service fit 211 | Friday deliveries | Lower bound above zero |
| Take every switch | Weekly net credits | Lower bound above zero |
| Take every switch | Friday deliveries | Lower bound above zero |

Use two-sided paired 95% percentile intervals from 2,000 resamples of whole weeks stratified within each of the 16 fixed test schedules, with bootstrap seed 9713. The four-win claim requires all four lower bounds strictly above zero, including Friday deliveries against aggregate fit 211. Report the sign and magnitude of every difference, even if its interval includes zero. The frozen aggregate checkpoint has digest `818004ead417b2ea852c8af92607a77df51df02a8d7064a3f2f59a0890237492` (SHA-256) and is distinct from the older positioning fit 211.

Test catch retention by identity on the new bank. A default catch is a parent veto which the previous forecast reversed and for which taking the offer delivered more Friday contracts than keeping the veto. The catch-retention endpoint requires at least one observed catch and retention of every one. A new catch elsewhere cannot replace a lost catch. Report default catches available, retained and lost, any additional catches, and the three earlier helpful restorations on the historical replay separately. Also count any loss of an individual AM or PM contract relative to the default, even if the new route delivers an offsetting contract later. The combined claim requires catch retention and all four interval wins. An unchanged dispatcher can inherit catch retention. Report actual interventions and paired outcomes versus the previous forecast to attribute any improvements.

Each fit also freezes a separately labelled diagnostic rule using only rule-screening weeks. It remains a diagnostic if its fresh result is better than the primary. Compare the fitted policy with three controls: the untouched default, always overriding at a real veto, and the same trained decision thresholds using the old forecast. Report these controls for both settings. Retaining every catch is an observed identity check. A policy restricted to changes on default-held vetoes preserves catches by construction; report that restriction, the number of changes it actually made and any beneficial default holds it sacrificed. An increment in weekly credits or Friday contracts attributed to learning requires examination of the same-rule forecast control.

## New schedules and seed ranges

Within each split, family index i starts at the unsigned 32-bit seed base + 10,000 × i. Use consecutive seeds within a family. Verify new schedules are distinct from training, selection and previous test schedules after relabeling the three depots. The archive deliberately reuses the double-return schedule at different seeds.

| Split | Size | Seed base | Conditions |
| --- | ---: | ---: | --- |
| Development | 2 × 128 | 2,500,000,000 | Closure starts [2,4,6], durations [1,2,3,4,5] |
| Fresh closures | 16 × 8,192 | 2,510,000,000 | Closure starts [3,5,7], durations [1,2,3,4,4,4,5,5,5] |
| Clean | 16 × 256 | 2,520,000,000 | Same fresh schedules, no closure |
| Archive | 4,096 | 2,530,000,000 | Double-return, no closure |

Development patterns in order are 0001211000 and 0112021121. The fresh patterns in order are 0000101200, 0000121110, 0120102111, 0011120001, 0100002100, 0012220112, 0001222122, 0100111210, 0112010200, 0112101210, 0012022022, 0010001012, 0011210211, 0010111120, 0101211022 and 0011012102. Eight keep the same final demand hub and eight turn. Verify clean and archive paths match the default, and publish controls for training contribution and for always overriding. The public results should distinguish the previous VetoSave bank from the fresh trial. Publish both the service target leaderboard and the starter-policy entry point for the same cases.
