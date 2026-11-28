import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {closureFrames} from "../../docs/lib/closure-world.js";
import {learnedBeliefs,publicReturnInputs} from "../../docs/lib/fridayreturn-policy.js";
import {loadFridayReturnBank} from "../../docs/lib/fridayreturn-study.js";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";

const mode=process.argv[2];
if (!["--write","--check"].includes(mode)) throw Error("Use --write or --check.");
const official=JSON.parse(await readFile(new URL("results.json",data)));
const {fits}=await checkpoints();
for (const f of fits) assert.equal(f.sha,official.weightHashes[f.seed]);
const bankHash=official.banks.test;
const bank=await loadFridayReturnBank("test",async (file,digest)=>{
  const bytes=await readFile(new URL(file,data));
  assert.equal(hash(bytes),digest);
  return JSON.parse(bytes);
},bankHash);
function empty() {return {hubBrier:0,repairBrier:0};}
function accumulate(row,prob,actual) {
  assert.equal(prob.hub.length,3);
  assert(Math.abs(prob.hub.reduce((s,p)=>s+p,0)-1)<1e-9);
  assert([...prob.hub,prob.closed].every(p=>p>=0 && p<=1));
  row.hubBrier+=prob.hub.reduce((s,p,h)=>s+(p-Number(h===actual.hub))**2,0);
  row.repairBrier+=(prob.closed-Number(actual.incident.status==="closed"))**2;
}
const rows=fits.map(({seed,model})=>({seed,blend:model.settings.blend,public:empty(),learned:empty(),
  selected:model.settings.alwaysDefault?null:empty()}));
for (const c of bank.cases){
  const tape=closureFrames(c);
  const inputs=publicReturnInputs(tape[8]);
  const prior={hub:inputs.hubPrior,closed:inputs.closedPrior};
  const actual=tape[9];
  for (const [i,{model}] of fits.entries()){
    const r=rows[i],trained=learnedBeliefs(inputs,model);
    accumulate(r.public,prior,actual);
    accumulate(r.learned,trained,actual);
    if (r.selected) accumulate(r.selected,{
      hub:prior.hub.map((p,h)=>p+r.blend*(trained.hub[h]-p)),
      closed:prior.closed+r.blend*(trained.closed-prior.closed),
    },actual);
  }
}
const weeks=bank.cases.length;
for (const row of rows) for (const scores of [row.public,row.learned,row.selected].filter(Boolean))
  for (const key of Object.keys(scores)) scores[key]/=weeks;
await artifact(data,mode,"forecasts.json",{suite:official.suite,bankHash,weeks,fits:rows});
console.log("Scored Friday PM hub and repair forecasts on",weeks,"paired weeks.");
