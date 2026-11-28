import {loadFleetBank} from "./fleet-bank-loader.js";
import {FRIDAYRETURN_PATTERNS} from "./fridayreturn-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const FRIDAYRETURN_SUITE="dispatch-fridayreturn-v1";
export const FRIDAYRETURN_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const FRIDAYRETURN_REFERENCES=Object.freeze(["rl","previous","fit211","frozen73","planner","guard73"]);
const families=Object.keys(FRIDAYRETURN_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:1550000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:4096,start:1560000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:512,start:1570000000},
  archive:{families:["double-return"],count:4096,start:1580000000},
};
export function fridayReturnCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown Friday return split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadFridayReturnBank(split,reader,digest,indices) {
  return loadFleetBank(FRIDAYRETURN_SUITE,banks,split,reader,digest,indices);
}
export {fleetTestShard as fridayReturnTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const fridayReturnMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,FRIDAYRETURN_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,FRIDAYRETURN_REFERENCES);

export function fridayReturnGoals(comparisons,friday) {
  const goals={fridayFit211:friday.comparisons.fit211.perWeek95[0]>0,
    profitPlanner:comparisons.planner.net95[0]>0,retainDeliveries101:comparisons.previous.service95[0]>=0,
    retainProfit101:comparisons.previous.net95[0]>=0};
  return {...goals,joint:Object.values(goals).every(Boolean)};
}
export function summarizeFridayReturn(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,FRIDAYRETURN_REFERENCES),friday=summarizeFriday(group);
    return {...weekly,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,goals:fridayReturnGoals(weekly.comparisons,friday)};
  }
  return {all:section(rows),byFamily:Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]))};
}
