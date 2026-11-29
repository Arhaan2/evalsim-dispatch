import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {FRIDAYSERVICE_PATTERNS} from "../docs/lib/fridayservice-markets.js";
import {FRIDAYSERVICE_SPLITS,FRIDAYSERVICE_REFERENCES,fridayServiceCases,fridayServiceGoals,summarizeFriday} from "../docs/lib/fridayservice-study.js";
import {benchmarkFridayService,verifyFridayServiceReport} from "../docs/lib/fridayservice-benchmark.js";
import {vetoEvidence} from "../training/fridayservice/contracts.mjs";

test("Friday service never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn","reopenswitch"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  const fresh=Object.values(FRIDAYSERVICE_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,10);
  const endings=Object.values(FRIDAYSERVICE_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,[true,false,true,false,true,false,true,false]);
  assert(fresh.every(s=>!seen.has(s)));
  const banks=FRIDAYSERVICE_SPLITS.map(fridayServiceCases);
  assert.deepEqual(banks.map(b=>b.length),[256,32768,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[1850000000,1860000000,1870000000,1880000000]);
  assert.equal(new Set(banks.flat().map(c=>c.seed)).size,41216);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Friday AM and PM may offset on a single week; zero is retention and fails superiority",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(FRIDAYSERVICE_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0]};
  assert.deepEqual(fridayServiceGoals({always:zero},friday),{netAlways:false,fridayAlways:true,joint:false});
});
test("veto payoffs include every exact signed contract and credit even when lost service accompanies higher earnings",()=>{
  const path=(am,pm,net)=>({actions:[...Array(8).fill("W|W"),am,pm],ledger:{net,served:Number(am.includes("C"))+Number(pm.includes("C"))},fridayNet:[net,0]});
  const previous=path("W|W","W|W",0);
  const offers=[path("C|W","W|W",-7),path("E1|W","W|W",-3),path("E1|W","C|W",5),previous];
  const cases=offers.map((always,i)=>({family:"fixture",seed:i,fridayStatus:"reopened",previous,always,fit211:previous,reopen73:always}));
  const r=vetoEvidence(cases,[previous,previous,offers[2],previous]);
  assert.deepEqual(r.decisions,{reopenedWeeks:4,offered:3,vetoed:2,accepted:1,creditPrecision:1,creditRecall:1,falseVetoes:1,missedUsefulVetoes:0});
  assert.equal(r.opportunities.vetoed.grid.win.loss,1);assert.equal(r.opportunities.accepted.grid.loss.loss,1);
  assert.equal(r.effects.am.netCredits,10);assert.equal(r.effects.am.netDeliveries,-1);
  assert.equal(r.examples.vetoedAdverse.seed,0);assert.equal(r.examples.vetoedWin.seed,1);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const bank=JSON.parse(await readFile(new URL("../docs/data/fridayservice/validation.json",import.meta.url)));
  let warnings=0;
  const report=await benchmarkFridayService({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyFridayServiceReport(report,null,bank),report);
  assert.equal(report.summary.all.scoreboard.agent.netCredits,report.cases.reduce((n,r)=>n+r.ledger.net,0));
  report.summary.all.scoreboard.agent.fridayPM++;
  assert.throws(()=>verifyFridayServiceReport(report,null,bank),/differs from the verified/);
});
