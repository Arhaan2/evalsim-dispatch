import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {makeAggregateFridayPolicy} from "./fridayservice-aggregate-policy.js";
import {makeVetoGuardPolicy} from "./vetoguard-policy.js";
import {makeVetoKeepPolicy} from "./vetokeep-policy.js";
import {VETOKEEP_SUITE,VETOKEEP_REFERENCES,vetoKeepCases,vetoKeepMetadata,summarizeVetoKeep} from "./vetokeep-study.js";

export {VETOKEEP_SUITE,VETOKEEP_SPLITS,vetoKeepCases,loadVetoKeepBank} from "./vetokeep-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function vetoKeepReferences(weights) {
  return {rl:makeVetoKeepPolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    guard73:makeVetoGuardPolicy(weights.guard73,weights),parent211:makeAggregateFridayPolicy(weights.parent211,weights),
    reopen73:makeReopenSwitchPolicy(weights.reopen73,weights),always:makeAggregateFridayPolicy(weights.parent211,weights,{alwaysAccept:true})};
}
const suite={id:VETOKEEP_SUITE,cases:vetoKeepCases,references:VETOKEEP_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:vetoKeepMetadata,summarize:summarizeVetoKeep};
export const benchmarkVetoKeep=options=>benchmarkFleetSuite(suite,options);
export const verifyVetoKeepReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
