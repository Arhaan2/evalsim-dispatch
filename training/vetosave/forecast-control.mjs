// Descriptive case-level replay of the already registered matched-forecast contrast.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {fleetLedger} from "../../docs/lib/fleetweek-study.js";
import {loadVetoSaveBank,VETOSAVE_SUITE} from "../../docs/lib/vetosave-study.js";
import {makeVetoSavePolicy} from "../../docs/lib/vetosave-policy.js";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";

const mode=process.argv[2];
assert(["--write","--check"].includes(mode),"Use --write or --check.");
const release=JSON.parse(await readFile(new URL("results.json",data)));
const fresh=release.splits.test,bankHash=release.banks.test;
const {cases}=await loadVetoSaveBank("test",async(file,digest)=>{
  const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest);return JSON.parse(bytes);
},bankHash);
const {weights,fits}=await checkpoints(),opportunities=[];
const signed=id=>Number(id.split("|").includes("C"));
for(const c of cases){
  if(c.keep73.actions[8]===c.parent211.actions[8])continue;
  assert.deepEqual(c.keep73,c.always);assert.deepEqual(c.keep73.actions.slice(0,8),c.parent211.actions.slice(0,8));
  const change=t=>signed(c.parent211.actions[t])-signed(c.keep73.actions[t]);
  const am=change(8),pm=change(9),netCredits=c.parent211.ledger.net-c.keep73.ledger.net;
  opportunities.push({c,payoff:{family:c.family,seed:c.seed,am,pm,netCredits}});
}
const helpful=opportunities.filter(({payoff:p})=>p.am+p.pm>0).length;
const catches=opportunities.filter(({payoff:p})=>p.am+p.pm<0).length;

function replay(model,options){
  const decide=makeVetoSavePolicy(model,weights,options),identities=[];
  for(const {c,payoff} of opportunities){
    const week=createClosureWeek(c);let path=c.keep73;
    while(!week.done){
      const obs=week.observe(),id=decide(obs,week.legalActions());
      if(obs.epoch===8&&id===c.parent211.actions[8]){path=c.parent211;identities.push(payoff);}
      assert.equal(id,path.actions[obs.epoch]);week.step(id);
    }
    assert.deepEqual(fleetLedger(week.ledger),path.ledger);
  }
  const friday=p=>p.am+p.pm,helpfulRestored=identities.filter(p=>friday(p)>0).length;
  const catchesLost=identities.filter(p=>friday(p)<0).length;
  return {restored:identities.length,helpfulRestored,catchesLost,catchesPreserved:catches-catchesLost,
    netCredits:identities.reduce((s,p)=>s+p.netCredits,0),fridayDeliveries:identities.reduce((s,p)=>s+friday(p),0),identities};
}
const report={suite:VETOSAVE_SUITE,split:"test",bankHash,weightHashes:release.weightHashes,weeks:cases.length,
  eligible:opportunities.length,helpful,catches,fits:[]};
for(const {model,seed,sha} of fits){
  assert.equal(sha,release.weightHashes[seed]);const entry={seed};
  for(const active of [false,true]){
    const registered=(active?fresh.activeFits:fresh.fits).find(f=>f.seed===seed);
    const learned=replay(model,{active}),prior=replay(model,{active,priorOnly:true});
    const control=registered.matchedPrior.priorVsKeep,mechanism=registered.mechanism;
    assert.deepEqual([opportunities.length,helpful,catches],[registered.restoration.eligible.weeks,mechanism.helpfulAvailable,mechanism.catchesAvailable]);
    assert.deepEqual(learned.identities.map(p=>p.seed),registered.restoration.restored.identities.map(p=>p.seed));
    assert.deepEqual([learned.helpfulRestored,learned.catchesLost],[mechanism.helpfulRestored,mechanism.catchesLost]);
    assert.deepEqual([learned.netCredits,learned.fridayDeliveries],[registered.weeklyTotals.keep73.netCredits,registered.friday.comparisons.keep73.net]);
    assert.deepEqual([prior.netCredits,prior.fridayDeliveries],[control.netCredits,control.friday.net]);
    assert.deepEqual([learned.netCredits-prior.netCredits,learned.fridayDeliveries-prior.fridayDeliveries],
      [registered.matchedPrior.trainedVsPrior.netCredits,registered.matchedPrior.trainedVsPrior.friday.net]);
    const changed=new Set([...learned.identities,...prior.identities].map(p=>p.seed));
    const overlap=learned.identities.filter(a=>prior.identities.some(b=>b.seed===a.seed)).length;
    assert.equal(changed.size-overlap,registered.matchedPrior.changedVsPrior);
    entry[active?"active":"strict"]={learned,prior};
  }
  report.fits.push(entry);
}
await artifact(data,mode,"forecast-control.json",report);
console.log("Verified",opportunities.length,"eligible reversals for both forecast sources, both policies and all three fits.");
