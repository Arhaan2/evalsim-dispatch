import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeFridayReturnPolicy} from "./fridayreturn-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {REOPENSWITCH_SUITE,REOPENSWITCH_REFERENCES,reopenSwitchCases,reopenSwitchMetadata,summarizeReopenSwitch} from "./reopenswitch-study.js";

export {REOPENSWITCH_SUITE,REOPENSWITCH_SPLITS,reopenSwitchCases,loadReopenSwitchBank} from "./reopenswitch-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function reopenSwitchReferences(weights) {
  return {rl:makeReopenSwitchPolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    return73:makeFridayReturnPolicy(weights.return73,weights),always:makeReopenSwitchPolicy(weights.current,weights,{alwaysAccept:true})};
}
const suite={id:REOPENSWITCH_SUITE,cases:reopenSwitchCases,references:REOPENSWITCH_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:reopenSwitchMetadata,summarize:summarizeReopenSwitch};
export const benchmarkReopenSwitch=options=>benchmarkFleetSuite(suite,options);
export const verifyReopenSwitchReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
