// Second prospective experiment. The original scorebanks supply both possible
// full trajectories. The live gate sees only its Friday morning observation.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {fridayServiceProposal} from "../../docs/lib/fridayservice-policy.js";
import {decideAggregateFriday} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {fridayMask,summarizeFriday as compareFriday} from "../../docs/lib/fridayguard-study.js";
import {FRIDAYSERVICE_REFERENCES as refs,FRIDAYSERVICE_SPLITS,FRIDAYSERVICE_SUITE,loadFridayServiceBank,
  fridayServiceMetadata,fridayServiceGoals,summarizeFridayService,summarizeFriday,weeklyGuardTotals,absoluteScore} from "../../docs/lib/fridayservice-study.js";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";
import {data,fitSeeds} from "./checkpoints.mjs";
import {aggregateCheckpoints} from "./aggregate-checkpoints.mjs";
import {vetoEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const original=JSON.parse(await readFile(new URL("results.json",data))),{weights,hashes,fits}=await aggregateCheckpoints();
assert.equal(original.suite,FRIDAYSERVICE_SUITE);
const result={suite:FRIDAYSERVICE_SUITE,arm:"aggregate",primarySeed:73,fitSeeds,
  weightHashes:Object.fromEntries(fits.map(f=>[f.seed,f.sha])),...hashes,banks:original.banks,splits:{}};
async function reader(file,digest){
  const b=await readFile(new URL(file,data));assert.equal(hash(b),digest,file);return JSON.parse(b);
}
function compare(cases,agent,other){
  const rows=cases.map((c,i)=>({family:c.family,agent:agent[i].ledger,other:other[i].ledger,
    masks:{agent:fridayMask(agent[i].actions),other:fridayMask(other[i].actions)}}));
  const comparison=pairedFleetComparison(rows,"other"),friday=compareFriday(rows,["other"]).comparisons.other;
  const {netCredits,netDeliveries}=weeklyGuardTotals({other:comparison},rows.length).other;
  return {comparison,friday,netCredits,netDeliveries};
}
for(const split of FRIDAYSERVICE_SPLITS){
  const {cases}=await loadFridayServiceBank(split,reader,original.banks[split]);
  const trained=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const c of cases){
    const sim=createClosureWeek(c);
    for(const id of c.previous.actions.slice(0,8))sim.step(id);
    const p=fridayServiceProposal(closureFrame(sim.observe()),sim.legalActions(),weights);
    assert.equal(p.alwaysId,c.always.actions[8]);assert.equal(p.defaultId,c.previous.actions[8]);
    function pathFor(id){
      if(id===p.alwaysId)return c.always;
      assert.equal(id,p.defaultId);assert(p.disagreement);return c.previous;
    }
    for(const [i,{model}] of fits.entries()){
      trained[i].push(pathFor(decideAggregateFriday(p,model)));
      priors[i].push(pathFor(decideAggregateFriday(p,model,{priorOnly:true})));
    }
  }
  const table=[],always=cases.map(c=>c.always);
  let summary;
  for(const [i,{seed}] of fits.entries()){
    const paths=trained[i],rows=cases.map((c,j)=>({family:c.family,agent:paths[j].ledger,...fridayServiceMetadata(c,paths[j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
    if(i===0)summary=summarizeFridayService(rows);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows),absolute=absoluteScore(rows,"agent");
    const matchedPrior={trainedVsPrior:compare(cases,paths,priors[i]),priorVsAlways:compare(cases,priors[i],always),
      changedVsPrior:paths.filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length};
    const evidence=vetoEvidence(cases,paths);
    assert.equal(evidence.opportunities.vetoed.saved,friday.comparisons.always.saved);
    assert.equal(evidence.opportunities.vetoed.lost,friday.comparisons.always.lost);
    assert.equal(evidence.opportunities.vetoed.netCredits,Math.round(comparisons.always.net*cases.length));
    table.push({seed,absolute,net:absolute.meanNet,onTime:10*rows.reduce((n,r)=>n+r.agent.served,0)/rows.length,
      comparisons,weeklyTotals:weeklyGuardTotals(comparisons,cases.length),friday,goals:fridayServiceGoals(comparisons,friday),matchedPrior,...evidence});
  }
  result.splits[split]={summary,fits:table};
  console.log("Scored aggregate",split,cases.length,"weeks,",table[0].decisions.vetoed,"primary vetoes.");
}
result.goals=result.splits.test.fits[0].goals;
await artifact(data,mode,"challengers.json",result);
