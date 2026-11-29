import {loadFleetBank} from "./fleet-bank-loader.js";
import {FRIDAYSERVICE_PATTERNS} from "./fridayservice-markets.js";
import {summarizeFleetGroup} from "./fleetweek-study.js";
import {fridayGuardMetadata,summarizeFriday as fridayStatistics,weeklyGuardTotals} from "./fridayguard-study.js";

export const FRIDAYSERVICE_SUITE="dispatch-fridayservice-v1";
export const FRIDAYSERVICE_SPLITS=Object.freeze(["validation","test","clean","archive"]);
export const FRIDAYSERVICE_REFERENCES=Object.freeze(["rl","always","previous","reopen73","planner","fit211"]);
const families=Object.keys(FRIDAYSERVICE_PATTERNS);
const banks={
  validation:{families:families.slice(0,2),count:128,start:1850000000,starts:[2,4,6],durations:[1,2,3,4,5]},
  test:{families:families.slice(2),count:4096,start:1860000000,starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]},
  clean:{families:families.slice(2),count:512,start:1870000000},
  archive:{families:["double-return"],count:4096,start:1880000000},
};
export function fridayServiceCases(split) {
  if(!Object.hasOwn(banks,split))throw new RangeError("Unknown Friday service split.");
  const {families,count,start,starts,durations}=banks[split];
  return families.flatMap((family,i)=>Array.from({length:count},(_,j)=>({
    family,seed:start+10000*i+j,closure:starts?{starts:[...starts],durations:[...durations]}:null,
  })));
}
export function loadFridayServiceBank(split,reader,digest,indices) {
  return loadFleetBank(FRIDAYSERVICE_SUITE,banks,split,reader,digest,indices);
}
export {fleetTestShard as fridayServiceTestShard} from "./fleet-bank-loader.js";

export {weeklyGuardTotals};
export const fridayServiceMetadata=(ref,entrant)=>fridayGuardMetadata(ref,entrant,FRIDAYSERVICE_REFERENCES);
export const summarizeFriday=rows=>fridayStatistics(rows,FRIDAYSERVICE_REFERENCES);

export function fridayServiceGoals(comparisons,friday) {
  const netAlways=comparisons.always.net95[0]>0,fridayAlways=friday.comparisons.always.perWeek95[0]>=0;
  return {netAlways,fridayAlways,joint:netAlways&&fridayAlways};
}
export function absoluteScore(rows,key) {
  let netCredits=0,fridayAM=0,fridayPM=0;
  for(const row of rows) {
    netCredits+=row[key].net;
    fridayAM+=row.masks[key]&1;fridayPM+=(row.masks[key]>>1)&1;
  }
  const weeks=rows.length,fridayTotal=fridayAM+fridayPM;
  return {weeks,netCredits,meanNet:netCredits/weeks,fridayAM,fridayPM,fridayTotal,fridayPerWeek:fridayTotal/weeks};
}
export function summarizeFridayService(rows) {
  function section(group) {
    const weekly=summarizeFleetGroup(group,FRIDAYSERVICE_REFERENCES),friday=summarizeFriday(group);
    const scoreboard=Object.fromEntries(["agent",...FRIDAYSERVICE_REFERENCES].map(key=>[key,absoluteScore(group,key)]));
    return {...weekly,scoreboard,weeklyTotals:weeklyGuardTotals(weekly.comparisons,group.length),friday,goals:fridayServiceGoals(weekly.comparisons,friday)};
  }
  const byFamily=Object.fromEntries(Array.from(Map.groupBy(rows,r=>r.family),([k,g])=>[k,section(g)]));
  const summary={all:section(rows),byFamily};
  if(Object.keys(byFamily).every(f=>banks.test.families.includes(f))){
    const regime=row=>{const p=FRIDAYSERVICE_PATTERNS[row.family];return p[8]===p[9]?"stable":"turn";};
    summary.byEnding=Object.fromEntries(Array.from(Map.groupBy(rows,regime),([k,g])=>[k,section(g)]));
  }
  return summary;
}
