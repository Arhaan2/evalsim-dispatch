import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {checkpoints as reopenCheckpoints} from "../reopenswitch/checkpoints.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";

export const data=new URL("../../docs/data/fridayservice/",import.meta.url);
export const fitSeeds=[73,101,211];
export async function checkpoints() {
  const {weights,hashes,fits:oldFits}=await reopenCheckpoints();
  const historical=JSON.parse(await readFile(new URL("../reopenswitch/results.json",data)));
  const old=oldFits.find(f=>f.seed===73);
  assert.equal(old.sha,historical.weightHashes[73]);
  weights.reopen73=old.model;hashes.reopen73Hash=old.sha;
  const fits=await Promise.all(fitSeeds.map(async seed=>{
    const bytes=await readFile(new URL("fit-"+seed+".json",data));
    const model=JSON.parse(bytes);assert.equal(model.seed,seed);
    return {seed,model,sha:hash(bytes)};
  }));
  return {weights,hashes,fits};
}
