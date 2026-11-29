import {expandVetoGuardBank} from "./vetoguard-codec.js";
import {absoluteScore} from "./fridayservice-study.js";
import {loadFleetBank} from "./fleet-bank-loader.js";
import {VETOKEEP_PATTERNS} from "./vetokeep-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const VETOKEEP_SUITE="dispatch-vetokeep-v1";
export const VETOKEEP_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const VETOKEEP_REFERENCES=Object.freeze(["rl","always","parent211","guard73","previous","reopen73","planner","fit211"]);
const families=Object.keys(VETOKEEP_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:2050000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:8192,start:2060000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:256,start:2070000000},
  archive:{families:["double-return"],count:4096,start:2080000000},
};
export function vetoKeepCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown veto keep split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadVetoKeepBank(split,reader,digest,indices) {
  const read=async (name,sha)=>{
    const doc=await reader(name,sha);
    if(split==="test"&&name==="test.json")return doc;
    const config=banks[split];
    return expandVetoGuardBank(doc,VETOKEEP_SUITE,split,config,VETOKEEP_REFERENCES,name);
  };
  return loadFleetBank(VETOKEEP_SUITE,banks,split,read,digest,indices);
}
export {fleetTestShard as vetoKeepTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const vetoKeepMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,VETOKEEP_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,VETOKEEP_REFERENCES);

export {absoluteScore};
export function vetoKeepGoals(comparisons,friday){
  const tests={netParent:comparisons.parent211.net95[0]>0,fridayParent:friday.comparisons.parent211.perWeek95[0]>=0,
    netAlways:comparisons.always.net95[0]>0,fridayAlways:friday.comparisons.always.perWeek95[0]>0};
  return {...tests,joint:Object.values(tests).every(Boolean)};
}
export function summarizeVetoKeep(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,VETOKEEP_REFERENCES),friday=summarizeFriday(group);
    const scoreboard=Object.fromEntries(["agent",...VETOKEEP_REFERENCES].map(key=>[key,absoluteScore(group,key)]));
    return {...weekly,scoreboard,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,strictFridayParent:friday.comparisons.parent211.perWeek95[0]>0,matchesFridayAlways:friday.comparisons.always.perWeek95[0]>=0,goals:vetoKeepGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=VETOKEEP_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
