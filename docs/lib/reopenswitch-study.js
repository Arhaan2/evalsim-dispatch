import {loadFleetBank} from "./fleet-bank-loader.js";
import {REOPENSWITCH_PATTERNS} from "./reopenswitch-markets.js";
import {fridayReturnGoals as reopenSwitchGoals} from "./fridayreturn-study.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const REOPENSWITCH_SUITE="dispatch-reopenswitch-v1";
export const REOPENSWITCH_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const REOPENSWITCH_REFERENCES=Object.freeze(["rl","previous","fit211","planner","always","return73"]);
const families=Object.keys(REOPENSWITCH_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:1750000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:4096,start:1760000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:512,start:1770000000},
  archive:{families:["double-return"],count:4096,start:1780000000},
};
export function reopenSwitchCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown reopened-depot split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadReopenSwitchBank(split,reader,digest,indices) {
  return loadFleetBank(REOPENSWITCH_SUITE,banks,split,reader,digest,indices);
}
export {fleetTestShard as reopenSwitchTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const reopenSwitchMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,REOPENSWITCH_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,REOPENSWITCH_REFERENCES);

export {reopenSwitchGoals};
export function summarizeReopenSwitch(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,REOPENSWITCH_REFERENCES),friday=summarizeFriday(group);
    return {...weekly,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,goals:reopenSwitchGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=REOPENSWITCH_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
