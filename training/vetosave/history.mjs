// Replay the exact released vetoes that motivated this study only after model lock.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {artifact, hash} from "../fleetweek/score-helpers.mjs";
import {fleetLedger} from "../../docs/lib/fleetweek-study.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {loadVetoKeepBank} from "../../docs/lib/vetokeep-study.js";
import {makeVetoSavePolicy} from "../../docs/lib/vetosave-policy.js";
import {checkpoints, data} from "./checkpoints.mjs";

const mode=process.argv[2];
assert(["--write","--check"].includes(mode));
const dir=new URL("../vetokeep/",data);
const previous=JSON.parse(await readFile(new URL("results.json",dir)));
assert.equal(previous.banks.test,"9c01d2c165e06ad423c6d4d485788974102b4208ef3673ac045adf6294615257");
assert.equal(previous.weightHashes[73],"596e2556903cbeac36d198d2d5adda7d844bf16582554e2e5a25a8dfb4df76df");
const {cases}=await loadVetoKeepBank("test",async(file,digest)=>{
  const b=await readFile(new URL(file,dir));
  assert.equal(hash(b),digest,file);
  return JSON.parse(b);
},previous.banks.test);
const {weights,fits}=await checkpoints();
const eligible=cases.filter(c=>c.rl.actions[8]!==c.parent211.actions[8]);
const served=id=>Number(id.split("|").includes("C"));
const decisions=eligible.map(c=>{
  assert.deepEqual(c.rl,c.always);
  assert.deepEqual(c.parent211.actions.slice(0,8),c.rl.actions.slice(0,8));
  const am=served(c.parent211.actions[8])-served(c.rl.actions[8]);
  const pm=served(c.parent211.actions[9])-served(c.rl.actions[9]);
  const net=c.parent211.ledger.net-c.rl.ledger.net,service=am+pm;
  assert.equal(service,c.parent211.ledger.served-c.rl.ledger.served);
  return {family:c.family,seed:c.seed,netIfRestored:net,fridayIfRestored:service,
    kind:service>0?"helpful":service<0?"catch":"neutral",am,pm,parent:c.parent211.actions[8],keep73:c.rl.actions[8],
    parentAfternoon:c.parent211.actions[9],keep73Afternoon:c.rl.actions[9]};
});
const count=kind=>decisions.filter(c=>c.kind===kind).length;
const helpful=count("helpful"),catches=count("catch"),neutral=count("neutral");
const prior=previous.splits.test.fits.find(f=>f.seed===73).inherited.released;
assert.deepEqual([cases.length,eligible.length,helpful,catches,neutral],[131072,48,17,14,17]);
assert.deepEqual([prior.weeks,prior.serviceGains,prior.serviceLosses],[eligible.length,helpful,catches]);
function replay(model,options){
  const restoredIds=[],totals={helpfulRestored:0,catchesLost:0,neutralRestored:0,creditDeltaVsKeep:0,fridayDeltaVsKeep:0};
  for(const [i,c] of eligible.entries()){
    const week=createClosureWeek(c),policy=makeVetoSavePolicy(model,weights,options),d=decisions[i];
    let path=c.rl;
    while(!week.done){
      const obs=week.observe(),id=policy(obs,week.legalActions());
      if(obs.epoch===8&&id===d.parent){
        path=c.parent211;restoredIds.push(c.seed);
        totals[d.kind==="helpful"?"helpfulRestored":d.kind==="catch"?"catchesLost":"neutralRestored"]++;
        totals.creditDeltaVsKeep+=d.netIfRestored;totals.fridayDeltaVsKeep+=d.fridayIfRestored;
      }
      assert.equal(id,path.actions[obs.epoch]);
      week.step(id);
    }
    assert.deepEqual(fleetLedger(week.ledger),path.ledger);
  }
  return {seed:model.seed,restored:restoredIds.length,...totals,helpfulLeft:helpful-totals.helpfulRestored,
    catchesRetained:catches-totals.catchesLost,restoredIds};
}
const report={edition:"vetokeep-v1.0.0",split:"test",weeks:cases.length,bank:previous.banks.test,
  keep73Sha256:previous.weightHashes[73],eligible:eligible.length,helpful,catches,neutral,decisions,
  fits:fits.map(({model})=>replay(model,{})),activeFits:fits.map(({model})=>replay(model,{active:true}))};
await artifact(data,mode,"history.json",report);
console.log("Prior bank:",report.fits.map(({restoredIds,...s})=>s));
