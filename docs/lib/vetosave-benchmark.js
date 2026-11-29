import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {makeAggregateFridayPolicy} from "./fridayservice-aggregate-policy.js";
import {makeVetoGuardPolicy} from "./vetoguard-policy.js";
import {makeVetoKeepPolicy} from "./vetokeep-policy.js";
import {makeVetoSavePolicy} from "./vetosave-policy.js";
import {VETOSAVE_SUITE,VETOSAVE_REFERENCES,vetoSaveCases,vetoSaveMetadata,summarizeVetoSave} from "./vetosave-study.js";

export {VETOSAVE_SUITE,VETOSAVE_SPLITS,vetoSaveCases,loadVetoSaveBank} from "./vetosave-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function vetoSaveReferences(weights) {
  return {rl:makeVetoSavePolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    keep73:makeVetoKeepPolicy(weights.keep73,weights),guard73:makeVetoGuardPolicy(weights.guard73,weights),parent211:makeAggregateFridayPolicy(weights.parent211,weights),
    reopen73:makeReopenSwitchPolicy(weights.reopen73,weights),always:makeAggregateFridayPolicy(weights.parent211,weights,{alwaysAccept:true})};
}
const suite={id:VETOSAVE_SUITE,cases:vetoSaveCases,references:VETOSAVE_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:vetoSaveMetadata,summarize:summarizeVetoSave};
export const benchmarkVetoSave=options=>benchmarkFleetSuite(suite,options);
export const verifyVetoSaveReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
