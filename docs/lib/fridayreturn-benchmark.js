import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makeSwitchCostPolicy} from "./switchcost-policy.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeFridayGuardPolicy} from "./fridayguard-policy.js";
import {makeFridayReturnPolicy} from "./fridayreturn-policy.js";
import {FRIDAYRETURN_SUITE,FRIDAYRETURN_REFERENCES,fridayReturnCases,fridayReturnMetadata,summarizeFridayReturn} from "./fridayreturn-study.js";

export {FRIDAYRETURN_SUITE,FRIDAYRETURN_SPLITS,fridayReturnCases,loadFridayReturnBank} from "./fridayreturn-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function fridayReturnReferences(weights) {
  return {rl:makeFridayReturnPolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    guard73:makeFridayGuardPolicy(weights.guard73,weights),frozen73:makeSwitchCostPolicy(weights.parent,weights)};
}
const suite={id:FRIDAYRETURN_SUITE,cases:fridayReturnCases,references:FRIDAYRETURN_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:fridayReturnMetadata,summarize:summarizeFridayReturn};
export const benchmarkFridayReturn=options=>benchmarkFleetSuite(suite,options);
export const verifyFridayReturnReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
