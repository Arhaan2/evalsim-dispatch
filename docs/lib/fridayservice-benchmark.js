import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {makeFridayServicePolicy} from "./fridayservice-policy.js";
import {FRIDAYSERVICE_SUITE,FRIDAYSERVICE_REFERENCES,fridayServiceCases,fridayServiceMetadata,summarizeFridayService} from "./fridayservice-study.js";

export {FRIDAYSERVICE_SUITE,FRIDAYSERVICE_SPLITS,fridayServiceCases,loadFridayServiceBank} from "./fridayservice-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function fridayServiceReferences(weights) {
  return {rl:makeFridayServicePolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    reopen73:makeReopenSwitchPolicy(weights.reopen73,weights),always:makeFridayServicePolicy(weights.current,weights,{alwaysAccept:true})};
}
const suite={id:FRIDAYSERVICE_SUITE,cases:fridayServiceCases,references:FRIDAYSERVICE_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:fridayServiceMetadata,summarize:summarizeFridayService};
export const benchmarkFridayService=options=>benchmarkFleetSuite(suite,options);
export const verifyFridayServiceReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
