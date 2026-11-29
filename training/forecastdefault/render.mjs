import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadForecastDefaultBank, verifyForecastDefaultReport} from "../../docs/lib/forecastdefault-benchmark.js";
import {policyNames} from "../../docs/lib/fridayservice-target.js";
import {traceClosure} from "../../docs/lib/closure-view.js";
import {dispatchText} from "../../docs/lib/overnight-view.js";
import {hash} from "../fleetweek/score-helpers.mjs";
import {count, signed, table, writeSections} from "../fleetweek/render-decisions.mjs";
import {section, writeSampleReport} from "../closure/repair-tables.mjs";
import {renderServiceTarget} from "../fridayservice/render-target.mjs";

const data = new URL("../../docs/data/forecastdefault/", import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name,data)));
const [study,history] = await Promise.all([read("results.json"),read("historical.json")]);
const {test:fresh,validation,clean,archive} = study.splits;
const all = fresh.summary.all;
const primary = fresh.fits.find(f=>f.seed===study.primarySeed);
const model = await read("fit-"+study.primarySeed+".json");
const names = {
  forecast:"Previous forecast",parent211:"Frozen aggregate fit 211",always:policyNames.always,
  alwaysChallenge:"Always override the forecast",keep73:"Frozen veto retention guard 73",guard73:"Earlier veto guard 73",
  previous:policyNames.previous,reopen73:policyNames.reopen73,planner:policyNames.planner,fit211:policyNames.fit211,
};
const diagnostic = fresh.diagnosticFits.find(f=>f.seed===study.primarySeed);
const cohort = [...fresh.fits,...fresh.diagnosticFits];
const name = f => (fresh.diagnosticFits.includes(f)?"Diagnostic ":"Deployed ")+f.seed+(f.seed===study.primarySeed?" · designated":" · secondary");
const int = n => signed(n,0);
const part = (n,total) => count(n)+" of "+count(total);
function difference(n,unit) {
  if(n===0)return "the same number of "+unit;
  return count(Math.abs(n))+(n>0?" more ":" fewer ")+(Math.abs(n)===1?unit.replace(/s$/,""):unit);
}
const interval = (v,range,n) => signed(v,n)+" ["+range.map(q=>signed(q,n)).join(", ")+"]";
const creditCI = c => interval(c.net,c.net95,5);
const serviceCI = f => interval(f.perWeek,f.perWeek95,6);
const endpoints=[
  ["Earn more than fit 211","netParent","parent211","credits"],["Deliver more Friday contracts than fit 211","fridayParent","parent211","deliveries"],
  ["Earn more than always switching","netAlways","always","credits"],["Deliver more Friday contracts than always switching","fridayAlways","always","deliveries"],
];
const passCount=f=>endpoints.filter(([,k])=>f.goals[k]).length;
const passed=["none of the four tests","one of four tests","two of four tests","three of four tests","all four tests"];
const entrants=[...fresh.fits.map(f=>({id:"fit-"+f.seed,name:name(f),...f.absolute})),
  ...fresh.diagnosticFits.map(f=>({id:"diagnostic-"+f.seed,name:name(f),...f.absolute})),
  ...Object.entries(names).map(([id,name])=>({id,name,...all.scoreboard[id]}))];
assert.deepEqual(primary.absolute,all.scoreboard.agent);
const challenge=renderServiceTarget({page:"forecastdefault",bankHash:study.banks.test,weeks:all.weeks,
  initial:all.scoreboard.always.fridayTotal,entrants,rateDigits:4,presets:[
    {label:"Match the previous forecast",minimum:all.scoreboard.forecast.fridayTotal},
    {label:"Match fit 211",minimum:all.scoreboard.parent211.fridayTotal},
  ]});
const m=primary.mechanism;
const relative=(f,ref)=>"earned "+difference(f.weeklyTotals[ref].netCredits,"credits")+" and delivered "+difference(f.friday.comparisons[ref].net,"Friday contracts");
const primaryVs=ref=>relative(primary,ref);
const headline=primary.overrides.changed.weeks===0
  ? "the primary followed the previous forecast on all "+count(primary.overrides.eligible.weeks)+" eligible decisions"
  : "the primary changed "+part(primary.overrides.changed.weeks,primary.overrides.eligible.weeks)+" eligible decisions and "+primaryVs("forecast")+" compared with the default";
const inheritedWins=primary.overrides.changed.weeks===0&&primary.goals.netAlways&&primary.goals.fridayAlways;
const attribution=inheritedWins
  ? "The previous forecast therefore accounts for both wins over always switching, with "+count(primary.weeklyTotals.always.netCredits)+" more credits and "+count(primary.friday.comparisons.always.net)+" more Friday deliveries."
  : "Against always switching, it "+primaryVs("always")+".";
const verdict='<p><strong>On '+count(all.weeks)+' fresh weeks, '+headline+' and retained '+part(m.catchesPreserved,m.catchesAvailable)+' catches.</strong> '+
  attribution+' Against fit 211, it '+primaryVs("parent211")+'. <a href="#results">Read the four tests ↓</a></p>';
const mainArms=table("Designated seed 73 on the same fresh weeks",["Policy","Overrides","Default catches kept","Credits vs previous forecast","Friday deliveries vs previous forecast","Tests met"],
  [primary,diagnostic].map(f=>[name(f),count(f.overrides.changed.weeks),part(f.mechanism.catchesPreserved,f.mechanism.catchesAvailable),int(f.weeklyTotals.forecast.netCredits),int(f.friday.comparisons.forecast.net),passCount(f)+" / 4"]),"forecast-arms");
const tested=table("Four registered tests · override fit 73 minus reference",["Test","Total difference","Difference/week [paired 95% interval]","Result"],
  endpoints.map(([label,key,ref,metric])=>{
    const credit=metric==="credits",f=primary.friday.comparisons[ref];
    return [label,int(credit?primary.weeklyTotals[ref].netCredits:f.net),credit?creditCI(primary.comparisons[ref]):serviceCI(f),primary.goals[key]?"Met":"Missed"];
  }),"forecast-tests");
const comparisons=table("All frozen policies on identical weeks",["Reference","Agent alone served","Reference alone served","Net Friday deliveries","Deliveries/week [95% interval]","Net credits","Credits/week [95% interval]"],
  Object.entries(names).map(([k,label])=>{const f=primary.friday.comparisons[k];return [label,count(f.saved),count(f.lost),int(f.net),serviceCI(f),int(primary.weeklyTotals[k].netCredits),creditCI(primary.comparisons[k])];}),"forecast-comparisons");
const start=table("The previous forecast and unconditional overrides on the fresh bank",["Frozen comparison","Net credits","Credits/week [95% interval]","Net Friday deliveries","Deliveries/week [95% interval]"],
  [["Previous forecast minus fit 211",fresh.forecastVsParent],["Previous forecast minus always switching",fresh.forecastVsAlways],["Always override minus previous forecast",fresh.challengeVsForecast]].map(([label,x])=>[label,int(x.netCredits),creditCI(x.comparison),int(x.friday.net),serviceCI(x.friday)]));
const jointPass=primary.goals.joint&&m.preservesCatches;
const parentCredit=primary.comparisons.parent211.net95, parentFriday=primary.friday.comparisons.parent211.perWeek95;
const interpretParent=parentCredit[1]<0 && parentFriday[0]<=0 && parentFriday[1]>=0
  ? "Against fit 211, the earnings interval was wholly negative. The delivery interval included zero."
  : "The interval table gives the paired differences against both references.";
const findings='<p>Compared with fit 211, the primary '+primaryVs("parent211")+'. Compared with taking every switch, it '+primaryVs("always")+
  '. All four tests require the lower bound of the paired 95% interval to exceed zero. Earnings cover all ten dispatches in the week, including empty miles and missed-contract fees.</p>'+mainArms+tested+
  '<p>'+interpretParent+' We also checked whether the agent retained every specific catch made by the previous forecast. The primary '+(jointPass?"met":"missed")+' the combined condition of preserving every observed catch and clearing all four intervals.</p>'+
  section("Compare all dispatchers and the default’s starting results",comparisons+start)+'<p><a href="#controls">Inspect the Friday decisions ↓</a> · <a href="#history">Revisit the previous bank ↓</a></p>';
function catchSummary(f){const g=f.mechanism;
  return [name(f),part(g.catchesPreserved,g.catchesAvailable),count(g.catchesLost),part(g.beneficialRestoresPreserved,g.beneficialRestoresAvailable),part(g.beneficialHoldsPreserved,g.beneficialHoldsAvailable),
    count(g.exactSaved),count(g.exactLost),count(g.swapWeeks),count(g.weeksLosingService)];
}
const catches=table("Catch identities, Friday contracts and swaps",["Fit","Default catches kept","Default catches lost","Helpful prior restorations kept","All helpful vetoes kept","Only new agent delivered","Only default delivered","AM/PM swaps","Weeks with fewer deliveries"],
  cohort.map(catchSummary),"forecast-catches");
const controlsIntro='<p>A catch occurs when the default accepts an offered route and serves more Friday contracts than the parent’s veto would have served. A helpful prior restoration occurs when the default reinstates a veto and serves more than the earlier retention guard. We followed those decisions week by week.</p>'+catches+
  '<p>“Only new agent delivered” and “Only default delivered” compare the exact morning and afternoon contracts. A swap exchanges the signed load served in the morning for the one served in the afternoon, or vice versa.</p>';

const fits=table("Deployed and diagnostic policies for each training seed",["Fit","Net credits vs default","Friday deliveries vs default","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always","Tests met"],
  cohort.map(f=>[name(f),int(f.weeklyTotals.forecast.netCredits),int(f.friday.comparisons.forecast.net),int(f.weeklyTotals.parent211.netCredits),
    int(f.friday.comparisons.parent211.net),int(f.weeklyTotals.always.netCredits),int(f.friday.comparisons.always.net),passCount(f)+" / 4"]),"forecast-fits");
const splits=table("Performance by ending and control bank",["Weeks","Count","Net credits vs previous forecast","Friday deliveries vs previous forecast","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always"],
  [["Fresh",all],["Stable Friday hub",fresh.summary.byEnding.stable],["Turning Friday hub",fresh.summary.byEnding.turn],["Development",validation.summary.all],
    ["Clean depots",clean.summary.all],["Double-return archive",archive.summary.all]].map(([label,s])=>[label,count(s.weeks),
    int(s.weeklyTotals.forecast.netCredits),int(s.friday.comparisons.forecast.net),int(s.weeklyTotals.parent211.netCredits),int(s.friday.comparisons.parent211.net),int(s.weeklyTotals.always.netCredits),int(s.friday.comparisons.always.net)]));
const methodsIntro='<p>Aggregate fit 211 can veto a Friday morning route after a depot reopens. The default uses the previous forecast to choose between keeping the veto and taking the offer. On either path, the trucks face the same afternoon freight. Overriding changes the route, with its ordinary travel costs and contract payments.</p>'+
  '<p>Fit '+study.primarySeed+' was the designated primary before training. Each paired 95% interval uses 2,000 resamples of complete weeks within 16 fixed, previously unseen schedules. Zero differences count in every comparison.</p>'+fits;

const featureText=primary.overrides.changed.weeks===0
  ? "The primary kept the previous forecast on all "+count(primary.overrides.eligible.weeks)+" eligible decisions and retained "+part(m.catchesPreserved,m.catchesAvailable)+" catches. "+attribution+" Against fit 211, it "+primaryVs("parent211")+"."
  : "The primary changed "+part(primary.overrides.changed.weeks,primary.overrides.eligible.weeks)+" eligible decisions, retained "+part(m.catchesPreserved,m.catchesAvailable)+" catches and passed "+passed[passCount(primary)]+".";
const feature='<article class="latest-study" id="forecastdefault" aria-labelledby="forecastdefault-title"><div><h2 id="forecastdefault-title">When to override the forecast</h2><p>'+featureText+'</p></div>'+
  '<figure class="load-distribution"><figcaption>Fit '+study.primarySeed+' on '+count(all.weeks)+' weeks</figcaption>'+
  [["Overrides",count(primary.overrides.changed.weeks)],["Friday deliveries vs fit 211",int(primary.friday.comparisons.parent211.net)],["Friday deliveries vs always",int(primary.friday.comparisons.always.net)]]
    .map(([label,v])=>'<div class="load-bin"><strong>'+label+'</strong><span>'+v+'</span></div>').join("")+'</figure>'+
  '<nav aria-label="When to override the forecast"><a href="./forecastdefault.html#challenge">Set a service target →</a><a href="./forecastdefault.html#results">Read the four tests →</a><a href="./forecastdefault.html#controls">Inspect the overrides →</a><a href="./forecastdefault.html#own-agent">Benchmark your agent →</a></nav></article>';

const groupNames = [
  ["Any genuine veto","eligible"],["Previous forecast followed","unchanged"],["Previous forecast overridden","changed"],
  ["Override took the offer","takeOffer"],["Override kept the parent veto","restoreParent"],
];
function decisionTable(f,title,css) {
  return table(title,["Decisions","Weeks","Earned more","Earned less","Net credits","Friday service rose","Friday service fell","Net Friday deliveries"],
    groupNames.map(([label,k])=>{const g=f.overrides[k];return [label,count(g.weeks),count(g.creditWins),count(g.creditLosses),int(g.netCredits),
      count(g.serviceGains),count(g.serviceLosses),int(g.netDeliveries)];}),css);
}
const exampleLabels=[
  ["overrideWin","An override gained earnings and kept service"],["overrideLoss","An override lost earnings or service"],["overrideTie","An override matched both earnings and service"],
  ["catchLost","An override erased a default catch"],["beneficialRestoreLost","An override erased a helpful prior restoration"],["swap","The signed contract shifted between morning and afternoon"],
  ["keptGoodDefault","Keeping the default earned more"],["missedImprovement","Keeping the default left a gain unclaimed"],
];
function examples(f) {
  const seen=new Set();
  return exampleLabels.flatMap(([k,label])=>{
    const e=f.examples[k];
    if(!e||seen.has(e.seed))return [];
    seen.add(e.seed);
    const choseOther=e.candidate.actions[8]!==e.forecast.actions[8];
    assert.deepEqual(e.candidate.actions,(choseOther?e.alwaysChallenge:e.forecast).actions);
    const routeTable=table("Same Friday freight on either route",["Friday AM decision","Truck routes","AM contract","PM contract","Weekly net credits"],
      [["Previous forecast",e.forecast],["Opposite route",e.alwaysChallenge]].map(([r,path])=>{
        const v=traceClosure(e,path.actions);assert.deepEqual(v.ledger,path.ledger);
        return [r,dispatchText(v.trace[8]),v.trace[8].action.served?"Delivered":"Missed",v.trace[9].action.served?"Delivered":"Missed",count(v.ledger.net)];
      }));
    return [section(label+" · week "+e.seed,'<p>'+name(f)+' '+(choseOther?"overrode the forecast.":"followed the forecast.")+'</p>'+routeTable)];
  }).join("");
}
const overrideIntro='<p>At a genuine parent veto the default can accept the offered route or keep the veto. The new dispatcher may reverse either choice. The primary changed '+part(primary.overrides.changed.weeks,primary.overrides.eligible.weeks)+
  ' eligible decisions. The diagnostic policy changed '+part(diagnostic.overrides.changed.weeks,diagnostic.overrides.eligible.weeks)+'.</p>';
const secondaryCases=fresh.diagnosticFits.filter(f=>f.seed!==study.primarySeed&&f.overrides.changed.weeks>0)
  .map(f=>section("Diagnostic "+f.seed+" · "+count(f.overrides.changed.weeks)+(f.overrides.changed.weeks===1?" actual override":" actual overrides"),
    '<p>It '+relative(f,"forecast")+' compared with the default and retained '+part(f.mechanism.catchesPreserved,f.mechanism.catchesAvailable)+' catches.</p>'+examples(f))).join("");
const secondaryIntro=secondaryCases?'<h3>Which secondary policies actually changed a route?</h3>':"";
const bothBetter = row=>row.otherCredits>0 && row.otherAM+row.otherPM>0;
const eligible=primary.overrides.eligible,held=primary.overrides.defaultHeld,took=primary.overrides.defaultTook;
const countJoint = group=>group.identities.filter(bothBetter).length;
const jointHindsight='<p>With Friday’s outcomes known, the opposite route would have delivered more and earned more in '+part(countJoint(eligible),eligible.weeks)+
  ' eligible weeks. This included '+part(countJoint(held),held.weeks)+' weeks when the default held a veto and '+part(countJoint(took),took.weeks)+' when it took the offer. The deployed primary accepted '+
  count(primary.overrides.changed.identities.filter(bothBetter).length)+' of these opportunities. A dispatcher choosing on Friday morning cannot see those outcomes.</p>';
const missedService='<p>The previous forecast held '+count(held.weeks)+' parent vetoes. In hindsight, accepting the offer would have increased Friday service on '+count(held.potential.serviceGains)+
  ' of those weeks and decreased it on '+count(held.potential.serviceLosses)+'. '+(cohort.every(f=>f.mechanism.additionalCatches===0)?"All six policies passed up every one of those possible delivery gains.":"The table counts which of these service improvements each policy captured.")+
  ' These counts measure Friday deliveries alone.</p>';
const controls=overrideIntro+jointHindsight+missedService+decisionTable(primary,"Deployed fit 73 · realized effects against the previous forecast","forecast-decisions")+
  examples(primary)+section("Inspect the diagnostic overrides",decisionTable(diagnostic,"Diagnostic fit 73 · realized effects against the previous forecast","forecast-diagnostic-decisions")+examples(diagnostic))+secondaryIntro+secondaryCases+controlsIntro;
const historyRows=[...history.fits.map(f=>({label:"Deployed "+f.seed,f})),...history.diagnosticFits.map(f=>({label:"Diagnostic "+f.seed,f}))];
const historyTable=table("Frozen policies replayed on the preceding bank",["Fit","Overrides","Default catches retained","Catches lost","Helpful restorations kept","Net credits vs default","Friday deliveries vs default"],
  historyRows.map(({label,f})=>[label,count(f.overrides.length),part(f.catchesKept,history.historicCatches),count(f.catchesLost),part(f.helpfulRestoresKept,history.helpfulRestores),
    int(f.creditsVsForecast),int(f.fridayVsForecast)]),"forecast-history");
const priorFit=history.fits.find(f=>f.seed===study.primarySeed);
const priorDiagnostic=history.diagnosticFits.find(f=>f.seed===study.primarySeed);
const retrospective='<h3 id="history">The original 13 catches and three helpful restorations</h3><p>The preceding VetoSave bank had '+count(history.weeks)+' weeks and '+count(history.eligible)+' eligible parent vetoes. We replayed the frozen primary on those same boards. It preserved '+part(priorFit.catchesKept,history.historicCatches)+
  ' specific catches and '+part(priorFit.helpfulRestoresKept,history.helpfulRestores)+' helpful restorations. The diagnostic changed '+count(priorDiagnostic.overrides.length)+' decisions, kept '+part(priorDiagnostic.catchesKept,history.historicCatches)+' catches and earned '+difference(priorDiagnostic.creditsVsForecast,"credits")+' while delivering '+difference(priorDiagnostic.fridayVsForecast,"Friday contracts")+' compared with the default.</p>'+historyTable+
  '<p><a href="./vetosave.html#controls">Read the preceding forecast study →</a> · <a href="./data/forecastdefault/historical.json">Download the historical replay</a></p>';
const matched=table("Trained estimates minus the same decision rule using the previous forecast",["Fit","Different routes","Net credits","Credits/week [95% interval]","Net Friday deliveries","Deliveries/week [95% interval]"],
  cohort.map(f=>{const c=f.matchedPrior.trainedVsPrior;return [name(f),count(f.matchedPrior.changedVsPrior),int(c.netCredits),creditCI(c.comparison),int(c.friday.net),serviceCI(c.friday)];}),"forecast-matched");
const headToHead=table("Diagnostic policy minus deployed policy at the same training seed",["Seed","Net credits","Credits/week [95% interval]","Net deliveries","Deliveries/week [95% interval]"],
  fresh.diagnosticFits.map(f=>{const c=f.vsDeployed;return [f.seed,int(c.netCredits),creditCI(c.comparison),int(c.friday.net),serviceCI(c.friday)];}));
const diagnosticControl=diagnostic.matchedPrior;
const diagnosticFindings='<p>The diagnostic fit '+relative(diagnostic,"forecast")+' relative to the default. Its matched control changed '+count(diagnosticControl.overrides.changed.weeks)+
  ' routes and kept '+part(diagnosticControl.mechanism.catchesPreserved,diagnosticControl.mechanism.catchesAvailable)+' default catches. It earned '+difference(diagnosticControl.priorVsForecast.netCredits,"credits")+
  ' and delivered '+difference(diagnosticControl.priorVsForecast.friday.net,"Friday contracts")+' relative to the default.</p>';
function rule(settings) {
  if(settings.inherit)return "Uses the previous forecast for every decision.";
  const direction=settings.vetoOnly?"Can take the offer only when the previous forecast keeps the veto. This rule preserves default catches by construction.":"Can change the decision in either direction.";
  return direction+" It requires predicted gains above "+count(settings.creditFloor)+" credits and "+settings.serviceFloor+" Friday deliveries, with the estimated probability of losing service at most "+Math.round(settings.lossCap*100)+"%.";
}
const chosen=(rows,settings)=>rows.find(row=>JSON.stringify(row.settings)===JSON.stringify(settings));
const diagnosticStages=[["Screening",chosen(model.screening.candidates,model.diagnosticSettings)],["Confirmation",chosen(model.confirmation.results,model.diagnosticSettings)]].filter(([,r])=>r);
const heldOnlyRules=model.screening.candidates.filter(c=>c.settings.vetoOnly);
const heldOnlyActive=heldOnlyRules.filter(c=>c.overrides>0).length;
const selection=table("Diagnostic 73 before the fresh bank was opened",["Stage","Overrides","Default catches lost","Net credits vs default","Friday deliveries vs default"],
  diagnosticStages.map(([label,r])=>[label,count(r.overrides),count(r.catchesLost),int(r.net),int(r.service)]));
const training='<p>Fit 73 learned the afternoon demand hub from '+count(model.world.reopened)+' reopened Friday mornings in '+count(model.world.weeks)+' simulated weeks. On '+count(model.training.weeks)+
  ' separate weeks it learned how to combine those demand probabilities with the previous forecast using the simulated earnings and deliveries of both routes. During dispatch it sees the morning’s freight, bulletins and public history.</p>'+
  '<p>Each fit screened '+count(model.screening.candidates.length)+' rules on '+count(model.screening.weeks)+' independent weeks and checked fixed nominees on '+count(model.confirmation.weeks)+' more. Deployment required both more earnings and more Friday deliveries than the default, zero observed catches lost, and changes in both kinds of ending on both banks. For fit 73, '+count(model.screening.nomination.qualified)+' of the '+count(model.screening.candidates.length)+' rules qualified for deployment at screening. Of the '+count(heldOnlyRules.length)+' rules restricted to vetoes the default kept, '+count(heldOnlyActive)+' changed a route across '+count(model.screening.natural.fromVeto)+' such decisions.</p>'+
  '<p><strong>Deployed fit 73.</strong> '+rule(model.settings)+' <strong>Diagnostic 73.</strong> '+rule(model.diagnosticSettings)+'</p>'+
  section("Inspect selection and confirmation outcomes",selection);
const methods=methodsIntro+training+'<h3>What did the learned forecast add?</h3><p>The matched control keeps the same eligibility and decision thresholds and substitutes the frozen previous forecast. The always-override control takes the opposite route on every eligible veto.</p>'+diagnosticFindings+matched+
  section("Compare diagnostic and deployed rules",headToHead)+section("Inspect fresh endings and control banks",splits);
await writeSections("forecastdefault","forecastdefault.html",{verdict,challenge,results:findings,controls:controls+retrospective,methods});
await writeSections("forecastdefault","studies.html",{feature});
const bank=await loadForecastDefaultBank("validation",async(name,expected)=>{
  const bytes=await readFile(new URL(name,data));assert.equal(hash(bytes),expected);return JSON.parse(bytes);
},study.banks.validation);
await writeSampleReport(data,study.suite,validation,"EvalSim forecast override fleet",verifyForecastDefaultReport,bank);
