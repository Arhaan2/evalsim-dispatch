import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {makeAggregateFridayPolicy} from "./fridayservice-aggregate-policy.js";
import {makeVetoGuardPolicy} from "./vetoguard-policy.js";
import {VETOGUARD_SUITE,VETOGUARD_REFERENCES,vetoGuardCases,vetoGuardMetadata,summarizeVetoGuard} from "./vetoguard-study.js";

export {VETOGUARD_SUITE,VETOGUARD_SPLITS,vetoGuardCases,loadVetoGuardBank} from "./vetoguard-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function vetoGuardReferences(weights) {
  return {rl:makeVetoGuardPolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    parent211:makeAggregateFridayPolicy(weights.parent211,weights),
    reopen73:makeReopenSwitchPolicy(weights.reopen73,weights),always:makeAggregateFridayPolicy(weights.parent211,weights,{alwaysAccept:true})};
}
const suite={id:VETOGUARD_SUITE,cases:vetoGuardCases,references:VETOGUARD_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:vetoGuardMetadata,summarize:summarizeVetoGuard};
export const benchmarkVetoGuard=options=>benchmarkFleetSuite(suite,options);
export const verifyVetoGuardReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
