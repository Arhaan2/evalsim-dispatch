import assert from "node:assert/strict";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {fridayMask,summarizeFriday as fridayComparison} from "../../docs/lib/fridayguard-study.js";
import {reopenSwitchProposal,decideReopenSwitch} from "../../docs/lib/reopenswitch-policy.js";
import {REOPENSWITCH_SUITE,REOPENSWITCH_SPLITS,REOPENSWITCH_REFERENCES as refs,reopenSwitchCases,
  reopenSwitchMetadata,reopenSwitchTestShard,reopenSwitchGoals,weeklyGuardTotals,summarizeFriday,summarizeReopenSwitch} from "../../docs/lib/reopenswitch-study.js";
import {DECISION_MS,fleetLedger,pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {artifact} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data,fitSeeds} from "./checkpoints.mjs";
import {switchEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const {weights,hashes,fits}=await checkpoints();
const results={suite:REOPENSWITCH_SUITE,primarySeed:fitSeeds[0],fitSeeds,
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
      if(!cache.has(key))cache.set(key,reopenSwitchProposal(closureFrame(o),menu,weights));
      const id=choose(cache.get(key),o);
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
  const paths=fits.map(f=>rollout(p=>decideReopenSwitch(p,f.model)));
  const priors=fits.map(f=>rollout(p=>decideReopenSwitch(p,f.model,{plannerBeliefs:true})));
  const row={...config,warningEpoch,duration,closedAtEnd,fridayStatus,rl:paths[0],previous,
    always:rollout(p=>p.challengerId),return73:rollout(p=>p.return73Id),
    fit211:rollout(p=>p.fit211Id),planner:rollout(p=>p.plannerId)};
  return {row,paths,priors};
}
async function storeBank(split,cases) {
  const bank=rows=>({suite:REOPENSWITCH_SUITE,split,cases:rows});
  if(split!=="test")return artifact(data,mode,split+".json",bank(cases));
  const shards=[];
  for(const [family,rows] of Map.groupBy(cases,r=>r.family)) {
    const file=reopenSwitchTestShard(shards.length);
    shards.push({family,file,weeks:rows.length,sha256:await artifact(data,mode,file,bank(rows))});
  }
  return artifact(data,mode,"test.json",{suite:REOPENSWITCH_SUITE,split,shards});
}

function comparePaths(cases,agent,other) {
  const rows=cases.map((c,i)=>({family:c.family,agent:agent[i].ledger,other:other[i].ledger,
    masks:{agent:fridayMask(agent[i].actions),other:fridayMask(other[i].actions)}}));
  const comparison=pairedFleetComparison(rows,"other"),friday=fridayComparison(rows,["other"]).comparisons.other;
  const {netCredits,netDeliveries}=weeklyGuardTotals({other:comparison},rows.length).other;
  return {comparison,friday,netCredits,netDeliveries};
}
for(const split of REOPENSWITCH_SPLITS) {
  const cases=[],paths=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const config of reopenSwitchCases(split)) {
    const result=score(config);cases.push(result.row);
    for(const [i,p] of result.paths.entries()){paths[i].push(p);priors[i].push(result.priors[i]);}
  }
  function observations(i) {
    return cases.map((c,j)=>({family:c.family,agent:paths[i][j].ledger,...reopenSwitchMetadata(c,paths[i][j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
  }
  const primary=observations(0),summary=summarizeReopenSwitch(primary);
  const table=fits.map((f,i)=>{
    const rows=i===0?primary:observations(i);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows);
    const evidence=switchEvidence(cases,paths[i]);
    const matchedPrior={trainedVsPrior:comparePaths(cases,paths[i],priors[i]),
      priorVsPrevious:comparePaths(cases,priors[i],cases.map(c=>c.previous)),
      changedVsPrior:paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length};
    assert.equal(friday.comparisons.previous.saved,evidence.opportunities.taken.saved);
    assert.equal(friday.comparisons.previous.lost,evidence.opportunities.taken.lost);
    assert.equal(evidence.opportunities.taken.netCredits,Math.round(comparisons.previous.net*rows.length));
    return {seed:f.seed,net:rows.reduce((s,r)=>s+r.agent.net,0)/rows.length,
      onTime:10*rows.reduce((s,r)=>s+r.agent.served,0)/rows.length,
      comparisons,weeklyTotals:weeklyGuardTotals(comparisons,rows.length),friday,goals:reopenSwitchGoals(comparisons,friday),matchedPrior,...evidence};
  });
  const baselineVsPlanner={};
  for(const k of ["previous","fit211","always","return73"])
    baselineVsPlanner[k]=comparePaths(cases,cases.map(c=>c[k]),cases.map(c=>c.planner));
  results.banks[split]=await storeBank(split,cases);
  results.splits[split]={summary,fits:table,baselineVsPlanner,closedAtEnd:cases.filter(r=>r.closedAtEnd).length};
  console.log("Scored",split,cases.length,"weeks,",table[0].decisions.taken,"accepted reopened proposals.");
}
results.goals=results.splits.test.summary.all.goals;
await artifact(data,mode,"results.json",results);
