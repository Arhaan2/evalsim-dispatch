import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadVetoSaveBank, verifyVetoSaveReport} from "../../docs/lib/vetosave-benchmark.js";
import {policyNames} from "../../docs/lib/fridayservice-target.js";
import {traceClosure} from "../../docs/lib/closure-view.js";
import {dispatchText} from "../../docs/lib/overnight-view.js";
import {hash} from "../fleetweek/score-helpers.mjs";
import {count, signed, table, writeSections} from "../fleetweek/render-decisions.mjs";
import {section, writeSampleReport} from "../closure/repair-tables.mjs";
import {renderServiceTarget} from "../fridayservice/render-target.mjs";

const data = new URL("../../docs/data/vetosave/", import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name,data)));
const [results, history, forecastControl] = await Promise.all([read("results.json"),read("history.json"),read("forecast-control.json")]);
const {test:fresh, validation, clean, archive} = results.splits;
const all = fresh.summary.all;
const primary = fresh.fits.find(f => f.seed === results.primarySeed);
const active = fresh.activeFits.find(f => f.seed === results.primarySeed);
assert.equal(forecastControl.bankHash,results.banks.test);
const forecasts=forecastControl.fits.find(f=>f.seed===results.primarySeed).active;
const model = await read("fit-"+results.primarySeed+".json");
const references = {
  parent211:"Frozen aggregate service fit 211", keep73:"Incumbent retention guard 73",
  always:policyNames.always, guard73:"Earlier veto guard 73", previous:policyNames.previous,
  reopen73:policyNames.reopen73, planner:policyNames.planner, fit211:policyNames.fit211,
};
const cohorts = fresh.fits.map(f=>({f,arm:"safety"})).concat(fresh.activeFits.map(f=>({f,arm:"active"})));
const fitName = (f,arm) => (arm==="active"?"Active challenger ":"Safety-first ")+f.seed+(f.seed===results.primarySeed?" · designated":" · secondary");
const int = n => signed(n,0);
const fraction = (n,d) => count(n)+" of "+count(d);
const delta = (n,unit) => n===0 ? "the same number of "+unit : count(Math.abs(n))+(n>0?" more ":" fewer ")+(Math.abs(n)===1?unit.replace(/s$/,""):unit);
const interval = (v,b,n) => signed(v,n)+" ["+b.map(x=>signed(x,n)).join(", ")+"]";
const creditCI = c => interval(c.net,c.net95,4);
const fridayCI = f => interval(f.perWeek,f.perWeek95,6);

const endpoints = [
  ["Earn more than fit 211","netParent","parent211","credit"],
  ["Match or improve fit 211’s Friday deliveries","fridayParent","parent211","friday"],
  ["Earn more than always switching","netAlways","always","credit"],
  ["Deliver more than always switching on Friday","fridayAlways","always","friday"],
];
const passCount = f => endpoints.filter(([,test])=>f.goals[test]).length;
const criteria = ["none of the four tests","one of four tests","two of four tests","three of four tests","all four tests"];
const {mechanism,restoration} = primary;
const historical = history.fits.find(f=>f.seed===results.primarySeed);
const historicalActive = history.activeFits.find(f=>f.seed===results.primarySeed);
const entrants = [
  ...cohorts.map(({f,arm})=>({id:(arm==="active"?"active-":"fit-")+f.seed,name:fitName(f,arm),...f.absolute})),
  ...Object.entries(references).map(([id,name])=>({id,name,...all.scoreboard[id]})),
];
assert.deepEqual(primary.absolute,all.scoreboard.agent);
const challenge = renderServiceTarget({
  page:"vetosave", bankHash:results.banks.test, weeks:all.weeks,
  initial:all.scoreboard.always.fridayTotal, entrants, rateDigits:4,
  presets:[{label:"Match fit 211",minimum:all.scoreboard.parent211.fridayTotal},
    {label:"Match the incumbent",minimum:all.scoreboard.keep73.fridayTotal}],
});

function actionRule(settings) {
  if (settings.inherit) return "The prespecified fallback follows the frozen incumbent on every decision.";
  if (settings.cap==="exact") return "This rule restores a veto only when all 18 possible afternoon freight boards exclude losing a catch.";
  return "This rule allows restoration when the estimated probability of erasing a catch is at most "+Math.round(100*settings.cap)+"%.";
}
const verdict = '<p><strong>On '+count(all.weeks)+' fresh weeks, the safety-first guard '+(model.settings.inherit?"followed the incumbent on every decision. It restored ":"restored ")+
  fraction(mechanism.helpfulRestored,mechanism.helpfulAvailable)+' helpful vetoes and retained '+fraction(mechanism.catchesPreserved,mechanism.catchesAvailable)+' catches.</strong> '+
  'The active challenger restored '+fraction(active.mechanism.helpfulRestored,active.mechanism.helpfulAvailable)+' and kept '+fraction(active.mechanism.catchesPreserved,active.mechanism.catchesAvailable)+
  ' catches. With the same settings, the incumbent forecast restored '+count(forecasts.prior.helpfulRestored)+' and kept '+count(forecasts.prior.catchesPreserved)+
  '. '+(passCount(primary)===passCount(active)?"Both designated fits passed "+criteria[passCount(primary)]+".":"The primary passed "+criteria[passCount(primary)]+", and the active challenger passed "+criteria[passCount(active)]+".")+
  ' <a href="#results">See the earnings and service comparisons ↓</a></p>';
function testTable(f,caption,tableClass){
  return table(caption,["Test","Total difference","Difference per week [paired 95% interval]","Result"],endpoints.map(([label,key,ref,metric])=>{
    const credit=metric==="credit", friday=f.friday.comparisons[ref];
    return [label,int(credit?f.weeklyTotals[ref].netCredits:friday.net),credit?creditCI(f.comparisons[ref]):fridayCI(friday),f.goals[key]?"Met":"Missed"];
  }),tableClass);
}
const tested=testTable(primary,"Four registered tests · safety-first fit 73 minus reference","save-tests");
const activeTested=testTable(active,"Four registered tests · active challenger 73 minus reference","save-active-tests");
function contrast(ref) {
  const credits=primary.weeklyTotals[ref].netCredits, friday=primary.friday.comparisons[ref];
  return "earned "+delta(credits,"credits")+" and delivered "+delta(friday.net,"Friday contracts");
}
const directComparisons=table("Income and Friday service on the same fresh weeks",
  ["Reference","Only primary delivered","Only reference delivered","Net deliveries","Deliveries/week [95% interval]","Net credits","Credits/week [95% interval]"],
  Object.entries(references).map(([k,name])=>{const f=primary.friday.comparisons[k];
    return [name,count(f.saved),count(f.lost),int(f.net),fridayCI(f),int(primary.weeklyTotals[k].netCredits),creditCI(primary.comparisons[k])];
  }),"save-comparisons");
const armSummary=table("Designated fit 73 in each prespecified arm",["Policy","Helpful vetoes restored","Catches kept","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always","Tests met"],
  [[primary,"Safety-first primary"],[active,"Active challenger"]].map(([f,label])=>[label,fraction(f.mechanism.helpfulRestored,f.mechanism.helpfulAvailable),
    fraction(f.mechanism.catchesPreserved,f.mechanism.catchesAvailable),int(f.weeklyTotals.parent211.netCredits),int(f.friday.comparisons.parent211.net),
    int(f.weeklyTotals.always.netCredits),int(f.friday.comparisons.always.net),passCount(f)+" / 4"]),"save-arms");
const armContrasts=table("Active challenger minus safety-first policy at the same seed",["Seed","Net credits","Credits/week [95% interval]","Net Friday deliveries","Deliveries/week [95% interval]"],
  fresh.activeFits.map(f=>{const x=f.vsStrict;return [count(f.seed),int(x.netCredits),creditCI(x.comparison),int(x.friday.net),fridayCI(x.friday)];}),"save-arm-contrasts");
const frozen=table("The incumbent’s starting performance before restoration",["Frozen comparison","Net credits","Credits/week [95% interval]","Friday deliveries","Deliveries/week [95% interval]"],
  [["Incumbent minus fit 211",fresh.keep73VsParent],["Incumbent minus always switching",fresh.keep73VsAlways]].map(([label,x])=>[label,int(x.netCredits),creditCI(x.comparison),int(x.friday.net),fridayCI(x.friday)]),"save-inherited");
const findings='<p>Against the frozen parent, aggregate fit 211, the primary '+contrast("parent211")+
  '. Against taking every offered switch, it '+contrast("always")+'.</p>'+armSummary+tested+section("Inspect the active challenger and its direct comparison with the primary",activeTested+armContrasts)+
  '<p>Three tests require the lower 95% bound to exceed zero. Matching the parent’s Friday deliveries allows a lower bound of zero. The primary '+(primary.strictFridayParent?"also cleared":"missed")+' the separate test for a strict Friday improvement over fit 211. Each week contributes two signed Friday contracts and ten dispatches of earnings.</p>'+
  section("Compare all frozen dispatchers",directComparisons+frozen)+'<p><a href="#controls">Inspect individual decisions ↓</a> · <a href="#history">Revisit the original 17 helpful vetoes and 14 catches ↓</a></p>';
const auditCells=[["All incumbent reversals","eligible"],["Veto restored","restored"],["Reversal kept","leftReversed"]];
function decisionTable(f,caption,tableClass){return table(caption,
  ["New guard’s choice","Weeks","Veto helped service","Veto hurt service","AM/PM exchanges","Net credits if restored","Net deliveries if restored"],
  auditCells.map(([label,k])=>{const g=f.restoration[k];return [label,count(g.weeks),count(g.serviceGains),count(g.serviceLosses),count(g.swaps),int(g.netCredits),int(g.netDeliveries)];}),
  tableClass);}
const coverage=table("Whole-board check and observed catches",["Fit 73","Eligible reversals","Restored","Restorations safe across all 18 boards","Observed catches lost"],
  [[primary,"Safety-first"],[active,"Active challenger"]].map(([f,label])=>[label,count(f.restoration.eligible.weeks),count(f.restoration.restored.weeks),count(f.restoration.restored.certified.weeks),count(f.mechanism.catchesLost)]),"save-certificates");
const examples={restoredHelpful:["A restored veto helped deliveries",true],restoredCatch:["Restoring a veto lost an incumbent catch",true],
  leftHelpful:["A helpful veto stayed reversed",false],leftCatch:["The guard preserved an incumbent catch",false]};
function traces(f){return Object.entries(examples).flatMap(([key,[label,restored]])=>{
  const e=f.restorationExamples[key];
  if(!e)return [];
  assert.deepEqual(e.candidate.actions,(restored?e.parent211:e.keep73).actions);
  const branches=table("Both choices on the same freight",["Friday choice","Friday AM truck routes","AM contract","PM contract","Whole-week net credits"],
    [["Restore parent veto",e.parent211],["Keep incumbent reversal",e.keep73]].map(([label,path])=>{
      const v=traceClosure(e,path.actions);assert.deepEqual(v.ledger,path.ledger);
      return [label,dispatchText(v.trace[8]),v.trace[8].action.served?"Delivered":"Missed",v.trace[9].action.served?"Delivered":"Missed",count(v.ledger.net)];
    }));
  return [section(label+" · week "+e.seed,'<p>The new guard '+(restored?"restored the parent veto.":"kept the incumbent’s reversal.")+'</p>'+branches)];
}).join("");}
const matchedFinding='<p>With the same active settings and the incumbent forecast, the guard restored '+fraction(forecasts.prior.helpfulRestored,forecastControl.helpful)+
  ' helpful vetoes and preserved '+fraction(forecasts.prior.catchesPreserved,forecastControl.catches)+' catches. That forecast earned '+delta(forecasts.prior.netCredits,"credits")+
  ' than the incumbent dispatcher. The fitted forecast restored '+fraction(forecasts.learned.helpfulRestored,forecastControl.helpful)+' and earned '+
  delta(forecasts.learned.netCredits,"credits")+' than the incumbent. <a href="./data/vetosave/forecast-control.json">Inspect the paired forecast replay</a>.</p>';
const activeChange=active.vsStrict;
const controls='<p>A catch is a Friday when reversing the parent’s veto delivers more signed loads. A helpful veto delivers more contracts when the trucks keep the parent’s route. The new guard can change only the '+count(restoration.eligible.weeks)+' weeks on which the incumbent reversed a veto. The decision target requires at least one helpful veto restored and every observed catch preserved. The primary '+(mechanism.joint?"met":"missed")+' that target and the active challenger '+(active.mechanism.joint?"met":"missed")+' it.</p>'+
  '<p>It restored '+count(restoration.restored.weeks)+' of those vetoes, gaining back '+count(mechanism.helpfulRestored)+' helpful decisions and giving up '+count(mechanism.catchesLost)+' catches. Against the incumbent it '+contrast("keep73")+'. The active challenger restored '+count(active.restoration.restored.weeks)+' of the '+count(active.restoration.eligible.weeks)+' eligible vetoes. Compared with the safety-first fit it earned '+delta(activeChange.netCredits,"credits")+' and delivered '+delta(activeChange.friday.net,"Friday contracts")+'.</p>'+matchedFinding+decisionTable(primary,"Safety-first primary · value of restoring the parent’s veto","save-decisions")+
  '<p>The last two columns compare restoring the veto with keeping the incumbent’s reversal. An AM/PM exchange moves service between contracts while keeping the Friday total equal.</p>'+section("Which restorations could preserve catches on every possible board?",'<p>The simulator checks every feasible afternoon freight board before seeing the realized one. This counts a restoration as safe only if it can never erase an incumbent catch on this morning’s truck positions.</p>'+coverage)+traces(primary)+
  section("Inspect the active challenger’s decisions",decisionTable(active,"Active challenger · value of restoring the parent’s veto","save-active-decisions")+traces(active));
const historicalTable=table("Frozen new fits replayed on the preceding edition",
  ["Fit","Helpful vetoes restored (of "+count(history.helpful)+")","Catches retained (of "+count(history.catches)+")","Catches lost","Neutral vetoes restored","Net credits vs incumbent","Net Friday deliveries vs incumbent"],
  [...history.fits.map(f=>({f,arm:"safety"})),...history.activeFits.map(f=>({f,arm:"active"}))].map(({f,arm})=>[fitName(f,arm),count(f.helpfulRestored),count(f.catchesRetained),count(f.catchesLost),count(f.neutralRestored),int(f.creditDeltaVsKeep),int(f.fridayDeltaVsKeep)]),"save-history");
const retrospective='<h3 id="history">The original 17 helpful vetoes and 14 catches</h3><p>The previous bank contained '+count(history.weeks)+' weeks. After freezing the new fits, we replayed the same '+count(history.eligible)+' incumbent reversals. The primary restored '+fraction(historical.helpfulRestored,history.helpful)+' exact helpful vetoes and kept '+fraction(historical.catchesRetained,history.catches)+' exact catches. The active challenger restored '+fraction(historicalActive.helpfulRestored,history.helpful)+' helpful vetoes and kept '+fraction(historicalActive.catchesRetained,history.catches)+' catches.</p>'+historicalTable+
  '<p><a href="./vetokeep.html#controls">Read the earlier study →</a> · <a href="./data/vetosave/history.json">Download the historical decisions</a></p>';
const fits=table("All three training seeds in both registered arms",["Fit","Restored","Helpful vetoes restored","Incumbent catches kept","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always","Tests met"],
  cohorts.map(({f,arm})=>[fitName(f,arm),count(f.restoration.restored.weeks),fraction(f.mechanism.helpfulRestored,f.mechanism.helpfulAvailable),fraction(f.mechanism.catchesPreserved,f.mechanism.catchesAvailable),
    int(f.weeklyTotals.parent211.netCredits),int(f.friday.comparisons.parent211.net),int(f.weeklyTotals.always.netCredits),int(f.friday.comparisons.always.net),passCount(f)+" / 4"]),"save-fits");
const ablation=table("Trained estimates minus the incumbent forecast at identical settings",["Fit","Different decisions","Net credits","Credits/week [95% interval]","Net Friday contracts","Deliveries/week [95% interval]"],
  cohorts.map(({f,arm})=>{const m=f.matchedPrior.trainedVsPrior;
    return [fitName(f,arm),count(f.matchedPrior.changedVsPrior),int(m.netCredits),creditCI(m.comparison),int(m.friday.net),fridayCI(m.friday)];}),"save-matched");
const contexts=table("Primary differences by ending and control bank",["Bank or Friday ending","Weeks","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always"],
  [["Fresh",all],["Stable Friday hub",fresh.summary.byEnding.stable],["Turning Friday hub",fresh.summary.byEnding.turn],
   ["Development",validation.summary.all],["Clean depots",clean.summary.all],["Double-return archive",archive.summary.all]]
    .map(([label,s])=>[label,count(s.weeks),int(s.weeklyTotals.parent211.netCredits),int(s.friday.comparisons.parent211.net),int(s.weeklyTotals.always.netCredits),int(s.friday.comparisons.always.net)]));
const chosen = (rows,settings) => rows.find(r=>JSON.stringify(r.settings)===JSON.stringify(settings));
const activeScreen=chosen(model.screening.candidates,model.activeSettings);
const activeConfirm=chosen(model.confirmation.results,model.activeSettings);
const selectionRows=[["Screening",activeScreen],["Confirmation",activeConfirm]].filter(([,row])=>row).map(([name,row])=>[name,count(row.cancelled),count(row.restored),count(row.erased),int(row.netGuard)]);
const selection=table("Active challenger 73 before the fresh bank was opened",["Held-out training stage","Restored","Helpful vetoes restored","Incumbent catches lost","Net credits vs incumbent"],selectionRows);
const training='<p>The guard learns from paired Friday dispatches. It estimates whether restoring a veto saves a signed load, costs an incumbent catch, or changes earnings. Training gives errors on the catch-loss estimate four times the weight of the other outcomes. At dispatch time it uses the morning bulletin, recent demand and legal routes to compare 18 possible afternoon boards.</p>'+
  '<p>Each fit trained on '+count(model.training.weeks)+' weeks. For fit 73 this supplied '+count(model.training.natural.reversals)+' eligible reversals at natural truck positions and '+count(model.training.extra.reversals)+' at additional training placements. One held-out set of '+count(model.screening.weeks)+' weeks screened '+count(model.screening.candidates.length)+' candidate rules. A separate set of '+count(model.confirmation.weeks)+' weeks checked the nominated safety-first rule. To qualify, it had to restore helpful vetoes, avoid losing an incumbent catch and match the incumbent’s earnings in both sets. '+count(model.screening.nomination.qualified)+' of '+count(model.screening.candidates.length)+' rules cleared the safety-first screen for fit 73.</p>'+
  '<p><strong>Safety-first fit 73.</strong> '+actionRule(model.settings)+' <strong>Active challenger 73.</strong> '+actionRule(model.activeSettings)+' A predicted probability cap or zero losses on a sample offers weaker protection than checking all 18 outcomes for a given decision.</p>'+section("Inspect training-stage evidence for the active challenger",selection);
const activeAblation=active.matchedPrior.trainedVsPrior;
const ablationFinding=activeAblation.comparison.net95[0]<=0&&activeAblation.comparison.net95[1]>=0&&activeAblation.friday.perWeek95[0]<=0&&activeAblation.friday.perWeek95[1]>=0?" Both paired intervals included zero.":"";
const methods='<p>The registered primary is fit '+results.primarySeed+'. Fits 101 and 211 are independent replications. The fresh bank has 16 unseen freight schedules. Both the safety-first and active challenger settings were fixed before scoring. Each paired 95% interval uses 2,000 resamples of complete weeks within schedule and preserves the two signed Friday contracts in each week.</p>'+training+fits+
  '<h3>What did the trained estimates add?</h3><p>The control keeps the selected decision settings and replaces the newly trained estimates with the incumbent guard’s frozen forecast. The primary changed '+count(primary.matchedPrior.changedVsPrior)+' decisions relative to this control. The active challenger changed '+count(active.matchedPrior.changedVsPrior)+' decisions, earning '+delta(activeAblation.netCredits,"credits")+' and delivering '+delta(activeAblation.friday.net,"Friday contracts")+' relative to the matched forecast.'+ablationFinding+'</p>'+ablation+
  section("Inspect the ending patterns and control banks",contexts);
const feature='<article class="latest-study" id="vetosave" aria-labelledby="vetosave-title"><div><h2 id="vetosave-title">Restoring Friday vetoes</h2><p>Can a guard undo the incumbent’s mistakes while keeping its delivery saves? On fresh weeks it restored '+fraction(mechanism.helpfulRestored,mechanism.helpfulAvailable)+' helpful vetoes, preserved '+fraction(mechanism.catchesPreserved,mechanism.catchesAvailable)+' catches and passed '+criteria[passCount(primary)]+'. The active challenger restored '+fraction(active.mechanism.helpfulRestored,active.mechanism.helpfulAvailable)+' and preserved '+fraction(active.mechanism.catchesPreserved,active.mechanism.catchesAvailable)+' catches. Keeping the incumbent forecast with the same active rule restored '+count(forecasts.prior.helpfulRestored)+' helpful vetoes and kept '+count(forecasts.prior.catchesPreserved)+' catches.</p></div>'+
  '<figure class="load-distribution"><figcaption>Primary guard on '+count(all.weeks)+' fresh weeks</figcaption>'+
  [["Credits vs fit 211",int(primary.weeklyTotals.parent211.netCredits)],["Friday deliveries vs fit 211",int(primary.friday.comparisons.parent211.net)],["Friday deliveries vs always",int(primary.friday.comparisons.always.net)]]
  .map(([label,value])=>'<div class="load-bin"><strong>'+label+'</strong><span>'+value+'</span></div>').join("")+'</figure>'+
  '<nav aria-label="Restoring Friday vetoes"><a href="./vetosave.html#challenge">Set a service target →</a><a href="./vetosave.html#results">Read the four tests →</a><a href="./vetosave.html#controls">Inspect the restorations →</a><a href="./vetosave.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("vetosave","vetosave.html",{verdict,challenge,results:findings,controls:controls+retrospective,methods});
await writeSections("vetosave","studies.html",{feature});
const bank=await loadVetoSaveBank("validation",async(name,sha)=>{
  const bytes=await readFile(new URL(name,data));assert.equal(hash(bytes),sha);return JSON.parse(bytes);
},results.banks.validation);
await writeSampleReport(data,results.suite,validation,"EvalSim veto restoration fleet",verifyVetoSaveReport,bank);
