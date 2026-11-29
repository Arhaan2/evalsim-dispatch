import {benchmarkFleetSuite,verifyFleetSuite} from "./fleetweek-benchmark.js";
import {createClosureWeek} from "./closure-world.js";
import {chooseClosurePlanner} from "./closure-planner.js";
import {makePrepositionPolicy} from "./preposition-policy.js";
import {makeReopenSwitchPolicy} from "./reopenswitch-policy.js";
import {makeAggregateFridayPolicy} from "./fridayservice-aggregate-policy.js";
import {makeVetoGuardPolicy} from "./vetoguard-policy.js";
import {makeVetoKeepPolicy} from "./vetokeep-policy.js";
import {makeVetoSavePolicy} from "./vetosave-policy.js";
import {makeForecastDefaultPolicy} from "./forecastdefault-policy.js";
import {FORECASTDEFAULT_SUITE,FORECASTDEFAULT_REFERENCES,forecastDefaultCases,forecastDefaultMetadata,summarizeForecastDefault} from "./forecastdefault-study.js";

export {FORECASTDEFAULT_SUITE,FORECASTDEFAULT_SPLITS,forecastDefaultCases,loadForecastDefaultBank} from "./forecastdefault-study.js";
export {createClosureWeek,closureActions} from "./closure-world.js";
export function forecastDefaultReferences(weights) {
  return {rl:makeForecastDefaultPolicy(weights.current,weights),planner:chooseClosurePlanner,
    previous:makePrepositionPolicy(weights.preposition101,weights),fit211:makePrepositionPolicy(weights.preposition211,weights),
    forecast:makeVetoSavePolicy(weights.save73,weights,{active:true,priorOnly:true}),
    alwaysChallenge:makeForecastDefaultPolicy(weights.current,weights,{alwaysChallenge:true}),
    keep73:makeVetoKeepPolicy(weights.keep73,weights),guard73:makeVetoGuardPolicy(weights.guard73,weights),parent211:makeAggregateFridayPolicy(weights.parent211,weights),
    reopen73:makeReopenSwitchPolicy(weights.reopen73,weights),always:makeAggregateFridayPolicy(weights.parent211,weights,{alwaysAccept:true})};
}
const suite={id:FORECASTDEFAULT_SUITE,cases:forecastDefaultCases,references:FORECASTDEFAULT_REFERENCES,createWeek:createClosureWeek,
  configKeys:["family","seed","closure"],rowMetadata:forecastDefaultMetadata,summarize:summarizeForecastDefault};
export const benchmarkForecastDefault=options=>benchmarkFleetSuite(suite,options);
export const verifyForecastDefaultReport=(report,weights,bank)=>verifyFleetSuite(suite,report,bank);
