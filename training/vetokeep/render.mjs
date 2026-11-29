import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadVetoKeepBank,verifyVetoKeepReport} from "../../docs/lib/vetokeep-benchmark.js";
import {policyNames} from "../../docs/lib/fridayservice-target.js";
import {traceClosure} from "../../docs/lib/closure-view.js";
import {dispatchText} from "../../docs/lib/overnight-view.js";
import {hash} from "../fleetweek/score-helpers.mjs";
import {count,signed,table,writeSections} from "../fleetweek/render-decisions.mjs";
import {section,writeSampleReport} from "../closure/repair-tables.mjs";
import {renderServiceTarget} from "../fridayservice/render-target.mjs";

const data=new URL("../../docs/data/vetokeep/",import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,data)));
const [results,history]=await Promise.all([read("results.json"),read("history.json")]);
const {test:fresh,validation,clean,archive}=results.splits;
const all=fresh.summary.all,p=fresh.fits.find(f=>f.seed===results.primarySeed);
const model=await read("fit-"+results.primarySeed+".json");
const references={always:policyNames.always,parent211:"Frozen aggregate service fit 211",guard73:"Previous veto guard fit 73",
  previous:policyNames.previous,reopen73:policyNames.reopen73,planner:policyNames.planner,fit211:policyNames.fit211};
const fitName=f=>"New guard "+f.seed+" · "+(f.seed===results.primarySeed?"primary":"secondary");
const entrants=[...fresh.fits.map(f=>({id:"fit-"+f.seed,name:fitName(f),...f.absolute})),...Object.entries(references).map(([id,name])=>({id,name,...all.scoreboard[id]}))];
assert.deepEqual(p.absolute,all.scoreboard.agent);
const challenge=renderServiceTarget({page:"vetokeep",bankHash:results.banks.test,weeks:all.weeks,initial:all.scoreboard.always.fridayTotal,
  entrants,rateDigits:4,presets:[{label:"Match fit 211",minimum:all.scoreboard.parent211.fridayTotal},{label:"Match previous guard",minimum:all.scoreboard.guard73.fridayTotal}]});
const int=v=>signed(v,0);
const interval=(value,limits,n)=>signed(value,n)+" ["+limits.map(x=>signed(x,n)).join(", ")+"]";
const netCI=c=>interval(c.net,c.net95,4);
const fridayCI=f=>interval(f.perWeek,f.perWeek95,6);
const words=(v,unit)=>v===0?"the same number of "+unit:count(Math.abs(v))+(v>0?" more ":" fewer ")+unit;
const trialList=[
  ["Beat fit 211 on earnings","netParent","parent211","credit"],
  ["Keep fit 211’s Friday service","fridayParent","parent211","friday"],
  ["Beat always switching on earnings","netAlways","always","credit"],
  ["Deliver more Friday loads than always switching","fridayAlways","always","friday"],
];
const passed=f=>trialList.filter(([,goal])=>f.goals[goal]).length;
const passWords=["none of the four tests","one of four tests","two of four tests","three of four tests","all four tests"];
const primarySummary=ref=>({
  net:p.weeklyTotals[ref].netCredits,friday:p.friday.comparisons[ref].net,
  creditCI:netCI(p.comparisons[ref]),serviceCI:fridayCI(p.friday.comparisons[ref]),
});
const parent=primarySummary("parent211"),always=primarySummary("always"),old=primarySummary("guard73");
function evidenceSentence(credit,service) {
  if(credit[0]<=0 && credit[1]>=0 && service[0]<=0 && service[1]>=0) return "Both intervals included zero.";
  if(credit[0]>0 && service[0]<=0 && service[1]>=0) return "The earnings interval was positive. The Friday delivery interval included zero.";
  if(credit[0]<0 && credit[1]<0 && service[0]<=0 && service[1]>=0) return "The earnings interval was negative. The Friday delivery interval included zero.";
  return "";
}
const verdict='<p><strong>The new guard passed '+passWords[passed(p)]+'. Compared with fit 211, it earned '+words(parent.net,"credits")+' and delivered '+words(parent.friday,"Friday contracts")+'.</strong> Against always switching, it earned '+words(always.net,"credits")+' and delivered '+words(always.friday,"Friday contracts")+'. '+evidenceSentence(p.comparisons.always.net95,p.friday.comparisons.always.perWeek95)+' <a href="#results">See the paired results ↓</a></p>';
const cohorts=p.vsGuard73;
const groups=[["Both kept the veto","bothKept"],["Both reversed","bothReleased"],["Only new guard reversed","newOnlyReleased"],["Only previous guard reversed","oldOnlyReleased"]];
const group=k=>cohorts[k], oldOnly=group("oldOnlyReleased"),newOnly=group("newOnlyReleased"),both=group("bothReleased");
const priorCaught=both.serviceLosses+oldOnly.serviceLosses,newCaught=both.serviceLosses+newOnly.serviceLosses;
const priorSurrendered=both.serviceGains+oldOnly.serviceGains,newSurrendered=both.serviceGains+newOnly.serviceGains;
const trials=table("Four registered tests · primary guard minus each reference",["Requirement","Total difference","Difference/week [paired 95% interval]","Test"],trialList.map(([name,key,ref,measure])=>{
  const credits=measure==="credit";return [name,int(credits?p.weeklyTotals[ref].netCredits:p.friday.comparisons[ref].net),credits?netCI(p.comparisons[ref]):fridayCI(p.friday.comparisons[ref]),p.goals[key]?"Met":"Missed"];
}),"keep-tests");
const findings='<p class="finding"><strong>The new guard caught '+count(newCaught)+' of '+count(p.inherited.all.serviceLosses)+' service-losing parent vetoes. The previous guard caught '+count(priorCaught)+' on the same weeks.</strong> Of the '+count(priorSurrendered)+' service-improving vetoes the previous guard gave up, the new guard kept '+count(oldOnly.serviceGains)+'. It also gave up '+count(newOnly.serviceGains)+' that the previous guard would have kept.</p>'+
  '<p>The comparison covers '+count(all.weeks)+' fresh simulated weeks. The frozen parent alone earned '+words(fresh.parentVsAlways.netCredits,"credits")+' and delivered '+words(fresh.parentVsAlways.friday.net,"Friday contracts")+' against always taking the offered route. '+evidenceSentence(fresh.parentVsAlways.comparison.net95,fresh.parentVsAlways.friday.perWeek95)+' The first two tests measure what the new guard added to that starting policy.</p>'+trials+
  '<p>Both credit tests and the Friday delivery test against always switching require a positive lower 95% bound. Matching fit 211’s Friday service allows a lower bound of zero. The primary '+(p.strictFridayParent?'cleared':'missed')+' the separate, stricter test for delivering more than fit 211.</p>';
const comparisons=table("New guard against the frozen dispatchers on identical weeks",["Reference","Only new guard delivered","Only reference delivered","Net Friday deliveries","Deliveries/week [95% interval]","Net credits","Credits/week [95% interval]"],
 Object.entries(references).map(([k,name])=>{const f=p.friday.comparisons[k];return [name,count(f.saved),count(f.lost),int(f.net),fridayCI(f),int(p.weeklyTotals[k].netCredits),netCI(p.comparisons[k])];}),"keep-comparisons");
const resultsSection=findings+section("Compare all frozen dispatchers",comparisons)+'<p><a href="#history">See the retrospective replay of the original 12 and 17 vetoes ↓</a></p>';
const matrix=table("Decisions on the same parent vetoes",["Guard decisions","Parent vetoes","Veto lost service","Veto gained service","AM/PM exchanges","Profitable vetoes with service kept","Net credits if veto kept","Net deliveries if veto kept"],
  groups.map(([name,k])=>{const a=group(k);return [name,count(a.weeks),count(a.serviceLosses),count(a.serviceGains),count(a.swaps),count(a.jointWins),int(a.netCredits),int(a.netDeliveries)];}),"keep-matrix");
const cases={newCaught:["Only the new guard caught a service loss",true],oldCaught:["Only the previous guard caught a service loss",false],
  oldSacrificed:["Only the new guard kept a helpful veto",false],newSacrificed:["Only the previous guard kept a helpful veto",true]};
const examples=Object.entries(cases).flatMap(([key,[name,newReleased]])=>{
  const e=p.comparisonExamples[key];if(!e)return [];
  assert.deepEqual(e.candidate.actions,(newReleased?e.always:e.parent211).actions);
  assert.deepEqual(e.guard73.actions,(newReleased?e.parent211:e.always).actions);
  const branchTable=table("Same week, both actual choices",["Dispatcher","Friday AM route for both trucks","AM contract","PM contract","Week net credits"],
    [["New guard",e.candidate],["Previous guard",e.guard73]].map(([name,path])=>{
     const v=traceClosure(e,path.actions);assert.deepEqual(path.ledger,v.ledger);
     return [name,dispatchText(v.trace[8]),v.trace[8].action.served?"Delivered":"Missed",v.trace[9].action.served?"Delivered":"Missed",count(v.ledger.net)];
    }));
  return [section(name+" · week "+e.seed,'<p>The new guard '+(newReleased?"reversed the parent’s veto and took the offer.":"kept the parent’s veto.")+'</p>'+branchTable)];
}).join("");
const controlText='<p>On '+count(p.decisions.parentVetoes)+' fresh parent vetoes, the new guard reversed '+count(p.decisions.released)+' and kept '+count(p.decisions.kept)+'. Compared directly with the previous guard, it earned '+words(old.net,"credits")+' and delivered '+words(old.friday,"Friday contracts")+'.</p>'+matrix+
  '<p>Service losses and gains count whole Fridays. A morning-for-afternoon exchange can lose a specific contract while preserving the total. The last two columns compare keeping each veto with accepting the offered switch on identical freight.</p>'+
  '<p>The guards both caught '+count(both.serviceLosses)+' service losses. Only the new guard caught '+count(newOnly.serviceLosses)+', and only the previous guard caught '+count(oldOnly.serviceLosses)+'. Across all parent vetoes the new guard surrendered '+count(newSurrendered)+' service improvements. The previous guard surrendered '+count(priorSurrendered)+'.</p>'+examples;
const fits=table("Three independently trained guards",["Fit","Parent vetoes reversed","Net credits vs fit 211","Friday deliveries vs fit 211","Net credits vs always","Friday deliveries vs always","Tests met"],fresh.fits.map(f=>[fitName(f),count(f.decisions.released),int(f.weeklyTotals.parent211.netCredits),int(f.friday.comparisons.parent211.net),int(f.weeklyTotals.always.netCredits),int(f.friday.comparisons.always.net),passed(f)+" / 4"]),"keep-fits");
const ablation=p.matchedPrior.trainedVsPrior;
const matched=table("Trained guard minus the same rule with public estimates",["Fit","Changed decisions","Net credits","Credits/week [95% interval]","Friday deliveries","Deliveries/week [95% interval]"],fresh.fits.map(f=>{
 const m=f.matchedPrior.trainedVsPrior;return [fitName(f),count(f.matchedPrior.changedVsPrior),int(m.netCredits),netCI(m.comparison),int(m.friday.net),fridayCI(m.friday)];
}),"keep-matched");
const historyTable=table("Replays of the previous veto-guard bank only",["New fit","Kept of the previous guard’s "+count(history.previousHelpfulGivenUp)+" helpful vetoes lost","Caught of "+count(history.harmful)+" harmful vetoes","Both guards caught","Newly caught","Previously caught, now missed","Other helpful vetoes surrendered"],
  history.fits.map(f=>[fitName(f),count(f.keptOfPreviousHelpfulGivenUp),count(f.caughtHarmful),count(f.alsoCaughtByPrevious),count(f.newlyCaught),count(f.previousCatchesLost),count(f.otherHelpfulGivenUp)]),"keep-history");
const h=history.fits.find(f=>f.seed===results.primarySeed);
const historical='<p>The earlier study had '+count(history.weeks)+' weeks and '+count(history.parentVetoes)+' parent vetoes. The previous guard caught '+count(history.previousCaught)+' of '+count(history.harmful)+' service losses and gave up '+count(history.previousHelpfulGivenUp)+' service-improving vetoes. After freezing the new guard, we replayed those same weeks. The new primary kept '+count(h.keptOfPreviousHelpfulGivenUp)+' of the helpful vetoes previously given up and caught '+count(h.caughtHarmful)+' of the original '+count(history.harmful)+' service losses. It gave up '+count(h.otherHelpfulGivenUp)+' additional helpful vetoes that the previous guard kept.</p>'+historyTable+'<p><a href="./vetoguard.html#results">Read the original evidence →</a></p>';
const splits=table("Fresh, development and open-depot checks",["Bank or Friday ending","Weeks","Net credits vs fit 211","Net Friday contracts vs fit 211","Net credits vs always","Net Friday contracts vs always"],
  [["Fresh",all],["Stable Friday hub",fresh.summary.byEnding.stable],["Turning Friday hub",fresh.summary.byEnding.turn],["Development",validation.summary.all],["Clean depots",clean.summary.all],["Double-return archive",archive.summary.all]].map(([name,s])=>[name,count(s.weeks),int(s.weeklyTotals.parent211.netCredits),int(s.friday.comparisons.parent211.net),int(s.weeklyTotals.always.netCredits),int(s.friday.comparisons.always.net)]));
const forecasts=table("Primary fit’s Friday afternoon demand forecasts · held-out selection only",["Selection cases","Weeks","Rolling planner Brier score","Pooled learned Brier score"],[["All Friday reopenings","reopened"],["Parent vetoes","parentVeto"]].map(([label,k])=>{
  const row=model.selection.scores[k];return [label,count(row.n),row.prior.toFixed(5),row.full.toFixed(5)];
}),"keep-forecasts");
function selectionRule({settings,selection}) {
  if (settings.evidenceOnly) {
    const decision=selection.emergency;
    return "Of those 72 rules, "+count(selection.supported)+" met the minimum number of vetoes kept and reversed. "+
      "The prespecified fallback used a cutoff calibrated on a separate bank. On selection weeks it reversed "+count(decision.undone)+
      " vetoes, earned "+words(decision.netParent,"credits")+" and delivered "+words(decision.serviceParent,"Friday contracts")+" compared with the parent.";
  }
  return settings.conservative
    ? "It reversed a veto only when all three forecasts agreed that the route passed the selected earnings and service thresholds."
    : "It used the pooled forecast to decide whether reversing a veto cleared the selected earnings and service thresholds.";
}
const methods='<p>Two trucks dispatch from three depots. After a depot reopens on Friday, the frozen parent, aggregate service fit 211, can veto an offered route. The new guard can keep a parent veto or reverse it. Each choice faces the same afternoon freight and a 34-credit cost for a missed signed load.</p>'+
  '<p>The protocol designated fit '+results.primarySeed+' as the primary before training. Each fit learned from its own simulated weeks. The fresh bank contains 16 unseen freight schedules. The paired 95% intervals use 2,000 resamples of whole weeks within schedule, keeping both Friday contracts in the same week.</p>'+
  '<p>The primary learned to predict the afternoon demand hub from '+count(model.training.reopened)+' Friday reopenings across '+count(model.training.weeks)+' training weeks. It compared the two truck routes over 18 possible afternoon freight boards. On '+count(model.selection.weeks)+' separate selection weeks it tested 72 rules for keeping or reversing a veto. The forecasts use only demand, bulletins and history available by Friday morning. '+selectionRule(model)+'</p>'+fits+
  section("How accurately did the guard forecast demand?",'<p>The multiclass Brier score sums the squared differences between each depot’s forecast probability and the observed afternoon hub. Smaller values mean more accurate forecasts. The veto subset contains the selection weeks on which a guard could act.</p>'+forecasts)+
  '<h3>What did the learned rule add?</h3><p>Keeping the primary’s chosen settings and removing the learned correction changed '+count(p.matchedPrior.changedVsPrior)+' decisions. Against that matched control, the trained guard earned '+words(ablation.netCredits,"credits")+' and delivered '+words(ablation.friday.net,"Friday contracts")+'. '+evidenceSentence(ablation.comparison.net95,ablation.friday.perWeek95)+'</p>'+matched+
  section("Inspect the fresh endings and control banks",splits)+'<h3 id="history">What happened on the original 12 and 17?</h3>'+historical;
const feature='<article class="latest-study" id="vetokeep" aria-labelledby="vetokeep-title"><div><h2 id="vetokeep-title">When to keep a veto</h2><p>The new guard kept '+count(oldOnly.serviceGains)+' of '+count(priorSurrendered)+' service-improving vetoes the previous guard surrendered on fresh weeks. It caught '+count(newCaught)+' of '+count(p.inherited.all.serviceLosses)+' service losses and passed '+passWords[passed(p)]+'.</p></div>'+
 '<figure class="load-distribution"><figcaption>Primary guard on '+count(all.weeks)+' fresh weeks</figcaption>'+[["Net credits vs fit 211",int(parent.net)],["Friday contracts vs fit 211",int(parent.friday)],["Friday contracts vs always",int(always.friday)]].map(([label,value])=>'<div class="load-bin"><strong>'+label+'</strong><span>'+value+'</span></div>').join("")+'</figure>'+
 '<nav aria-label="When to keep a veto"><a href="./vetokeep.html#challenge">Set a service target →</a><a href="./vetokeep.html#results">Read the four tests →</a><a href="./vetokeep.html#controls">Compare the guards →</a><a href="./vetokeep.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("vetokeep","vetokeep.html",{verdict,challenge,results:resultsSection,controls:controlText,methods});
await writeSections("vetokeep","studies.html",{feature});
const bank=await loadVetoKeepBank("validation",async(name,sha)=>{
  const bytes=await readFile(new URL(name,data));assert.equal(hash(bytes),sha);return JSON.parse(bytes);
},results.banks.validation);
await writeSampleReport(data,results.suite,validation,"EvalSim veto retention fleet",verifyVetoKeepReport,bank);
