import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {FLEET_PATTERNS} from "../docs/lib/fleetweek.js";
import {REOPENSWITCH_PATTERNS} from "../docs/lib/reopenswitch-markets.js";
import {REOPENSWITCH_SPLITS,REOPENSWITCH_REFERENCES,reopenSwitchCases,reopenSwitchGoals,summarizeFriday} from "../docs/lib/reopenswitch-study.js";
import {benchmarkReopenSwitch,verifyReopenSwitchReport} from "../docs/lib/reopenswitch-benchmark.js";
import {switchEvidence} from "../training/reopenswitch/contracts.mjs";

test("Reopened switch never shares a fresh market shape or seed with a training or earlier testing family",async()=>{
  const canon=s=>[...s].map(d=>[...new Set(s)].indexOf(d)).join("");
  const historic=["overnight","override","uncertainty","loss","closure","longrepair","shortdefault","longmove","moverecall","switchcost","addguard","preposition","fridayguard","fridayreturn"];
  const old=await Promise.all(historic.map(async s=>Object.values((await import("../docs/lib/"+s+"-markets.js"))[s.toUpperCase()+"_PATTERNS"])));
  const seen=new Set([...Object.values(FLEET_PATTERNS),...old.flat()].map(canon));
  const training=Object.values((await import('../docs/lib/reopenswitch-training-markets.js')).REOPENSWITCH_TRAIN_PATTERNS).map(canon);
  assert.equal(new Set(training).size,24);assert(training.every(s=>!seen.has(s)));
  for(const s of training)seen.add(s);
  const fresh=Object.values(REOPENSWITCH_PATTERNS).map(canon);
  assert.equal(new Set(fresh).size,10);
  const endings=Object.values(REOPENSWITCH_PATTERNS).slice(2).map(s=>s[8]===s[9]);
  assert.deepEqual(endings,[true,false,true,false,true,true,false,false]);
  assert(fresh.every(s=>!seen.has(s)));
  const banks=REOPENSWITCH_SPLITS.map(reopenSwitchCases);
  assert.deepEqual(banks.map(b=>b.length),[256,32768,4096,4096]);
  assert.deepEqual(banks.map(b=>b[0].seed),[1750000000,1760000000,1770000000,1780000000]);
  assert.equal(new Set(banks.flat().map(c=>c.seed)).size,41216);
  assert.deepEqual(banks[1][0].closure,{starts:[3,5,7],durations:[1,2,3,4,4,4,5,5,5]});
  assert(banks[2].every(c=>c.closure===null));assert(banks[3].every(c=>c.family==="double-return"&&c.closure===null));
});
test("Friday AM and PM may offset on a single week; zero is retention and fails superiority",()=>{
  const one={family:"a",masks:{agent:1,...Object.fromEntries(REOPENSWITCH_REFERENCES.map(k=>[k,2]))}};
  const friday=summarizeFriday([one]);
  assert.equal(friday.agentTotal,1);
  assert.deepEqual(friday.comparisons.fit211,{saved:1,lost:1,net:0,perWeek:0,perWeek95:[0,0]});
  const zero={net95:[0,0],service95:[0,0]},comparisons={planner:zero,frozen73:zero,previous:zero};
  assert.deepEqual(reopenSwitchGoals(comparisons,friday),{fridayFit211:false,profitPlanner:false,retainDeliveries101:true,retainProfit101:true,joint:false});
});
test("only differing reopened proposals enter take/skip precision, recall and counterfactual regret",()=>{
  const path=(am,pm,net)=>({actions:[...Array(8).fill("W|W"),am,pm],ledger:{net,served:Number(am.includes("C"))+Number(pm.includes("C"))},fridayNet:[net,0]});
  const previous=path("W|W","W|W",0);
  const offers=[path("C|W","W|W",7),path("E1|W","W|W",-3),path("E1|W","C|W",5),path("E1|W","W|W",-8),
    path("E1|W","C|W",0),previous];
  const cases=offers.map((always,i)=>({family:"fixture",seed:i,fridayStatus:"reopened",previous,always,fit211:previous,return73:always}));
  const paths=[offers[0],offers[1],previous,previous,previous,previous],r=switchEvidence(cases,paths);
  assert.deepEqual(r.decisions,{reopenedWeeks:6,offered:5,taken:2,skipped:3,creditPrecision:0.5,creditRecall:0.5,
    avoidedLossCredits:8,missedGainCredits:5,regretCredits:8});
  assert.equal(r.opportunities.skipped.ties,1);assert.equal(r.opportunities.skipped.netDeliveries,2);
  assert.equal(r.effects.am.netCredits,4);assert.equal(r.examples.skippedWin.seed,2);
});
test("external agents see public warnings and scorecard verification rejects a fabricated Friday result",async()=>{
  const bank=JSON.parse(await readFile(new URL("../docs/data/reopenswitch/validation.json",import.meta.url)));
  let warnings=0;
  const report=await benchmarkReopenSwitch({bank,policy:"wait",split:"validation",createPolicy:()=>(obs,menu)=>{
    assert(!["family","seed","duration","closure","closedAtEnd"].some(key=>Object.hasOwn(obs,key)));
    if(obs.incident.status==="warning"){warnings++;assert.equal(obs.epoch+1,obs.incident.start);}
    return menu.find(a=>a.id==="W|W").id;
  }});
  assert.equal(warnings,256);assert.equal(report.summary.all.friday.agentTotal,0);
  assert.deepEqual(verifyReopenSwitchReport(report,null,bank),report);
  report.summary.all.friday.comparisons.fit211.saved++;
  assert.throws(()=>verifyReopenSwitchReport(report,null,bank),/differs from the verified/);
});
