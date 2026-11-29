// Retrospective replay on the released VetoSave bank, opened after checkpoint lock.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";
import {fleetLedger} from "../../docs/lib/fleetweek-study.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {loadVetoSaveBank} from "../../docs/lib/vetosave-study.js";
import {makeVetoSavePolicy} from "../../docs/lib/vetosave-policy.js";
import {makeForecastDefaultPolicy} from "../../docs/lib/forecastdefault-policy.js";
import {checkpoints,data} from "./checkpoints.mjs";

const mode=process.argv[2];
assert(["--write","--check"].includes(mode));
const previous=new URL("../vetosave/",data);
const bankHash="4db3ad9128ab693da1c2b2a867b04599aec6d889cdb904cd479836bb9c7bafe3";
const previousTrial=JSON.parse(await readFile(new URL("forecast-control.json",previous)));
assert.equal(previousTrial.bankHash,bankHash);
const original=previousTrial.fits.find(f=>f.seed===73).active.prior;
const {cases}=await loadVetoSaveBank("test",async(file,digest)=>{
  const bytes=await readFile(new URL(file,previous));
  assert.equal(hash(bytes),digest);
  return JSON.parse(bytes);
},bankHash);
const {weights,fits}=await checkpoints();
const defaultPolicy=makeVetoSavePolicy(weights.save73,weights,{active:true,priorOnly:true});
const served=id=>Number(id.split("|").includes("C"));
function replay(c,policy){
  const week=createClosureWeek(c);
  let path=c.parent211;
  while(!week.done){
    const obs=week.observe(),id=policy(obs,week.legalActions());
    if(obs.epoch===8&&id===c.always.actions[8])path=c.always;
    assert.equal(id,path.actions[obs.epoch]);week.step(id);
  }
  assert.deepEqual(fleetLedger(week.ledger),path.ledger);
  return path;
}
const parentVetoes=cases.filter(c=>c.parent211.actions[8]!==c.always.actions[8]);
const eligible=parentVetoes.map(c=>{
  const forecast=replay(c,defaultPolicy);
  const netAM=served(c.parent211.actions[8])-served(c.always.actions[8]);
  const netPM=served(c.parent211.actions[9])-served(c.always.actions[9]);
  const difference=netAM+netPM;
  const helpfulRestore=difference>0&&forecast===c.parent211&&c.keep73.actions[8]===c.always.actions[8];
  const caught=difference<0&&forecast===c.always;
  return {c,forecast,helpfulRestore,caught};
});
const historicCatches=eligible.filter(r=>r.caught).length;
const helpfulRestores=eligible.filter(r=>r.helpfulRestore).length;
assert.deepEqual([cases.length,eligible.length,historicCatches,helpfulRestores],[131072,195,13,3]);
assert.deepEqual(eligible.filter(r=>r.helpfulRestore).map(r=>r.c.seed),
  original.identities.filter(i=>i.am+i.pm>0).map(i=>i.seed));
function examine(model,options={}){
  const policy=makeForecastDefaultPolicy(model,weights,options);
  let catchesKept=0,helpfulRestoresKept=0,creditsVsForecast=0,fridayVsForecast=0;
  const overrides=[];
  for(const {c,forecast,helpfulRestore,caught} of eligible){
    const chosen=replay(c,policy);
    if(chosen===forecast){
      catchesKept+=Number(caught);helpfulRestoresKept+=Number(helpfulRestore);
      continue;
    }
    const am=served(chosen.actions[8])-served(forecast.actions[8]);
    const pm=served(chosen.actions[9])-served(forecast.actions[9]);
    const credits=chosen.ledger.net-forecast.ledger.net;
    creditsVsForecast+=credits;fridayVsForecast+=am+pm;
    overrides.push({family:c.family,seed:c.seed,from:forecast.actions[8],to:chosen.actions[8],
      forecastAfternoon:forecast.actions[9],newAfternoon:chosen.actions[9],am,pm,credits,lostCatch:caught,lostHelpfulRestore:helpfulRestore});
  }
  return {seed:model.seed,catchesKept,catchesLost:historicCatches-catchesKept,
    helpfulRestoresKept,helpfulRestoresLost:helpfulRestores-helpfulRestoresKept,creditsVsForecast,fridayVsForecast,overrides};
}
const report={edition:"vetosave-v1.0.0",bankHash,weeks:cases.length,eligible:eligible.length,historicCatches,helpfulRestores,
  catchIds:eligible.filter(r=>r.caught).map(r=>r.c.seed),helpfulRestoreIds:eligible.filter(r=>r.helpfulRestore).map(r=>r.c.seed),
  fits:fits.map(f=>examine(f.model)),diagnosticFits:fits.map(f=>examine(f.model,{diagnostic:true}))};
await artifact(data,mode,"historical.json",report);
console.log(mode,"replayed",report.eligible,"previous parent vetoes across",fits.length,"fits.");
