import assert from "node:assert/strict";
import {packVetoGuardBank} from "../../docs/lib/vetoguard-codec.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {fridayMask,summarizeFriday as fridayComparison} from "../../docs/lib/fridayguard-study.js";
import {vetoGuardProposal,decideVetoGuard} from "../../docs/lib/vetoguard-policy.js";
import {VETOGUARD_SUITE,VETOGUARD_SPLITS,VETOGUARD_REFERENCES as refs,vetoGuardCases,
  absoluteScore,vetoGuardMetadata,vetoGuardTestShard,vetoGuardGoals,weeklyGuardTotals,summarizeFriday,summarizeVetoGuard} from "../../docs/lib/vetoguard-study.js";
import {DECISION_MS,fleetLedger,pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {artifact} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data,fitSeeds} from "./checkpoints.mjs";
import {inheritedEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const {weights,hashes,fits}=await checkpoints();
const results={suite:VETOGUARD_SUITE,primarySeed:fitSeeds[0],fitSeeds,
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
      if(!cache.has(key))cache.set(key,vetoGuardProposal(closureFrame(o),menu,weights));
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
  const paths=fits.map(f=>select(decideVetoGuard(friday,f.model)));
  const priors=fits.map(f=>select(decideVetoGuard(friday,f.model,{priorOnly:true})));
  const row={...config,warningEpoch,duration,closedAtEnd,fridayStatus,rl:paths[0],previous,parent211,always,
    reopen73:friday.reopen73Id===always.actions[8]?always:previous,
    fit211:rollout(p=>p.fit211Id),planner:rollout(p=>p.plannerId)};
  assert.equal(row.reopen73.actions[8],friday.reopen73Id);
  return {row,paths,priors};
}
async function storeBank(split,cases) {
  const bank=rows=>packVetoGuardBank(VETOGUARD_SUITE,split,rows,refs);
  if(split!=="test")return artifact(data,mode,split+".json",bank(cases));
  const shards=[];
  for(const [family,rows] of Map.groupBy(cases,r=>r.family)) {
    const file=vetoGuardTestShard(shards.length);
    shards.push({family,file,weeks:rows.length,sha256:await artifact(data,mode,file,bank(rows))});
  }
  return artifact(data,mode,"test.json",{suite:VETOGUARD_SUITE,split,shards});
}

function comparePaths(cases,agent,other) {
  const rows=cases.map((c,i)=>({family:c.family,agent:agent[i].ledger,other:other[i].ledger,
    masks:{agent:fridayMask(agent[i].actions),other:fridayMask(other[i].actions)}}));
  const comparison=pairedFleetComparison(rows,"other"),friday=fridayComparison(rows,["other"]).comparisons.other;
  const {netCredits,netDeliveries}=weeklyGuardTotals({other:comparison},rows.length).other;
  return {comparison,friday,netCredits,netDeliveries};
}
for(const split of VETOGUARD_SPLITS) {
  const cases=[],paths=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const config of vetoGuardCases(split)) {
    const result=score(config);cases.push(result.row);
    for(const [i,p] of result.paths.entries()){paths[i].push(p);priors[i].push(result.priors[i]);}
  }
  function observations(i) {
    return cases.map((c,j)=>({family:c.family,agent:paths[i][j].ledger,...vetoGuardMetadata(c,paths[i][j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
  }
  const primary=observations(0),summary=summarizeVetoGuard(primary);
  const table=fits.map((f,i)=>{
    const rows=i===0?primary:observations(i);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows);
    const evidence=inheritedEvidence(cases,paths[i]);
    const matchedPrior={trainedVsPrior:comparePaths(cases,paths[i],priors[i]),
      priorVsParent:comparePaths(cases,priors[i],cases.map(c=>c.parent211)),
      priorVsAlways:comparePaths(cases,priors[i],cases.map(c=>c.always)),
      changedVsPrior:paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length};
    assert.equal(friday.comparisons.always.saved,evidence.inherited.kept.saved);
    assert.equal(friday.comparisons.always.lost,evidence.inherited.kept.lost);
    assert.equal(evidence.inherited.kept.netCredits,Math.round(comparisons.always.net*rows.length));
    assert.equal(friday.comparisons.parent211.saved,evidence.inherited.released.lost);
    assert.equal(friday.comparisons.parent211.lost,evidence.inherited.released.saved);
    return {seed:f.seed,absolute:absoluteScore(rows,"agent"),net:rows.reduce((s,r)=>s+r.agent.net,0)/rows.length,
      onTime:10*rows.reduce((s,r)=>s+r.agent.served,0)/rows.length,
      comparisons,weeklyTotals:weeklyGuardTotals(comparisons,rows.length),friday,goals:vetoGuardGoals(comparisons,friday),matchedPrior,...evidence};
  });
  const baselineVsPlanner={};
  for(const k of ["previous","fit211","always","parent211","reopen73"])
    baselineVsPlanner[k]=comparePaths(cases,cases.map(c=>c[k]),cases.map(c=>c.planner));
  results.banks[split]=await storeBank(split,cases);
  results.splits[split]={summary,fits:table,baselineVsPlanner,parentVsAlways:comparePaths(cases,cases.map(c=>c.parent211),cases.map(c=>c.always)),closedAtEnd:cases.filter(r=>r.closedAtEnd).length};
  console.log("Scored",split,cases.length,"weeks,",table[0].decisions.released,"inherited vetoes released.");
}
results.goals=results.splits.test.summary.all.goals;
await artifact(data,mode,"results.json",results);
