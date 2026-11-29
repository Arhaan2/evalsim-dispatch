import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {checkpoints as previousCheckpoints} from "../vetosave/checkpoints.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";

export const data=new URL("../../docs/data/forecastdefault/",import.meta.url);
export const fitSeeds=[73,101,211];
export async function checkpoints() {
  const {weights,hashes,fits:oldFits}=await previousCheckpoints();
  const historical=JSON.parse(await readFile(new URL("../vetosave/results.json",data)));
  const old=oldFits.find(f=>f.seed===73);
  assert.equal(old.sha,historical.weightHashes[73]);
  weights.save73=old.model;hashes.save73Hash=old.sha;
  const fits=await Promise.all(fitSeeds.map(async seed=>{
    const bytes=await readFile(new URL("fit-"+seed+".json",data));
    const model=JSON.parse(bytes);assert.equal(model.seed,seed);
    return {seed,model,sha:hash(bytes)};
  }));
  return {weights,hashes,fits};
}
