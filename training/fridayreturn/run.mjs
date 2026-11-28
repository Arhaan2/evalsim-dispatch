import assert from "node:assert/strict";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {fridayGuardProposal,decideFridayGuard} from "../../docs/lib/fridayguard-policy.js";
import {fridayReturnProposal,decideFridayReturn} from "../../docs/lib/fridayreturn-policy.js";
import {FRIDAYRETURN_SUITE,FRIDAYRETURN_SPLITS,FRIDAYRETURN_REFERENCES as refs,fridayReturnCases,
  fridayReturnMetadata,fridayReturnTestShard,fridayReturnGoals,weeklyGuardTotals,summarizeFriday,summarizeFridayReturn} from "../../docs/lib/fridayreturn-study.js";
import {DECISION_MS,fleetLedger,pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {artifact} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data,fitSeeds} from "./checkpoints.mjs";
import {returnEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const {weights,hashes,fits}=await checkpoints();
const results={suite:FRIDAYRETURN_SUITE,primarySeed:fitSeeds[0],fitSeeds,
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
      if(!cache.has(key)){
        const frame=closureFrame(o),proposal=fridayReturnProposal(frame,menu,weights);
        const oldGuard=o.incident.status==="warning"?decideFridayGuard(fridayGuardProposal(frame,menu,weights),weights.guard73):proposal.parentId;
        cache.set(key,{proposal,oldGuard});
      }
      const {proposal,oldGuard}=cache.get(key);
      const id=choose(proposal,o,oldGuard);
      assert(performance.now()-start<=DECISION_MS,"Decision exceeded the one-second limit.");
      if(o.epoch>=8)fridayNet.push(menu.find(a=>a.id===id).net);
      world.step(id);actions.push(id);
    }
    return {actions,ledger:fleetLedger(world.ledger),fridayNet};
  }
  const previous=rollout((p,o)=>{
    if(o.epoch===8)fridayStatus=o.incident.status;
    if(o.incident.status==="warning"){assert.equal(warningEpoch,null);warningEpoch=o.epoch;}
    if(o.incident.status==="closed"){duration++;closedAtEnd=o.epoch===9;}
    return p.fit101Id;
  });
  const paths=fits.map(f=>rollout(p=>decideFridayReturn(p,f.model)));
  const row={...config,warningEpoch,duration,closedAtEnd,fridayStatus,rl:paths[0],previous,
    guard73:rollout((_p,_o,guard)=>guard),
    fit211:rollout(p=>p.fit211Id),frozen73:rollout(p=>p.parentId),planner:rollout(p=>p.plannerId)};
  return {row,paths};
}
async function storeBank(split,cases) {
  const bank=rows=>({suite:FRIDAYRETURN_SUITE,split,cases:rows});
  if(split!=="test")return artifact(data,mode,split+".json",bank(cases));
  const shards=[];
  for(const [family,rows] of Map.groupBy(cases,r=>r.family)) {
    const file=fridayReturnTestShard(shards.length);
    shards.push({family,file,weeks:rows.length,sha256:await artifact(data,mode,file,bank(rows))});
  }
  return artifact(data,mode,"test.json",{suite:FRIDAYRETURN_SUITE,split,shards});
}

for(const split of FRIDAYRETURN_SPLITS) {
  const cases=[],paths=fits.map(()=>[]);
  for(const config of fridayReturnCases(split)) {
    const result=score(config);cases.push(result.row);
    for(const [i,p] of result.paths.entries())paths[i].push(p);
  }
  function observations(i) {
    return cases.map((c,j)=>({family:c.family,agent:paths[i][j].ledger,...fridayReturnMetadata(c,paths[i][j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
  }
  const primary=observations(0),summary=summarizeFridayReturn(primary);
  const table=fits.map((f,i)=>{
    const rows=i===0?primary:observations(i);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows);
    const evidence=returnEvidence(cases,paths[i]);
    const {prevented,introduced,surrendered,newGains}=evidence.lossAccounting;
    assert.equal(friday.comparisons.previous.saved,prevented+newGains);
    assert.equal(friday.comparisons.previous.lost,introduced+surrendered);
    return {seed:f.seed,net:rows.reduce((s,r)=>s+r.agent.net,0)/rows.length,
      onTime:10*rows.reduce((s,r)=>s+r.agent.served,0)/rows.length,
      comparisons,weeklyTotals:weeklyGuardTotals(comparisons,rows.length),friday,goals:fridayReturnGoals(comparisons,friday),...evidence};
  });
  results.banks[split]=await storeBank(split,cases);
  results.splits[split]={summary,fits:table,closedAtEnd:cases.filter(r=>r.closedAtEnd).length};
  console.log("Scored",split,cases.length,"weeks,",table[0].decisions.changedFridayActions,"changed Friday morning dispatches.");
}
results.goals=results.splits.test.summary.all.goals;
await artifact(data,mode,"results.json",results);
