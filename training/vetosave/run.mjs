import assert from "node:assert/strict";
import {packVetoGuardBank} from "../../docs/lib/vetoguard-codec.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {comparePaths} from "../fleetweek/compare-friday-paths.mjs";
import {vetoSaveProposal,decideVetoSave} from "../../docs/lib/vetosave-policy.js";
import {VETOSAVE_SUITE,VETOSAVE_SPLITS,VETOSAVE_REFERENCES as refs,vetoSaveCases,
  absoluteScore,vetoSaveMetadata,vetoSaveTestShard,vetoSaveGoals,weeklyGuardTotals,summarizeFriday,summarizeVetoSave} from "../../docs/lib/vetosave-study.js";
import {DECISION_MS,fleetLedger,pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {artifact} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data,fitSeeds} from "./checkpoints.mjs";
import {vetoSaveEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const {weights,hashes,fits}=await checkpoints();
const entrants=[false,true].flatMap(active=>fits.map(f=>({...f,active})));
const results={suite:VETOSAVE_SUITE,primarySeed:fitSeeds[0],fitSeeds,
  weightHashes:Object.fromEntries(fits.map(f=>[f.seed,f.sha])),...hashes,banks:{},splits:{}};

function score(config) {
  const cache=new Map();
  let warningEpoch=null,duration=0,closedAtEnd=false,fridayStatus=null;
  function rollout(choose) {
    const world=createClosureWeek(config),actions=[],fridayNet=[];
    while(!world.done) {
      const o=world.observe(),key=9*o.epoch+3*o.positions[0]+o.positions[1];
      const start=performance.now();
      const menu=world.legalActions();
      if(!cache.has(key))cache.set(key,vetoSaveProposal(closureFrame(o),menu,weights));
      const id=choose(cache.get(key),o);
      assert(performance.now()-start<=DECISION_MS,"Decision exceeded the one-second limit.");
      if(o.epoch>=8)fridayNet.push(menu.find(a=>a.id===id).net);
      world.step(id);actions.push(id);
    }
    return {actions,ledger:fleetLedger(world.ledger),fridayNet};
  }
  let friday;
  const previous=rollout((p,o)=>{
    if(o.epoch===8){fridayStatus=o.incident.status;friday=p;}
    if(o.incident.status==="warning"){assert.equal(warningEpoch,null);warningEpoch=o.epoch;}
    if(o.incident.status==="closed"){duration++;closedAtEnd=o.epoch===9;}
    return p.fit101Id;
  });
  // Only Friday AM may differ. All policies share the prefix and the same Friday PM operator.
  const always=friday.alwaysId===friday.defaultId?previous:rollout(p=>p.alwaysId);
  assert.equal(friday.fit101Id,friday.defaultId);
  const parent211=friday.parent211Id===friday.alwaysId?always:previous;
  assert.equal(parent211.actions[8],friday.parent211Id);
  function select(id){
    if(id===parent211.actions[8])return parent211;
    assert.equal(id,always.actions[8]);return always;
  }
  function candidate(f,priorOnly) {
    const start=performance.now(),id=decideVetoSave(friday,f.model,{active:f.active,priorOnly});
    assert(performance.now()-start<=DECISION_MS);
    if(!friday.reversal)assert.equal(id,friday.keep73Id);
    return select(id);
  }
  const paths=entrants.map(f=>candidate(f,false)),priors=entrants.map(f=>candidate(f,true));
  const row={...config,warningEpoch,duration,closedAtEnd,fridayStatus,zeroCatch:friday.zeroCatch,rl:paths[0],previous,parent211,always,keep73:select(friday.keep73Id),guard73:select(friday.guard73Id),
    reopen73:friday.reopen73Id===always.actions[8]?always:previous,
    fit211:rollout(p=>p.fit211Id),planner:rollout(p=>p.plannerId)};
  assert.equal(row.reopen73.actions[8],friday.reopen73Id);
  return {row,paths,priors};
}
async function storeBank(split,cases) {
  const bank=rows=>packVetoGuardBank(VETOSAVE_SUITE,split,rows,refs);
  if(split!=="test")return artifact(data,mode,split+".json",bank(cases));
  const shards=[];
  for(const [family,rows] of Map.groupBy(cases,r=>r.family)) {
    const file=vetoSaveTestShard(shards.length);
    shards.push({family,file,weeks:rows.length,sha256:await artifact(data,mode,file,bank(rows))});
  }
  return artifact(data,mode,"test.json",{suite:VETOSAVE_SUITE,split,shards});
}

for(const split of VETOSAVE_SPLITS) {
  const cases=[],paths=entrants.map(()=>[]),priors=entrants.map(()=>[]);
  for(const config of vetoSaveCases(split)) {
    const result=score(config);cases.push(result.row);
    for(const [i,p] of result.paths.entries()){paths[i].push(p);priors[i].push(result.priors[i]);}
  }
  function observations(i) {
    return cases.map((c,j)=>({family:c.family,agent:paths[i][j].ledger,...vetoSaveMetadata(c,paths[i][j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
  }
  const primary=observations(0),summary=summarizeVetoSave(primary);
  const routes=Object.fromEntries(refs.map(key=>[key,cases.map(c=>c[key])]));
  // Strict and active settings sometimes make identical decisions. Reuse only
  // exact full-path matches, including counterfactual routes of matched controls.
  const same=(left,right)=>left.every((path,j)=>path===right[j]);
  const populations=[],pairs=new Map(),outcomes=new Map();
  function indexOf(pop){
    const found=populations.findIndex(existing=>same(existing,pop));
    if(found!==-1)return found;
    return populations.push(pop)-1;
  }
  function contrast(left,right){
    const index=indexOf(left)+"/"+indexOf(right);
    if(!pairs.has(index))pairs.set(index,comparePaths(cases,left,right));
    return pairs.get(index);
  }
  function metrics(i){
    const index=indexOf(paths[i]);
    if(outcomes.has(index))return outcomes.get(index);
    const rows=i===0?primary:observations(i);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows),evidence=vetoSaveEvidence(cases,paths[i]);
    assert.equal(friday.comparisons.keep73.saved,evidence.restoration.restored.saved);
    assert.equal(friday.comparisons.keep73.lost,evidence.restoration.restored.lost);
    assert.equal(evidence.restoration.restored.netCredits,Math.round(comparisons.keep73.net*rows.length));
    const result={absolute:absoluteScore(rows,"agent"),net:rows.reduce((s,r)=>s+r.agent.net,0)/rows.length,
      onTime:10*rows.reduce((s,r)=>s+r.agent.served,0)/rows.length,comparisons,weeklyTotals:weeklyGuardTotals(comparisons,rows.length),
      friday,strictFridayParent:friday.comparisons.parent211.perWeek95[0]>0,matchesFridayAlways:friday.comparisons.always.perWeek95[0]>=0,
      goals:vetoSaveGoals(comparisons,friday),...evidence};
    outcomes.set(index,result);return result;
  }
  const table=entrants.map((f,i)=>({seed:f.seed,arm:f.active?"active":"strict",...metrics(i),matchedPrior:{
    trainedVsPrior:contrast(paths[i],priors[i]),priorVsParent:contrast(priors[i],routes.parent211),
    priorVsAlways:contrast(priors[i],routes.always),priorVsKeep:contrast(priors[i],routes.keep73),
    changedVsPrior:paths[i].filter((path,j)=>path.actions[8]!==priors[i][j].actions[8]).length}}));
  for(const [i] of fits.entries())table[i+fits.length].vsStrict=contrast(paths[i+fits.length],paths[i]);
  const baselineVsPlanner={};
  for(const key of ["previous","fit211","always","parent211","keep73","guard73","reopen73"])
    baselineVsPlanner[key]=contrast(routes[key],routes.planner);
  results.banks[split]=await storeBank(split,cases);
  results.splits[split]={summary,fits:table.slice(0,fits.length),activeFits:table.slice(fits.length),baselineVsPlanner,
    keep73VsAlways:contrast(routes.keep73,routes.always),keep73VsParent:contrast(routes.keep73,routes.parent211),
    parentVsAlways:contrast(routes.parent211,routes.always),closedAtEnd:cases.filter(r=>r.closedAtEnd).length};
  console.log("Scored",split,cases.length,"weeks,",table[0].restoration.restored.weeks,"previous reversals restored, primary.");
}
results.goals=results.splits.test.summary.all.goals;
await artifact(data,mode,"results.json",results);
