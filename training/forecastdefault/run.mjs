import assert from "node:assert/strict";
import {packVetoGuardBank} from "../../docs/lib/vetoguard-codec.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {comparePaths} from "../fleetweek/compare-friday-paths.mjs";
import {forecastDefaultProposal,decideForecastDefault} from "../../docs/lib/forecastdefault-policy.js";
import {FORECASTDEFAULT_SUITE,FORECASTDEFAULT_SPLITS,FORECASTDEFAULT_REFERENCES as refs,forecastDefaultCases,
  absoluteScore,forecastDefaultMetadata,forecastDefaultTestShard,forecastDefaultGoals,weeklyGuardTotals,summarizeFriday,summarizeForecastDefault} from "../../docs/lib/forecastdefault-study.js";
import {DECISION_MS,fleetLedger,pairedFleetComparison} from "../../docs/lib/fleetweek-study.js";
import {artifact} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data,fitSeeds} from "./checkpoints.mjs";
import {forecastEvidence} from "./contracts.mjs";

const mode=process.argv[2];
if(!["--write","--check"].includes(mode))throw Error("Use --write or --check.");
const {weights,hashes,fits}=await checkpoints();
const entrants=[false,true].flatMap(active=>fits.map(f=>({...f,active})));
const results={suite:FORECASTDEFAULT_SUITE,primarySeed:fitSeeds[0],fitSeeds,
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
      if(!cache.has(key))cache.set(key,forecastDefaultProposal(closureFrame(o),menu,weights));
      const id=choose(cache.get(key),o);
      assert(performance.now()-start<=DECISION_MS,"Decision exceeded the one-second limit.");
      if(o.epoch>=8)fridayNet.push(menu.find(a=>a.id===id).net);
      world.step(id);actions.push(id);
    }
    return {actions,ledger:fleetLedger(world.ledger),fridayNet};
  }
  let friday;
  const previous=rollout((p,o)=>{
    if(o.epoch===8){fridayStatus=o.incident.status;friday=p;}
    if(o.incident.status==="warning"){assert.equal(warningEpoch,null);warningEpoch=o.epoch;}
    if(o.incident.status==="closed"){duration++;closedAtEnd=o.epoch===9;}
    return p.fit101Id;
  });
  // Only Friday AM may differ. All policies share the prefix and the same Friday PM operator.
  const always=friday.alwaysId===friday.defaultId?previous:rollout(p=>p.alwaysId);
  assert.equal(friday.fit101Id,friday.defaultId);
  const parent211=friday.parent211Id===friday.alwaysId?always:previous;
  assert.equal(parent211.actions[8],friday.parent211Id);
  function select(id){
    if(id===parent211.actions[8])return parent211;
    assert.equal(id,always.actions[8]);return always;
  }
  function candidate(f,priorOnly) {
    const start=performance.now(),id=decideForecastDefault(friday,f.model,{diagnostic:f.active,priorOnly});
    assert(performance.now()-start<=DECISION_MS);
    if(!friday.eligible)assert.equal(id,friday.forecastId);
    return select(id);
  }
  const paths=entrants.map(f=>candidate(f,false)),priors=entrants.map(f=>candidate(f,true));
  const row={...config,warningEpoch,duration,closedAtEnd,fridayStatus,rl:paths[0],previous,parent211,always,forecast:select(friday.forecastId),alwaysChallenge:select(friday.otherId),keep73:select(friday.keep73Id),guard73:select(friday.guard73Id),
    reopen73:friday.reopen73Id===always.actions[8]?always:previous,
    fit211:rollout(p=>p.fit211Id),planner:rollout(p=>p.plannerId)};
  assert.equal(row.reopen73.actions[8],friday.reopen73Id);
  return {row,paths,priors};
}
async function storeBank(split,cases) {
  const bank=rows=>packVetoGuardBank(FORECASTDEFAULT_SUITE,split,rows,refs);
  if(split!=="test")return artifact(data,mode,split+".json",bank(cases));
  const shards=[];
  for(const [family,rows] of Map.groupBy(cases,r=>r.family)) {
    const file=forecastDefaultTestShard(shards.length);
    shards.push({family,file,weeks:rows.length,sha256:await artifact(data,mode,file,bank(rows))});
  }
  return artifact(data,mode,"test.json",{suite:FORECASTDEFAULT_SUITE,split,shards});
}

for(const split of FORECASTDEFAULT_SPLITS) {
  const cases=[],paths=entrants.map(()=>[]),priors=entrants.map(()=>[]);
  for(const config of forecastDefaultCases(split)) {
    const result=score(config);cases.push(result.row);
    for(const [i,p] of result.paths.entries()){paths[i].push(p);priors[i].push(result.priors[i]);}
  }
  function observations(i) {
    return cases.map((c,j)=>({family:c.family,agent:paths[i][j].ledger,...forecastDefaultMetadata(c,paths[i][j]),
      ...Object.fromEntries(refs.map(k=>[k,c[k].ledger]))}));
  }
  const primary=observations(0),summary=summarizeForecastDefault(primary);
  const routes=Object.fromEntries(refs.map(key=>[key,cases.map(c=>c[key])]));
  // Strict and active settings sometimes make identical decisions. Reuse only
  // exact full-path matches, including counterfactual routes of matched controls.
  const same=(left,right)=>left.every((path,j)=>path===right[j]);
  const populations=[],pairs=new Map(),outcomes=new Map();
  function indexOf(pop){
    const found=populations.findIndex(existing=>same(existing,pop));
    if(found!==-1)return found;
    return populations.push(pop)-1;
  }
  function contrast(left,right){
    const index=indexOf(left)+"/"+indexOf(right);
    if(!pairs.has(index))pairs.set(index,comparePaths(cases,left,right));
    return pairs.get(index);
  }
  const pairedDecisions=new Map();
  function details(pop){
    const key=indexOf(pop);
    if(!pairedDecisions.has(key))pairedDecisions.set(key,forecastEvidence(cases,pop));
    return pairedDecisions.get(key);
  }
  function metrics(i){
    const index=indexOf(paths[i]);
    if(outcomes.has(index))return outcomes.get(index);
    const rows=i===0?primary:observations(i);
    const comparisons=i===0?summary.all.comparisons:Object.fromEntries(refs.map(k=>[k,pairedFleetComparison(rows,k)]));
    const friday=i===0?summary.all.friday:summarizeFriday(rows),evidence=details(paths[i]);
    assert.equal(friday.comparisons.forecast.saved,evidence.mechanism.exactSaved);
    assert.equal(friday.comparisons.forecast.lost,evidence.mechanism.exactLost);
    assert.equal(evidence.overrides.eligible.netCredits,Math.round(comparisons.forecast.net*rows.length));
    const goals=forecastDefaultGoals(comparisons,friday);
    const result={absolute:absoluteScore(rows,"agent"),net:rows.reduce((s,r)=>s+r.agent.net,0)/rows.length,
      onTime:10*rows.reduce((s,r)=>s+r.agent.served,0)/rows.length,comparisons,weeklyTotals:weeklyGuardTotals(comparisons,rows.length),
      friday,
      goals,combinedClaim:goals.joint&&evidence.mechanism.preservesCatches,...evidence};
    outcomes.set(index,result);return result;
  }
  const table=entrants.map((f,i)=>({seed:f.seed,arm:f.active?"diagnostic":"deployed",...metrics(i),matchedPrior:{
    trainedVsPrior:contrast(paths[i],priors[i]),priorVsParent:contrast(priors[i],routes.parent211),
    priorVsAlways:contrast(priors[i],routes.always),priorVsForecast:contrast(priors[i],routes.forecast),
    mechanism:details(priors[i]).mechanism,overrides:details(priors[i]).overrides,
    changedVsPrior:paths[i].filter((path,j)=>path.actions[8]!==priors[i][j].actions[8]).length}}));
  for(const [i] of fits.entries())table[i+fits.length].vsDeployed=contrast(paths[i+fits.length],paths[i]);
  const baselineVsPlanner={};
  for(const key of ["previous","fit211","always","parent211","forecast","alwaysChallenge","keep73","guard73","reopen73"])
    baselineVsPlanner[key]=contrast(routes[key],routes.planner);
  results.banks[split]=await storeBank(split,cases);
  results.splits[split]={summary,fits:table.slice(0,fits.length),diagnosticFits:table.slice(fits.length),baselineVsPlanner,
    forecastVsAlways:contrast(routes.forecast,routes.always),forecastVsParent:contrast(routes.forecast,routes.parent211),
    challengeVsForecast:contrast(routes.alwaysChallenge,routes.forecast),
    parentVsAlways:contrast(routes.parent211,routes.always),closedAtEnd:cases.filter(r=>r.closedAtEnd).length};
  console.log("Scored",split,cases.length,"weeks,",table[0].overrides.changed.weeks,"overrides of frozen forecast, primary.");
}
results.goals=results.splits.test.summary.all.goals;
await artifact(data,mode,"results.json",results);
