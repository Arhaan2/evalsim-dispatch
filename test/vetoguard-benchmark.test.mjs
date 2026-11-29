import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {VETOGUARD_PATTERNS} from "../docs/lib/vetoguard-markets.js";
import {VETOGUARD_SPLITS,VETOGUARD_REFERENCES,vetoGuardCases,vetoGuardGoals,summarizeFriday} from "../docs/lib/vetoguard-study.js";
import {benchmarkVetoGuard,verifyVetoGuardReport} from "../docs/lib/vetoguard-benchmark.js";
import {packVetoGuardBank,expandVetoGuardBank} from "../docs/lib/vetoguard-codec.js";
import {loadVetoGuardBank} from "../docs/lib/vetoguard-study.js";
import {createHash} from "node:crypto";
import {inheritedEvidence} from "../training/vetoguard/contracts.mjs";

test("Veto guard never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn","reopenswitch","fridayservice"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  const fresh=Object.values(VETOGUARD_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,18);
  const endings=Object.values(VETOGUARD_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,Array.from({length:16},(_,i)=>i%2===0));
  assert(fresh.every(s=>!seen.has(s)));
  const banks=VETOGUARD_SPLITS.map(vetoGuardCases);
  assert.deepEqual(banks.map(b=>b.length),[256,65536,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[1950000000,1960000000,1970000000,1980000000]);
  assert.equal(new Set(banks.flat().map(c=>c.seed)).size,73984);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Friday AM and PM may offset on a single week; zero is retention and fails superiority",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(VETOGUARD_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0]};
  assert.deepEqual(vetoGuardGoals({always:zero},friday),{netAlways:false,fridayAlways:true,joint:false});
});
test("inherited veto attribution separates genuinely adverse decisions from profitable vetoes and signed swaps",()=>{
  const path=(am,pm,net)=>({actions:[...Array(8).fill("W|W"),am,pm],ledger:{net,served:Number(am.includes("C"))+Number(pm.includes("C"))},fridayNet:[net,0]});
  const previous=path("W|W","C|W",0);
  const offers=[path("C|W","C|W",-7),path("E1|W","W|W",-3),path("C|W","W|W",5),previous];
  const cases=offers.map((always,i)=>({family:"fixture",seed:i,fridayStatus:"reopened",previous,parent211:previous,always,fit211:previous,reopen73:always}));
  const r=inheritedEvidence(cases,[offers[0],offers[1],previous,previous]);
  assert.equal(r.inherited.all.weeks,3);assert.equal(r.inherited.all.adverse,2);
  assert.equal(r.decisions.prevented,1);assert.equal(r.decisions.forgone,1);
  assert.equal(r.inherited.kept.specificMisses,1);assert.equal(r.inherited.kept.serviceLosses,0);assert.equal(r.inherited.kept.swaps,1);
  assert.equal(r.examples.releasedAdverse.seed,0);assert.equal(r.examples.releasedWin.seed,1);assert.equal(r.examples.keptAdverse.seed,2);
});
test("compact trajectories preserve exact truck order, deduplicate named references, and reject corrupt dictionaries",()=>{
  const refs=["a","b"],suite="unit",split="validation",config={families:["fixture"],count:1,start:50};
  const path={actions:Array(10).fill("S0|E1"),ledger:{net:-340,gross:0,loadedCost:0,emptyCost:0,
    penalty:340,served:0,contracts:10,emptyMiles:0},fridayNet:[-34,-34]};
  const row={family:"fixture",seed:50,warningEpoch:null,duration:0,closedAtEnd:false,fridayStatus:"clear",closure:null,a:path,b:path};
  const doc=packVetoGuardBank(suite,split,[row],refs),decode=()=>expandVetoGuardBank(doc,suite,split,config,refs,"validation.json");
  assert.deepEqual(decode().cases,[row]);assert.equal(doc.cases[0][5].length,1);
  doc.cases[0][6][1]=1;assert.throws(decode,/reference dictionary/);doc.cases[0][6][1]=0;
  doc.cases[0][5][0][0]="??????????";assert.throws(decode,/trajectory values/);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const base=new URL("../docs/data/vetoguard/",import.meta.url),meta=JSON.parse(await readFile(new URL("results.json",base)));
  const bank=await loadVetoGuardBank("validation",async(file,wanted)=>{
    const bytes=await readFile(new URL(file,base));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),wanted);return JSON.parse(bytes);
  },meta.banks.validation);
  let warnings=0;
  const report=await benchmarkVetoGuard({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyVetoGuardReport(report,null,bank),report);
  assert.equal(report.summary.all.scoreboard.agent.netCredits,report.cases.reduce((n,r)=>n+r.ledger.net,0));
  report.summary.all.scoreboard.agent.fridayPM++;
  assert.throws(()=>verifyVetoGuardReport(report,null,bank),/differs from the verified/);
});
