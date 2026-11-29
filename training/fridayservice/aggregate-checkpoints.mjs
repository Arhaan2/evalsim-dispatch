import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,fitSeeds,data} from "./checkpoints.mjs";

export async function aggregateCheckpoints(){
  const {weights,hashes}=await checkpoints();
  const fits=await Promise.all(fitSeeds.map(async seed=>{
    const bytes=await readFile(new URL("aggregate-fit-"+seed+".json",data));
    const model=JSON.parse(bytes);assert.equal(model.seed,seed);
    return {model,seed,sha:hash(bytes)};
  }));
  return {weights,hashes,fits};
}
