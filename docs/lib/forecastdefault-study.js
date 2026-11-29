import {expandVetoGuardBank} from "./vetoguard-codec.js";
import {absoluteScore} from "./fridayservice-study.js";
import {loadFleetBank} from "./fleet-bank-loader.js";
import {FORECASTDEFAULT_PATTERNS} from "./forecastdefault-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const FORECASTDEFAULT_SUITE="dispatch-forecastdefault-v1";
export const FORECASTDEFAULT_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const FORECASTDEFAULT_REFERENCES=Object.freeze(["rl","always","parent211","forecast","keep73","guard73","previous","reopen73","planner","fit211","alwaysChallenge"]);
const families=Object.keys(FORECASTDEFAULT_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:2500000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:8192,start:2510000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:256,start:2520000000},
  archive:{families:["double-return"],count:4096,start:2530000000},
};
export function forecastDefaultCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown forecast default split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadForecastDefaultBank(split,reader,digest,indices) {
  const read=async (name,sha)=>{
    const doc=await reader(name,sha);
    if(split==="test"&&name==="test.json")return doc;
    const config=banks[split];
    return expandVetoGuardBank(doc,FORECASTDEFAULT_SUITE,split,config,FORECASTDEFAULT_REFERENCES,name);
  };
  return loadFleetBank(FORECASTDEFAULT_SUITE,banks,split,read,digest,indices);
}
export {fleetTestShard as forecastDefaultTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const forecastDefaultMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,FORECASTDEFAULT_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,FORECASTDEFAULT_REFERENCES);

export {absoluteScore};
export function forecastDefaultGoals(comparisons,friday){
  const goals={netParent:comparisons.parent211.net95[0]>0,fridayParent:friday.comparisons.parent211.perWeek95[0]>0,
    netAlways:comparisons.always.net95[0]>0,fridayAlways:friday.comparisons.always.perWeek95[0]>0};
  return {...goals,joint:Object.values(goals).every(Boolean)};
}
export function summarizeForecastDefault(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,FORECASTDEFAULT_REFERENCES),friday=summarizeFriday(group);
    const scoreboard=Object.fromEntries(["agent",...FORECASTDEFAULT_REFERENCES].map(key=>[key,absoluteScore(group,key)]));
    return {...weekly,scoreboard,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,goals:forecastDefaultGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=FORECASTDEFAULT_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
