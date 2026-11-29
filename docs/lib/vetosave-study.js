import {expandVetoGuardBank} from "./vetoguard-codec.js";
import {vetoKeepGoals as vetoSaveGoals} from "./vetokeep-study.js";
import {absoluteScore} from "./fridayservice-study.js";
import {loadFleetBank} from "./fleet-bank-loader.js";
import {VETOSAVE_PATTERNS} from "./vetosave-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const VETOSAVE_SUITE="dispatch-vetosave-v1";
export const VETOSAVE_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const VETOSAVE_REFERENCES=Object.freeze(["rl","always","parent211","keep73","guard73","previous","reopen73","planner","fit211"]);
const families=Object.keys(VETOSAVE_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:2200000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:8192,start:2210000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:256,start:2220000000},
  archive:{families:["double-return"],count:4096,start:2230000000},
};
export function vetoSaveCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown veto save split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadVetoSaveBank(split,reader,digest,indices) {
  const read=async (name,sha)=>{
    const doc=await reader(name,sha);
    if(split==="test"&&name==="test.json")return doc;
    const config=banks[split];
    return expandVetoGuardBank(doc,VETOSAVE_SUITE,split,config,VETOSAVE_REFERENCES,name);
  };
  return loadFleetBank(VETOSAVE_SUITE,banks,split,read,digest,indices);
}
export {fleetTestShard as vetoSaveTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const vetoSaveMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,VETOSAVE_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,VETOSAVE_REFERENCES);

export {absoluteScore,vetoSaveGoals};
export function summarizeVetoSave(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,VETOSAVE_REFERENCES),friday=summarizeFriday(group);
    const scoreboard=Object.fromEntries(["agent",...VETOSAVE_REFERENCES].map(key=>[key,absoluteScore(group,key)]));
    return {...weekly,scoreboard,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,strictFridayParent:friday.comparisons.parent211.perWeek95[0]>0,matchesFridayAlways:friday.comparisons.always.perWeek95[0]>=0,goals:vetoSaveGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=VETOSAVE_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
