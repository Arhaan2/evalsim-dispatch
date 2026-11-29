import {fridayMask,summarizeFriday as fridayComparison,weeklyGuardTotals} from "../../docs/lib/fridayguard-study.js";
import {pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";

export function comparePaths(cases,agent,other) {
  const rows=cases.map((c,i)=>({family:c.family,agent:agent[i].ledger,other:other[i].ledger,
    masks:{agent:fridayMask(agent[i].actions),other:fridayMask(other[i].actions)}}));
  const comparison=pairedFleetComparison(rows,"other"),friday=fridayComparison(rows,["other"]).comparisons.other;
  const {netCredits,netDeliveries}=weeklyGuardTotals({other:comparison},rows.length).other;
  return {comparison,friday,netCredits,netDeliveries};
}
