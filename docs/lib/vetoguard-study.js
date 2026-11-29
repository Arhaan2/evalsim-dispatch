import {expandVetoGuardBank} from "./vetoguard-codec.js";
import {absoluteScore,fridayServiceGoals as vetoGuardGoals} from "./fridayservice-study.js";
import {loadFleetBank} from "./fleet-bank-loader.js";
import {VETOGUARD_PATTERNS} from "./vetoguard-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const VETOGUARD_SUITE="dispatch-vetoguard-v1";
export const VETOGUARD_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const VETOGUARD_REFERENCES=Object.freeze(["rl","always","parent211","previous","reopen73","planner","fit211"]);
const families=Object.keys(VETOGUARD_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:1950000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:4096,start:1960000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:256,start:1970000000},
  archive:{families:["double-return"],count:4096,start:1980000000},
};
export function vetoGuardCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown veto guard split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadVetoGuardBank(split,reader,digest,indices) {
  const read=async (name,sha)=>{
    const doc=await reader(name,sha);
    if(split==="test"&&name==="test.json")return doc;
    const config=banks[split];
    return expandVetoGuardBank(doc,VETOGUARD_SUITE,split,config,VETOGUARD_REFERENCES,name);
  };
  return loadFleetBank(VETOGUARD_SUITE,banks,split,read,digest,indices);
}
export {fleetTestShard as vetoGuardTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const vetoGuardMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,VETOGUARD_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,VETOGUARD_REFERENCES);

export {vetoGuardGoals,absoluteScore};
export function summarizeVetoGuard(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,VETOGUARD_REFERENCES),friday=summarizeFriday(group);
    const scoreboard=Object.fromEntries(["agent",...VETOGUARD_REFERENCES].map(key=>[key,absoluteScore(group,key)]));
    return {...weekly,scoreboard,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,goals:vetoGuardGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=VETOGUARD_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
