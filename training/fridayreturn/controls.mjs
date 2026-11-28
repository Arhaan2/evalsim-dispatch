// Registered matched comparisons. Only the source of Friday PM probabilities changes.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {fridayReturnProposal,decideFridayReturn} from "../../docs/lib/fridayreturn-policy.js";
import {loadFridayReturnBank} from "../../docs/lib/fridayreturn-study.js";
import {fleetLedger} from "../../docs/lib/fleetweek-study.js";
import {paired} from "../fleetweek/audit-helpers.mjs";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";

const mode=process.argv[2];
if (!["--write","--check"].includes(mode)) throw new Error("Use --write or --check.");
const official=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,fits}=await checkpoints();
for (const f of fits) assert.equal(f.sha,official.weightHashes[f.seed]);
const bankHash=official.banks.test;
const bank=await loadFridayReturnBank("test",async (file,digest)=>{
  const bytes=await readFile(new URL(file,data));
  assert.equal(hash(bytes),digest,file);
  return JSON.parse(bytes);
},bankHash);
const totalWeeks=bank.cases.length;
const incumbent=makePrepositionPolicy(weights.preposition101,weights);
const served=id=>Number(id.split("|").includes("C"));
const baselines=["previous","fit211","frozen73","guard73"];
function comparisonBank() {
  return {weekly:[],fridays:[],saved:0,lost:0};
}
function record(sample,family,agent,other) {
  sample.weekly.push({family,agent:agent.ledger,other:other.ledger});
  let difference=0;
  for (const epoch of [8,9]) {
    const delta=served(agent.actions[epoch])-served(other.actions[epoch]);
    sample.saved+=Number(delta===1);
    sample.lost+=Number(delta===-1);
    difference+=delta;
  }
  sample.fridays.push({family,agent:{net:difference,served:0},other:{net:0,served:0}});
}
function summarize(sample) {
  const comparison=paired(sample.weekly,"other");
  const {net:perWeek,net95:perWeek95}=paired(sample.fridays,"other");
  const {saved,lost}=sample, net=saved-lost;
  const netCredits=sample.weekly.reduce((n,r)=>n+r.agent.net-r.other.net,0);
  const netDeliveries=sample.weekly.reduce((n,r)=>n+r.agent.served-r.other.served,0);
  assert.equal(netCredits/totalWeeks,comparison.net);
  assert.equal(10*netDeliveries/totalWeeks,comparison.servicePP);
  assert.equal(net/totalWeeks,perWeek);
  return {netCredits,netDeliveries,friday:{saved,lost,net,perWeek,perWeek95},comparison};
}
const frozen=Object.fromEntries(baselines.map(k=>[k,comparisonBank()]));
const studies=fits.map(f=>({seed:f.seed,changedDecisions:0,trainedVsPrior:comparisonBank(),priorVsPrevious:comparisonBank()}));
for (const row of bank.cases) {
  for (const k of baselines) record(frozen[k],row.family,row[k],row.planner);
  const prefix=row.previous.actions.slice(0,8);
  function reachFriday() {
    const sim=createClosureWeek(row);
    for (const action of prefix) sim.step(action);
    return sim;
  }
  const atFriday=reachFriday(),obs=atFriday.observe(),menu=atFriday.legalActions();
  assert.equal(obs.epoch,8);
  assert(["closed","reopened"].includes(obs.incident.status));
  const proposal=fridayReturnProposal(closureFrame(obs),menu,weights);
  const defaultId=row.previous.actions[8];
  assert.equal(incumbent(obs,menu),defaultId);
  const paths=new Map([[defaultId,row.previous]]);
  function route(id) {
    if (!paths.has(id)) {
      const sim=reachFriday();
      const amNet=sim.legalActions().find(a=>a.id===id).net;
      sim.step(id);
      const afternoon=sim.legalActions();
      const terminal=incumbent(sim.observe(),afternoon);
      sim.step(terminal);
      assert(sim.done);
      paths.set(id,{actions:[...prefix,id,terminal],ledger:fleetLedger(sim.ledger),
        fridayNet:[amNet,afternoon.find(a=>a.id===terminal).net]});
    }
    return paths.get(id);
  }
  for (const [i,f] of fits.entries()) {
    const trained=decideFridayReturn(proposal,f.model);
    const prior=decideFridayReturn(proposal,f.model,{plannerBeliefs:true});
    assert.equal(decideFridayReturn(proposal,f.model,{alwaysDefault:true}),defaultId);
    const learnedRoute=route(trained), priorRoute=route(prior);
    if (i===0) assert.deepEqual(learnedRoute,row.rl);
    const study=studies[i];
    study.changedDecisions+=Number(trained!==prior);
    record(study.trainedVsPrior,row.family,learnedRoute,priorRoute);
    record(study.priorVsPrevious,row.family,priorRoute,row.previous);
  }
}
const results=studies.map((r,i)=>{
  const trainedVsPrior=summarize(r.trainedVsPrior),priorVsPrevious=summarize(r.priorVsPrevious);
  const published=official.splits.test.fits[i].weeklyTotals.previous;
  for (const key of ["netCredits","netDeliveries"]) assert.equal(trainedVsPrior[key]+priorVsPrevious[key],published[key]);
  for (const match of [trainedVsPrior,priorVsPrevious]) assert.equal(match.friday.net,match.netDeliveries);
  return {seed:r.seed,changedDecisions:r.changedDecisions,trainedVsPrior,priorVsPrevious};
});
await artifact(data,mode,"controls.json",{suite:official.suite,bankHash,weeks:totalWeeks,
  modelHashes:official.weightHashes,baselines:Object.fromEntries(baselines.map(k=>[k,summarize(frozen[k])])),fits:results});
console.table(results.map(r=>({fit:r.seed,changed:r.changedDecisions,extraCreditsVsPrior:r.trainedVsPrior.netCredits,
  extraFridayVsPrior:r.trainedVsPrior.friday.net})));
