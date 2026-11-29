import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {VETOKEEP_PATTERNS} from "../docs/lib/vetokeep-markets.js";
import {VETOKEEP_SPLITS,VETOKEEP_REFERENCES,vetoKeepCases,vetoKeepGoals,summarizeFriday} from "../docs/lib/vetokeep-study.js";
import {benchmarkVetoKeep,verifyVetoKeepReport} from "../docs/lib/vetokeep-benchmark.js";
import {VETOKEEP_TRAIN_PATTERNS,VETOKEEP_SELECTION_PATTERNS} from "../docs/lib/vetokeep-training-markets.js";
import {loadVetoKeepBank} from "../docs/lib/vetokeep-study.js";
import {createHash} from "node:crypto";
import {vetoKeepEvidence} from "../training/vetokeep/contracts.mjs";

test("Veto keep never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn","reopenswitch","fridayservice","vetoguard"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  for(const [patterns,count] of [[VETOKEEP_TRAIN_PATTERNS,48],[VETOKEEP_SELECTION_PATTERNS,16]]){
    assert.equal(Object.keys(patterns).length,count);
    for(const p of Object.values(patterns)){assert(!seen.has(canon(p)));seen.add(canon(p));}
  }
  const fresh=Object.values(VETOKEEP_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,18);
  const endings=Object.values(VETOKEEP_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,Array.from({length:16},(_,i)=>i%2===0));
  assert(fresh.every(s=>!seen.has(s)));
  const banks=VETOKEEP_SPLITS.map(vetoKeepCases);
  assert.deepEqual(banks.map(b=>b.length),[256,131072,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[2050000000,2060000000,2070000000,2080000000]);
  assert.equal(new Set(banks.flat().map(c=>c.seed)).size,139520);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Friday AM and PM may offset on a single week; zero is retention and fails superiority",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(VETOKEEP_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0]};
  assert.deepEqual(vetoKeepGoals({always:zero,parent211:zero},friday),{netParent:false,fridayParent:true,netAlways:false,fridayAlways:false,joint:false});
});
test("inherited veto attribution separates genuinely adverse decisions from profitable vetoes and signed swaps",()=>{
  const path=(am,pm,net)=>({actions:[...Array(8).fill("W|W"),am,pm],ledger:{net,served:Number(am.includes("C"))+Number(pm.includes("C"))},fridayNet:[net,0]});
  const previous=path("W|W","C|W",0);
  const offers=[path("C|W","C|W",-7),path("E1|W","W|W",-3),path("C|W","W|W",5),previous];
  const cases=offers.map((always,i)=>({family:"fixture",seed:i,fridayStatus:"reopened",previous,parent211:previous,guard73:i===2?always:previous,always,fit211:previous,reopen73:always}));
  const r=vetoKeepEvidence(cases,[offers[0],offers[1],previous,previous]);
  assert.equal(r.inherited.all.weeks,3);assert.equal(r.inherited.all.adverse,2);
  assert.equal(r.decisions.prevented,1);assert.equal(r.decisions.forgone,1);
  assert.equal(r.inherited.kept.specificMisses,1);assert.equal(r.inherited.kept.serviceLosses,0);assert.equal(r.inherited.kept.swaps,1);
  assert.deepEqual(r.vsGuard73.newOnlyReleased.identities,[{family:"fixture",seed:0},{family:"fixture",seed:1}]);
  assert.deepEqual(r.vsGuard73.oldOnlyReleased.identities,[{family:"fixture",seed:2}]);assert.equal(r.comparisonExamples.newCaught.seed,0);
  assert.equal(r.comparisonExamples.newSacrificed.seed,1);
  assert.equal(r.examples.releasedAdverse.seed,0);assert.equal(r.examples.releasedWin.seed,1);assert.equal(r.examples.keptAdverse.seed,2);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const base=new URL("../docs/data/vetokeep/",import.meta.url),meta=JSON.parse(await readFile(new URL("results.json",base)));
  const bank=await loadVetoKeepBank("validation",async(file,wanted)=>{
    const bytes=await readFile(new URL(file,base));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),wanted);return JSON.parse(bytes);
  },meta.banks.validation);
  let warnings=0;
  const report=await benchmarkVetoKeep({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyVetoKeepReport(report,null,bank),report);
  assert.equal(report.summary.all.scoreboard.agent.netCredits,report.cases.reduce((n,r)=>n+r.ledger.net,0));
  report.summary.all.scoreboard.agent.fridayPM++;
  assert.throws(()=>verifyVetoKeepReport(report,null,bank),/differs from the verified/);
});
