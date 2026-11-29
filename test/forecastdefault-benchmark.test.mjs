import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createFleetWeek,FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {FORECASTDEFAULT_PATTERNS} from "../docs/lib/forecastdefault-markets.js";
import {FORECASTDEFAULT_SPLITS,FORECASTDEFAULT_REFERENCES,forecastDefaultCases,forecastDefaultGoals,summarizeFriday} from "../docs/lib/forecastdefault-study.js";

import {VETOKEEP_TRAIN_PATTERNS,VETOKEEP_SELECTION_PATTERNS} from "../docs/lib/vetokeep-training-markets.js";
import {FORECASTDEFAULT_SCREEN_PATTERNS,FORECASTDEFAULT_CONFIRM_PATTERNS} from "../docs/lib/forecastdefault-training-markets.js";
import {VETOSAVE_SCREEN_PATTERNS,VETOSAVE_CONFIRM_PATTERNS} from "../docs/lib/vetosave-training-markets.js";
import {loadForecastDefaultBank} from "../docs/lib/forecastdefault-study.js";
import {createHash} from "node:crypto";
import {forecastEvidence} from "../training/forecastdefault/contracts.mjs";
import {checkDecisions,independentChoice} from "../training/forecastdefault/audit-decisions.mjs";

test("Forecast default never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn","reopenswitch","fridayservice","vetoguard","vetokeep","vetosave"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  for(const [patterns,count] of [[VETOKEEP_TRAIN_PATTERNS,48],[VETOKEEP_SELECTION_PATTERNS,16],[VETOSAVE_SCREEN_PATTERNS,16],[VETOSAVE_CONFIRM_PATTERNS,16],[FORECASTDEFAULT_SCREEN_PATTERNS,16],[FORECASTDEFAULT_CONFIRM_PATTERNS,16]]){
    assert.equal(Object.keys(patterns).length,count);
    for(const p of Object.values(patterns)){assert(!seen.has(canon(p)));seen.add(canon(p));}
  }
  const fresh=Object.values(FORECASTDEFAULT_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,18);
  const endings=Object.values(FORECASTDEFAULT_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,Array.from({length:16},(_,i)=>i%2===0));
  assert(fresh.every(s=>!seen.has(s)));
  const banks=FORECASTDEFAULT_SPLITS.map(forecastDefaultCases);
  assert.deepEqual(banks.map(b=>b.length),[256,131072,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[2500000000,2510000000,2520000000,2530000000]);
  const seeds=banks.flat().map(c=>c.seed);
  assert(seeds.every(n=>n===n>>>0&&n>0x7fffffff));
  const registered=new Set(seeds);
  for(const study of ["fleetweek",...historic]){
    const m=await import("../docs/lib/"+study+"-study.js");
    const caseBuilder=Object.keys(m).find(k=>k.endsWith("Cases")),partitions=Object.keys(m).find(k=>k.endsWith("_SPLITS"));
    for(const split of m[partitions])assert(m[caseBuilder](split).every(c=>!registered.has(c.seed)),"raw seed overlaps "+study+"/"+split);
  }
  // Entire 15M-seed reservation per training fit covers all four published stages.
  for(const seed of seeds)for(let i=0;i<3;i++){
    const start=2350000000+15000000*i;assert(seed<start||seed>=start+15000000);
  }
  assert.equal(new Set(seeds).size,139520);assert.equal(new Set(seeds.map(n=>n>>>0)).size,139520);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Zero on any of the four lower bounds fails superiority, including Friday service vs parent",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(FORECASTDEFAULT_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0]};
  assert.deepEqual(forecastDefaultGoals({always:zero,parent211:zero},friday),{netParent:false,fridayParent:false,netAlways:false,fridayAlways:false,joint:false});
});
test("unsigned high-bit seeds produce reproducible distinct tapes and signed aliases are rejected",()=>{
  function tape(seed){
    const week=createFleetWeek({seed,family:"double-return"}),seen=[];
    while(!week.done){const o=week.observe();seen.push([o.hub,o.orders,o.forecast]);week.step("W|W");}
    return seen;
  }
  // Ordinary fixtures, outside any new training, validation or holdout range.
  for(const seed of [0x80000007,0xf2020406,0xffffffff]){
    assert.deepEqual(tape(seed),tape(seed>>>0));
    assert.notDeepEqual(tape(seed),tape(seed&0x7fffffff));
    assert.throws(()=>tape(seed|0),/unsigned 32-bit/);
  }
  assert.throws(()=>tape(0x100000000),/unsigned 32-bit/);
});
test("catch identities, useful restores, newly corrected losses and exact AM/PM swaps have distinct counts",()=>{
  function path(id,pm,net){
    const actions=[...Array(8).fill("W|W"),id,pm],served=actions.filter(a=>a.includes("C")).length;
    return {actions,ledger:{served,net},fridayNet:[net,0]};
  }
  const data=[
    [path("W|W","W|W",0),path("C|W","W|W",4),false,false,true], // forecast catch lost
    [path("C|W","W|W",3),path("W|W","W|W",0),true,false,true],  // forecast restoration lost
    [path("W|W","W|W",0),path("C|W","W|W",4),true,true,true],  // extra catch
    [path("C|W","W|W",6),path("W|W","C|W",1),true,true,true],  // Friday total ties; exact contracts trade
    [path("C|W","W|W",5),path("W|W","W|W",0),false,false,true], // additional restoration
    [path("W|W","W|W",1),path("C|W","W|W",2),false,false,false],// forecast catch retained
  ];
  const cases=data.map(([p,t,held,oldHeld],seed)=>({family:"fixture",seed,fridayStatus:"reopened",parent211:p,always:t,
    forecast:held?p:t,alwaysChallenge:held?t:p,keep73:oldHeld?p:t}));
  const paths=cases.map((c,i)=>data[i][4]?c.alwaysChallenge:c.forecast);
  const r=forecastEvidence(cases,paths);checkDecisions(cases,paths,r);
  assert.deepEqual([r.mechanism.catchesAvailable,r.mechanism.catchesLost,r.mechanism.catchesPreserved,r.mechanism.preservesCatches],[2,1,1,false]);
  assert.deepEqual([r.mechanism.beneficialRestoresAvailable,r.mechanism.beneficialRestoresLost,r.mechanism.additionalCatches,r.mechanism.additionalRestorations],[1,1,1,1]);
  assert.deepEqual([r.mechanism.exactSaved,r.mechanism.exactLost,r.mechanism.swapWeeks,r.mechanism.weeksLosingService],[3,3,1,2]);
  assert.equal(r.examples.catchLost.seed,0);assert.equal(r.examples.beneficialRestoreLost.seed,1);assert.equal(r.examples.swap.seed,3);
  assert.equal(forecastEvidence([cases[2]],[paths[2]]).mechanism.preservesCatches,false);
});
test("both forecast directions and public gate options agree with independent choices on archived vetoes",async()=>{
  const {forecastDefaultProposal,decideForecastDefault}=await import("../docs/lib/forecastdefault-policy.js");
  const {forecastDefaultReferences}=await import("../docs/lib/forecastdefault-benchmark.js");
  const {createClosureWeek}=await import("../docs/lib/closure-world.js"),{closureFrame}=await import("../docs/lib/closure-planner.js");
  const {checkpoints}=await import("../training/vetosave/checkpoints.mjs"),{weights,fits}=await checkpoints();
  const blend={fromVeto:[.3,.2,.2,.2,.1],fromTake:[.2,.2,.2,.2,.2]};
  const model={world:{tables:[{},{},{},{}]},full:blend,folds:[blend,blend],settings:{inherit:true},
    diagnosticSettings:{creditFloor:-100,serviceFloor:-4,lossCap:1,consensus:true}};
  weights.save73=fits.find(f=>f.seed===73).model;weights.current=model;
  const refs=forecastDefaultReferences(weights),directions=new Set();
  const archived=JSON.parse(await readFile(new URL("../docs/data/vetosave/results.json",import.meta.url))).splits.test.activeFits[0];
  const rows=Object.values(archived.examples).filter(Boolean);
  // These published examples include both orientations of the frozen forecast.
  for(const r of rows){
    const world=createClosureWeek(r);
    while(!world.done){
      const obs=world.observe(),menu=world.legalActions(),p=forecastDefaultProposal(closureFrame(obs),menu,weights);
      const id=refs.forecast(obs,menu);assert.equal(p.forecastId,id);
      assert.equal(p.otherId,refs.alwaysChallenge(obs,menu));assert.equal(refs.rl(obs,menu),id);
      if(p.eligible)directions.add(p.fromVeto);
      for(const diagnostic of [true,false])for(const priorOnly of [true,false]){
        const expected=independentChoice(p,model,diagnostic,priorOnly);
        assert.equal(decideForecastDefault(p,model,{diagnostic,priorOnly}),expected);
        assert.equal(decideForecastDefault(p,model,{active:diagnostic,priorOnly}),expected);
      }
      world.step(id);
    }
  }
  assert.equal(directions.size,2);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const {benchmarkForecastDefault,verifyForecastDefaultReport}=await import("../docs/lib/forecastdefault-benchmark.js");
  const base=new URL("../docs/data/forecastdefault/",import.meta.url),meta=JSON.parse(await readFile(new URL("results.json",base)));
  const bank=await loadForecastDefaultBank("validation",async(file,wanted)=>{
    const bytes=await readFile(new URL(file,base));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),wanted);return JSON.parse(bytes);
  },meta.banks.validation);
  let warnings=0;
  const report=await benchmarkForecastDefault({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyForecastDefaultReport(report,null,bank),report);
  assert.equal(report.summary.all.scoreboard.agent.netCredits,report.cases.reduce((n,r)=>n+r.ledger.net,0));
  report.summary.all.scoreboard.agent.fridayPM++;
  assert.throws(()=>verifyForecastDefaultReport(report,null,bank),/differs from the verified/);
});
