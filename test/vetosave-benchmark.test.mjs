import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createFleetWeek,FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {VETOSAVE_PATTERNS} from "../docs/lib/vetosave-markets.js";
import {VETOSAVE_SPLITS,VETOSAVE_REFERENCES,vetoSaveCases,vetoSaveGoals,summarizeFriday} from "../docs/lib/vetosave-study.js";
import {benchmarkVetoSave,verifyVetoSaveReport} from "../docs/lib/vetosave-benchmark.js";
import {VETOKEEP_TRAIN_PATTERNS,VETOKEEP_SELECTION_PATTERNS} from "../docs/lib/vetokeep-training-markets.js";
import {VETOSAVE_SCREEN_PATTERNS,VETOSAVE_CONFIRM_PATTERNS} from "../docs/lib/vetosave-training-markets.js";
import {loadVetoSaveBank} from "../docs/lib/vetosave-study.js";
import {createHash} from "node:crypto";
import {vetoSaveEvidence} from "../training/vetosave/contracts.mjs";

test("Veto save never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn","reopenswitch","fridayservice","vetoguard","vetokeep"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  for(const [patterns,count] of [[VETOKEEP_TRAIN_PATTERNS,48],[VETOKEEP_SELECTION_PATTERNS,16],[VETOSAVE_SCREEN_PATTERNS,16],[VETOSAVE_CONFIRM_PATTERNS,16]]){
    assert.equal(Object.keys(patterns).length,count);
    for(const p of Object.values(patterns)){assert(!seen.has(canon(p)));seen.add(canon(p));}
  }
  const fresh=Object.values(VETOSAVE_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,18);
  const endings=Object.values(VETOSAVE_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,Array.from({length:16},(_,i)=>i%2===0));
  assert(fresh.every(s=>!seen.has(s)));
  const banks=VETOSAVE_SPLITS.map(vetoSaveCases);
  assert.deepEqual(banks.map(b=>b.length),[256,131072,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[2200000000,2210000000,2220000000,2230000000]);
  const seeds=banks.flat().map(c=>c.seed);
  assert(seeds.every(n=>n===n>>>0&&n>0x7fffffff));
  assert.equal(new Set(seeds).size,139520);assert.equal(new Set(seeds.map(n=>n>>>0)).size,139520);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Friday AM and PM may offset on a single week; zero is retention and fails superiority",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(VETOSAVE_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0]};
  assert.deepEqual(vetoSaveGoals({always:zero,parent211:zero},friday),{netParent:false,fridayParent:true,netAlways:false,fridayAlways:false,joint:false});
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
test("restoring a firm's Friday veto can preserve a useful correction, erase one, or exchange individual loads",()=>{
  const path=(am,pm,net)=>({actions:[...Array(8).fill("W|W"),am,pm],ledger:{net,served:Number(am.includes("C"))+Number(pm.includes("C"))},fridayNet:[net,0]});
  const parent=path("W|W","C|W",0);
  const offers=[path("C|W","C|W",-7),path("E1|W","W|W",-3),path("C|W","W|W",5),parent];
  const cases=offers.map((always,i)=>({family:"fixture",seed:i,fridayStatus:"reopened",zeroCatch:i===1,previous:parent,parent211:parent,
    guard73:parent,keep73:always,always,fit211:parent,reopen73:always}));
  const success=vetoSaveEvidence(cases,[offers[0],parent,parent,parent]);
  assert.deepEqual(success.mechanism,{helpfulAvailable:1,helpfulRestored:1,catchesAvailable:1,catchesLost:0,catchesPreserved:1,
    restoresHelpful:true,preservesCatches:true,joint:true});
  assert.equal(success.restoration.restored.swaps,1);assert.equal(success.restoration.restored.certified.weeks,1);
  const noCatches=vetoSaveEvidence([cases[1]],[parent]);assert.equal(noCatches.mechanism.joint,false);assert.equal(noCatches.mechanism.preservesCatches,false);
  assert.deepEqual(success.restoration.restored.identities.map(r=>r.seed),[1,2]);
  const erases=vetoSaveEvidence(cases,[parent,parent,offers[2],parent]);
  assert.equal(erases.mechanism.joint,false);assert.equal(erases.mechanism.catchesLost,1);
  assert.equal(erases.restorationExamples.restoredCatch.seed,0);
  assert.equal(erases.restorationExamples.restoredHelpful.seed,1);
  const inherits=vetoSaveEvidence(cases,cases.map(c=>c.keep73));assert.equal(inherits.mechanism.joint,false);
  assert.equal(inherits.mechanism.preservesCatches,true);assert.equal(inherits.mechanism.helpfulRestored,0);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const base=new URL("../docs/data/vetosave/",import.meta.url),meta=JSON.parse(await readFile(new URL("results.json",base)));
  const bank=await loadVetoSaveBank("validation",async(file,wanted)=>{
    const bytes=await readFile(new URL(file,base));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),wanted);return JSON.parse(bytes);
  },meta.banks.validation);
  let warnings=0;
  const report=await benchmarkVetoSave({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyVetoSaveReport(report,null,bank),report);
  assert.equal(report.summary.all.scoreboard.agent.netCredits,report.cases.reduce((n,r)=>n+r.ledger.net,0));
  report.summary.all.scoreboard.agent.fridayPM++;
  assert.throws(()=>verifyVetoSaveReport(report,null,bank),/differs from the verified/);
});
