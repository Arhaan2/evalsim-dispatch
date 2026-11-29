import test from "node:test";
import assert from "node:assert/strict";
import {FORECAST_DEFAULT_CARD_VERSION,VETO_SAVE_CARD_VERSION,VETO_KEEP_CARD_VERSION,VETO_GUARD_CARD_VERSION,FRIDAY_SERVICE_CARD_VERSION,REOPEN_SWITCH_CARD_VERSION,FRIDAY_RETURN_CARD_VERSION,FRIDAY_GUARD_CARD_VERSION,PREPOSITION_CARD_VERSION,SWITCH_COST_CARD_VERSION,ADD_GUARD_CARD_VERSION,MOVE_RECALL_CARD_VERSION,LONG_MOVE_CARD_VERSION,SHORT_DEFAULT_CARD_VERSION,scorecardBaselines,LONG_REPAIR_CARD_VERSION,makeCard,cardURL,parseCardHash,exportCard,cardMarkup,representativeWeeks} from "../docs/lib/closure-scorecard.js";
import {createClosureWeek} from "../docs/lib/closure-world.js";
import {replayWeek} from "../docs/lib/closure-view.js";

const config={family:"steady-market",seed:11,closure:{starts:[2],durations:[2]}};
function play(pick) {
  const sim=createClosureWeek(config), actions=[];
  while (!sim.done) {
    const id=pick(sim.legalActions());
    actions.push(id);sim.step(id);
  }
  return {actions,ledger:sim.ledger};
}
const wait=play(()=>"W|W"), greedy=play(menu=>menu.reduce((best,a)=>a.net>best.net?a:best).id);
const reference={...config,planner:wait,flatRisk:greedy,rl:greedy};
const pair={net:1,net95:[-1,3],servicePP:0,service95:[-.25,.25],wins:1,losses:0,ties:0};
function makeReport(choice=greedy) {
  return {policy:'Snow 🚚 <img src=x onerror=alert(1)>',split:"validation",cases:[{...config,...choice}],
    summary:{all:{weeks:1,policies:{agent:{net:choice.ledger.net,onTime:10*choice.ledger.served}},
      comparisons:{flatRisk:pair,planner:choice===wait?{...pair,wins:0,ties:1}:pair}}}};
}
const bank={cases:[reference]}, digest="1".repeat(64);
test("closure scorecard links preserve names, intervals, both bank fingerprints and reproducible actions",()=>{
  const card=makeCard(makeReport(),bank,digest,"2".repeat(64));
  const link=new URL(cardURL(card));assert.equal(link.pathname,"/evalsim-dispatch/closure.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(reference,card.examples[0].actions);
  assert.deepEqual(week.ledgers,[greedy.ledger,wait.ledger,greedy.ledger,greedy.ledger]);
  assert.equal(week.rounds.length,10);
  assert(week.rounds.some(r=>r[1].includes("will close")));
  assert(week.rounds.some(r=>r[1].includes("repairs")));
  const html=exportCard(card,[week]);
  assert(!html.includes("<img"));assert(!html.includes("<script"));assert(html.includes("&lt;img"));
  assert(html.includes("Constant penalty"));assert(html.includes("Original JSON"));assert(html.includes("Self-benchmarked"));
  assert(cardMarkup(card,[week],true).includes("replayed the full report"));
  assert(html.includes("sender reports the aggregate"));
});
test("loss and win examples use nearest median and break ties by manifest order",()=>{
  const gaps=[-1,9,8,-4,10,0,-2,7,-10];
  const report={cases:gaps.map((net,i)=>({ledger:{net},actions:[i]}))};
  const b={cases:gaps.map(()=>({planner:{ledger:{net:0}}}))};
  assert.deepEqual(representativeWeeks(report,b).map(r=>r.i),[1,3]);
});
test("all-tie report has an explicit empty example set and rejects malformed or inconsistent links",()=>{
  const c=makeCard(makeReport(wait),bank,digest,digest);
  assert.deepEqual(c.examples,[]);assert(cardMarkup(c,[],false).includes("Every week tied"));
  for (const edit of [{v:"old"},{split:"toString"},{n:2},{reportHash:"x"},{counts:[1,0,0]}]) {
    assert.throws(()=>cardURL({...c,...edit}));
  }
  assert.throws(()=>parseCardHash("#card="+"a".repeat(6500)));
  const bad=structuredClone(makeCard(makeReport(),bank,digest,digest));
  bad.examples[0].actions[0]="<script>";
  assert.throws(()=>cardURL(bad));
});

test("long-repair scorecards link to their own release and label the correct replay policy",()=>{
  const card=makeCard(makeReport(),bank,digest,digest,LONG_REPAIR_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/longrepair.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const page=exportCard(card,[replayWeek(reference,card.examples[0].actions)]);
  assert(page.includes("Long-repair RL"));
  assert(page.includes("longrepair.html#own-agent"));
  assert(page.includes("longrepair-v1.0.0"));
  assert(!page.includes("<img"));
});

test("short-default scorecards bind their third comparison to a replayable short-trained default",()=>{
  const report=makeReport();
  report.summary.all.comparisons.shortGate={...pair,net:-1};
  const enriched={...reference,shortGate:wait};
  const card=makeCard(report,{cases:[enriched]},digest,digest,SHORT_DEFAULT_CARD_VERSION);
  assert.equal(card.comparisons.length,3);
  assert.equal(card.comparisons[2][0],-1);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/shortdefault.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(enriched,card.examples[0].actions,scorecardBaselines(card.v));
  assert.deepEqual(week.ledgers,[greedy.ledger,wait.ledger,greedy.ledger,wait.ledger,greedy.ledger]);
  assert(exportCard(card,[week]).includes("Short-trained default · credits/week"));
  assert.throws(()=>cardURL({...card,comparisons:card.comparisons.slice(0,2)}));
  assert.throws(()=>cardURL({...card,v:LONG_REPAIR_CARD_VERSION}));
});

test("long-move links use their own release route, replay label and three reference comparisons",()=>{
  const report=makeReport();
  report.summary.all.comparisons.shortGate=pair;
  const card=makeCard(report,bank,digest,digest,LONG_MOVE_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/longmove.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek({...reference,shortGate:wait},card.examples[0].actions,scorecardBaselines(card.v));
  const page=exportCard(card,[week]);
  assert(page.includes("Long-move RL"));
  assert(page.includes("Short-trained default · credits/week"));
  assert(page.includes("longmove.html#own-agent"));
});

test("move-recall scorecard includes the previous detector in its own versioned comparison and week replay",()=>{
  const report=makeReport();
  Object.assign(report.summary.all.comparisons,{shortGate:pair,previous:{...pair,net:-1}});
  const row={...reference,shortGate:wait,previous:greedy}, ref={cases:[row]};
  const card=makeCard(report,ref,digest,digest,MOVE_RECALL_CARD_VERSION);
  assert.equal(card.comparisons.length,4);
  assert.equal(card.comparisons[3][0],-1);
  const url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/moverecall.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,scorecardBaselines(card.v));
  assert.deepEqual(week.ledgers,[greedy.ledger,wait.ledger,greedy.ledger,wait.ledger,greedy.ledger,greedy.ledger]);
  const html=exportCard(card,[week]);
  assert(html.includes("Previous detector · credits/week"));
  assert(html.includes("Move-recall RL"));
  assert.throws(()=>cardURL({...card,v:LONG_MOVE_CARD_VERSION}));
});

test("switch-cost scorecards compare with the move-recall release and keep their own weekly ledger",()=>{
  const report=makeReport();
  Object.assign(report.summary.all.comparisons,{shortGate:pair,previous:{...pair,net:-3}});
  const row={...reference,shortGate:wait,previous:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,SWITCH_COST_CARD_VERSION);
  assert.equal(card.comparisons[3][0],-3);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/switchcost.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(row,card.examples[0].actions,scorecardBaselines(card.v));
  const html=exportCard(card,[week]);
  assert(html.includes("Move-recall RL · credits/week"));
  assert(html.includes("Switch-cost RL"));
  assert(html.includes("switchcost.html#own-agent"));
  assert(!html.includes("<img"));
});

test("fit 73 guard scorecards preserve both predecessor comparisons in HTML and replay",()=>{
  const report=makeReport();
  Object.assign(report.summary.all.comparisons,{shortGate:pair,previous:{...pair,net:-3},original:{...pair,net:2}});
  const row={...reference,shortGate:wait,previous:greedy,original:wait};
  const card=makeCard(report,{cases:[row]},digest,digest,ADD_GUARD_CARD_VERSION);
  assert.deepEqual(card.comparisons.slice(3).map(r=>r[0]),[-3,2]);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/addguard.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(row,card.examples[0].actions,scorecardBaselines(card.v));
  assert.deepEqual(week.ledgers,[greedy.ledger,wait.ledger,greedy.ledger,wait.ledger,greedy.ledger,wait.ledger,greedy.ledger]);
  const html=exportCard(card,[week]);
  assert(html.includes("Frozen fit 73 · credits/week") && html.includes("Move-recall RL · credits/week"));
  assert(html.includes("addguard.html#own-agent"));
  assert.throws(()=>cardURL({...card,v:SWITCH_COST_CARD_VERSION}));
});

test("Friday delivery scorecards share all four reference routes through their own study",()=>{
  const report=makeReport();
  Object.assign(report.summary.all.comparisons,{shortGate:pair,previous:{...pair,net:-3}});
  const row={...reference,shortGate:wait,previous:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,PREPOSITION_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/preposition.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(row,card.examples[0].actions,scorecardBaselines(card.v));
  assert.deepEqual(week.ledgers,[greedy.ledger,wait.ledger,greedy.ledger,wait.ledger,greedy.ledger,greedy.ledger]);
  const html=exportCard(card,[week]);
  assert(html.includes("Frozen fit 73 · credits/week") && html.includes("Preposition RL"));
  assert(html.includes("preposition.html#own-agent"));
});

test("Friday protection scorecards carry exact Friday counts and reproduce both signed loads",()=>{
  const report=makeReport(), comparisons=report.summary.all.comparisons;
  Object.assign(comparisons,{fit211:pair,frozen73:pair,previous:{...pair,net:-3}});
  const baselineKeys=scorecardBaselines(FRIDAY_GUARD_CARD_VERSION);
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(baselineKeys.map(k=>[k,{saved:1,lost:0,perWeek:1,perWeek95:[1,1]}]))};
  const row={...reference,fit211:wait,frozen73:greedy,previous:wait};
  const card=makeCard(report,{cases:[row]},digest,digest,FRIDAY_GUARD_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/fridayguard.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(row,card.examples[0].actions,baselineKeys);
  assert.equal(week.friday.length,6);
  assert(week.friday.every(friday=>friday.length===2));
  const html=exportCard(card,[week]);
  assert(html.includes("Friday AM") && html.includes("Friday PM") && html.includes("Frozen fit 211") && html.includes("Frozen fit 101"));
  assert(html.includes("fridayguard.html#own-agent") && html.includes("Friday contracts served by only one dispatcher"));
  assert.throws(()=>cardURL({...card,friday:{...card.friday,total:0}}));
  assert.throws(()=>cardURL({...card,friday:{total:1,counts:[]}}));
});

test("Friday morning cards compare signed contracts, the incumbent and the previous Friday guard",()=>{
  const report=makeReport(), keys=scorecardBaselines(FRIDAY_RETURN_CARD_VERSION);
  Object.assign(report.summary.all.comparisons,{previous:pair,fit211:pair,frozen73:pair,guard73:pair,rl:pair});
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(key=>[key,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,frozen73:greedy,guard73:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,FRIDAY_RETURN_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/fridayreturn.html");
  assert.deepEqual(parseCardHash(link.hash), card);
  assert.throws(()=>cardURL({...card,v:FRIDAY_GUARD_CARD_VERSION}));
  const week=replayWeek(row,card.examples[0].actions,keys);
  const html=exportCard(card,[week]);
  assert.equal(week.friday.length,7);
  for(const text of ["Friday AM","Friday PM","Friday morning RL","Previous Friday guard","fridayreturn.html#own-agent"])assert(html.includes(text));
});

test("reopened-depot cards compare the same weeks with both unconditional switching policies",()=>{
  const report=makeReport(),keys=scorecardBaselines(REOPEN_SWITCH_CARD_VERSION);
  Object.assign(report.summary.all.comparisons,{previous:pair,fit211:pair,always:pair,return73:pair,rl:pair});
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(key=>[key,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,return73:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,REOPEN_SWITCH_CARD_VERSION);
  const link=new URL(cardURL(card));
  assert.equal(link.pathname,"/evalsim-dispatch/reopenswitch.html");
  assert.deepEqual(parseCardHash(link.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  assert.equal(week.friday.length,7);
  for(const word of ["Friday AM","Friday PM","Reopened switch RL","Always take the reopened offer","Unrestricted Friday morning fit 73","never switch","reopenswitch.html#own-agent"])assert(html.includes(word));
});


test("Friday service scorecards carry both Friday outcomes and the frozen reopening gate",()=>{
  const report=makeReport(),keys=scorecardBaselines(FRIDAY_SERVICE_CARD_VERSION);
  for(const key of keys)report.summary.all.comparisons[key]=pair;
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(key=>[key,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,reopen73:wait};
  const card=makeCard(report,{cases:[row]},digest,digest,FRIDAY_SERVICE_CARD_VERSION);
  const url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/fridayservice.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  for(const caption of ["Friday service RL","Frozen reopening fit 73","Always take the reopened offer","Friday AM","Friday PM"])assert(html.includes(caption));
});


test("veto guard scorecards distinguish the frozen parent and the new challenge bank",()=>{
  const report=makeReport(),keys=scorecardBaselines(VETO_GUARD_CARD_VERSION);
  for(const key of keys)report.summary.all.comparisons[key]=pair;
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(k=>[k,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,reopen73:wait,parent211:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,VETO_GUARD_CARD_VERSION),url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/vetoguard.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  for(const word of ["Veto guard RL","Frozen aggregate service fit 211","Always take the reopened offer","Friday AM","Friday PM"])assert(html.includes(word));
});

test("veto retention scorecards distinguish the previous veto guard and the parent",()=>{
  const report=makeReport(),keys=scorecardBaselines(VETO_KEEP_CARD_VERSION);
  for(const key of keys)report.summary.all.comparisons[key]=pair;
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(k=>[k,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,reopen73:wait,parent211:greedy,guard73:wait};
  const card=makeCard(report,{cases:[row]},digest,digest,VETO_KEEP_CARD_VERSION),url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/vetokeep.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  for(const word of ["New veto guard","Previous veto guard fit 73","Frozen aggregate service fit 211","Always take the reopened offer","Friday AM","Friday PM"])assert(html.includes(word));
});

test("veto restoration scorecards distinguish both earlier guards from the parent",()=>{
  const report=makeReport(),keys=scorecardBaselines(VETO_SAVE_CARD_VERSION);
  for(const key of keys)report.summary.all.comparisons[key]=pair;
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(k=>[k,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,reopen73:wait,parent211:greedy,guard73:wait,keep73:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,VETO_SAVE_CARD_VERSION),url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/vetosave.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  for(const word of ["Veto restoration guard","Frozen veto retention guard 73","Earlier veto guard fit 73","Frozen aggregate service fit 211","Always take the reopened offer","Friday AM","Friday PM"])assert(html.includes(word));
});

test("forecast scorecards compare learned overrides to both the default and always overriding",()=>{
  const report=makeReport(),keys=scorecardBaselines(FORECAST_DEFAULT_CARD_VERSION);
  for(const key of keys)report.summary.all.comparisons[key]=pair;
  report.summary.all.friday={agentTotal:1,comparisons:Object.fromEntries(keys.map(k=>[k,{saved:1,lost:0,perWeek95:[1,1]}]))};
  const row={...reference,previous:wait,fit211:wait,always:greedy,reopen73:wait,parent211:greedy,guard73:wait,keep73:greedy,forecast:wait,alwaysChallenge:greedy};
  const card=makeCard(report,{cases:[row]},digest,digest,FORECAST_DEFAULT_CARD_VERSION),url=new URL(cardURL(card));
  assert.equal(url.pathname,"/evalsim-dispatch/forecastdefault.html");
  assert.deepEqual(parseCardHash(url.hash),card);
  const week=replayWeek(row,card.examples[0].actions,keys),html=exportCard(card,[week]);
  for(const word of ["Forecast override agent","Frozen previous forecast","Always override the forecast","Frozen veto retention guard 73","Earlier veto guard fit 73","Frozen aggregate service fit 211","Always take the reopened offer","Friday AM","Friday PM"])assert(html.includes(word));
});
