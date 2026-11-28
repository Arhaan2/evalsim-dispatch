import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {familyName} from "../../docs/lib/overnight-view.js";
import {verifyFridayReturnReport} from "../../docs/lib/fridayreturn-benchmark.js";
import {count,signed,table,writeSections} from "../fleetweek/render-decisions.mjs";
import {section,writeSampleReport} from "../closure/repair-tables.mjs";
import {fitReplays} from "./replay.mjs";

const data=new URL("../../docs/data/fridayreturn/",import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,data),"utf8"));
const [results,controls,forecasts,depotStatus]=await Promise.all([read("results.json"),read("controls.json"),read("forecasts.json"),read("depot-status.json")]);
const models=await Promise.all(results.fitSeeds.map(seed=>read("fit-"+seed+".json")));
const {test:fresh,validation,clean,archive}=results.splits;
const all=fresh.summary.all, primary=fresh.fits.find(f=>f.seed===results.primarySeed), goals=all.goals;
assert.equal(controls.bankHash,results.banks.test);
const names={previous:"Frozen fit 101",fit211:"Frozen fit 211",frozen73:"Original fit 73",planner:"Rolling planner",guard73:"Previous Friday guard"};
const refs=["fit211","previous","planner","frozen73","guard73"];
const fitName=f=>f.seed+" · "+(f.seed===results.primarySeed?"release":"secondary");
const int=n=>(n>0?"+":"")+count(n);
const ci=(v,b,p)=>signed(v,p)+" ["+b.map(x=>signed(x,p)).join(", ")+"]";
const credit=c=>ci(c.net,c.net95,3);
const service=c=>ci(c.servicePP/10,c.service95.map(x=>x/10),4);
const friday=c=>ci(c.perWeek,c.perWeek95,4);
const strip=rows=>'<dl class="result-strip">'+rows.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join("")+'</dl>';
const trials=[
  ["More Friday deliveries than fit 211","fridayFit211","fit211","friday"],
  ["Earn more than the rolling planner","profitPlanner","planner","net"],
  ["Keep fit 101’s weekly earnings","retainProfit101","previous","net"],
  ["Keep fit 101’s weekly deliveries","retainDeliveries101","previous","service"],
];
const passed=g=>trials.filter(([,k])=>g[k]).length;
function difference(n,term){return n===0?"the same number of "+term:count(Math.abs(n))+" "+(n>0?"more ":"fewer ")+term;}
const criterionRows=trials.map(([label,key,ref,measure])=>{
  const f=all.friday.comparisons[ref],w=all.comparisons[ref],totals=all.weeklyTotals[ref];
  if(measure==="friday")return [label,int(f.net),friday(f),"Friday deliveries",goals[key]?"Met":"Missed"];
  if(measure==="service")return [label,int(totals.netDeliveries),service(w),"Week deliveries",goals[key]?"Met":"Missed"];
  return [label,int(totals.netCredits),credit(w),"Net credits",goals[key]?"Met":"Missed"];
});
const ff=all.friday.comparisons.fit211,planner=all.comparisons.planner,incumbent=all.weeklyTotals.previous;
const tests=table("Four preregistered tests · morning agent minus each reference",["Criterion","Total difference","Difference/week [95% interval]","Measure","Verdict"],criterionRows,"friday-tests");
const top='<p class="finding"><strong>The release agent passed '+passed(goals)+' of four registered tests on '+count(all.weeks)+' fresh closure weeks.</strong> It delivered '+difference(ff.net,"Friday contracts")+' compared with frozen fit 211. Over five days it delivered '+difference(incumbent.netDeliveries,"contracts")+' and earned '+difference(incumbent.netCredits,"credits")+' compared with frozen fit 101.</p>'+
  strip([["Friday deliveries vs fit 211",int(ff.net)],["Net credits/week vs planner",signed(planner.net,3)],["Tests passed",passed(goals)+" / 4"]])+tests+
  '<p>The first two tests require the paired 95% interval to lie above zero. The two retention tests allow a lower bound of exactly zero. The release agent and fit 101 make identical decisions through Thursday, so their difference in full-week deliveries equals their difference on Friday.</p>';

const exact=table("Friday contracts served by only one dispatcher",["Reference","Only release delivered","Only reference delivered","Net Friday deliveries","Net deliveries/week [95% interval]"],refs.map(ref=>{
  const f=all.friday.comparisons[ref];return [names[ref],count(f.saved),count(f.lost),int(f.net),friday(f)];
}),"friday-accounting");
const timing=table("When the signed load and earnings changed vs fit 101",["Board","Only release delivered","Only fit 101 delivered","Net deliveries","Net credits"],
  [["Before Friday","before"],["Friday morning","am"],["Friday afternoon","pm"]].map(([name,key])=>{const e=primary.effects[key];return [name,count(e.saved),count(e.lost),int(e.netDeliveries),int(e.netCredits)];}),"friday-effects");
const byStatus=table("Release vs frozen fit 101 · status on Friday morning",["Depot status","Weeks","Morning moves changed","Only release delivered","Only fit 101 delivered","Net Friday deliveries","Net week credits"],
  [["Still closed","closed"],["Reopened","reopened"]].map(([label,key])=>{
    const g=depotStatus.groups[key];return [label,count(g.weeks),count(g.changed),count(g.saved),count(g.missed),int(g.deliveries),int(g.netCredits)];
  }),"friday-depot-status");
const fridayBlock='<p>Every week offers one signed load on Friday morning and another on Friday afternoon. On '+count(primary.decisions.changedFridayActions)+' of '+count(primary.decisions.eligibleWeeks)+' eligible mornings, the release chose a different dispatch from fit 101. By Friday close it had served '+count(ff.saved)+' loads that fit 211 missed and missed '+count(ff.lost)+' that fit 211 served.</p>'+
  '<p>Against fit 101, the release delivered '+difference(primary.effects.am.netDeliveries,'contracts')+' and earned '+difference(primary.effects.am.netCredits,'credits')+' on Friday morning. In the afternoon it delivered '+difference(primary.effects.pm.netDeliveries,'contracts')+' and earned '+difference(primary.effects.pm.netCredits,'credits')+'.</p>'+
  exact+section("Where did the release gain or lose deliveries?",timing)+
  section("How did open and closed depots differ?",'<p>This exploratory breakdown was added after scoring. It groups the fresh weeks by the depot status the dispatcher saw on Friday morning.</p>'+byStatus)+fitReplays(fresh.fits,results.primarySeed);
const fits=table("Three independent fits on the same fresh weeks",["Fit","Friday moves changed","Net Friday deliveries vs 211","Net credits/week vs planner","Week credits vs 101","Week deliveries vs 101","Tests passed"],fresh.fits.map(f=>
  [fitName(f),count(f.decisions.changedFridayActions),int(f.friday.comparisons.fit211.net),signed(f.comparisons.planner.net,3),int(f.weeklyTotals.previous.netCredits),int(f.weeklyTotals.previous.netDeliveries),passed(f.goals)+" / 4"]),"friday-fits");
const intervals=fresh.fits.map(f=>section("Fit "+fitName(f)+" · paired intervals",table("All reference policies",["Dispatcher","Friday deliveries/week","All deliveries/week","Net credits/week"],
  refs.map(k=>[names[k],friday(f.friday.comparisons[k]),service(f.comparisons[k]),credit(f.comparisons[k])])))).join("");
const inherited101=controls.baselines.previous.comparison;
const inheritance='<p>Frozen fit 101 already earned '+credit(inherited101)+' credits/week against the rolling planner. The new agent earned '+credit(planner)+' against the same planner. Compare the two directly to see the earnings cost of the extra Friday deliveries.</p>';
const fitBlock='<p>Fit '+results.primarySeed+' was selected for release before training. The two secondary fits used different training and selection weeks and faced the same fresh evaluation bank.</p>'+inheritance+fits+intervals;
const pairedControl=table("Same Friday search with trained probabilities or public priors",["Fit","Comparison","Net Friday deliveries","Friday deliveries/week [95% interval]","Total credits","Credits/week [95% interval]"],
  controls.fits.flatMap(f=>[["Trained vs public-prior search",f.trainedVsPrior],["Public-prior search vs fit 101",f.priorVsPrevious]].map(([label,c])=>[fitName(f),label,int(c.friday.net),friday(c.friday),int(c.netCredits),credit(c.comparison)])),"friday-controls");
const match=controls.fits.find(f=>f.seed===results.primarySeed), trained=match.trainedVsPrior;
function intervalResult(bounds){if(bounds[0]>0)return "higher";if(bounds[1]<0)return "lower";return "inconclusive";}
const prior=match.priorVsPrevious;
const priorText=prior.friday.saved===0&&prior.friday.lost===0&&prior.comparison.wins===0&&prior.comparison.losses===0?
  '<p>With only public priors, the release’s Friday search matched fit 101’s earnings in every week and delivered exactly the same Friday contracts.</p>':'';
const forecast=forecasts.fits.find(f=>f.seed===results.primarySeed);
function accuracy(learned,prior) {return learned===prior?"equal":learned<prior?"more accurate":"less accurate";}
const accuracyNote='<p>On the fresh schedules, the learned demand-hub forecast was '+accuracy(forecast.learned.hubBrier,forecast.public.hubBrier)+' (Brier score '+forecast.learned.hubBrier.toFixed(3)+' vs '+forecast.public.hubBrier.toFixed(3)+' with public priors). The learned repair forecast was '+accuracy(forecast.learned.repairBrier,forecast.public.repairBrier)+' ('+forecast.learned.repairBrier.toFixed(4)+' vs '+forecast.public.repairBrier.toFixed(4)+'). Lower scores indicate more accurate probabilities. The matched control switches both forecasts together.</p>';
const learning='<h3 id="learning">What did learning add?</h3><p>Both versions considered the same legal Friday moves, scored contracts the same way and used the same switching threshold. One used trained demand and repair probabilities. The other used the rolling planner’s public probabilities.</p><p>For the release, the Friday delivery comparison was '+intervalResult(trained.friday.perWeek95)+' and the earnings comparison was '+intervalResult(trained.comparison.net95)+'. The trained version delivered '+difference(trained.friday.net,"Friday contracts")+' and earned '+difference(trained.netCredits,"credits")+' compared with the public-prior version across the fresh bank. The two policies chose different morning moves on '+count(match.changedDecisions)+' weeks.</p>'+priorText+accuracyNote+pairedControl;
const inherited=table("Frozen dispatchers vs rolling planner on fresh weeks",["Dispatcher","Net Friday deliveries","Net weekly deliveries","Total credits","Net credits/week [95% interval]"],
  ["previous","fit211","frozen73","guard73"].map(k=>{const b=controls.baselines[k];return [names[k],int(b.friday.net),int(b.netDeliveries),int(b.netCredits),credit(b.comparison)];}));
const markets=table("Fresh weeks by freight schedule",["Schedule","Weeks","Net Friday deliveries vs 211","Net credits/week vs planner","Net credits/week vs 101"],
  Object.entries(fresh.summary.byFamily).map(([family,s])=>[familyName(family),count(s.weeks),int(s.friday.comparisons.fit211.net),credit(s.comparisons.planner),credit(s.comparisons.previous)]));
const banks=table("Development, fresh, and open-depot results",["Bank","Weeks","Changes vs 101","Net Friday deliveries vs 211","Net credits vs 101","Net credits/week vs planner"],
  [["Development closures",validation],["Fresh closures",fresh],["Open depots",clean],["Original double-return",archive]].map(([name,s])=>{const g=s.summary.all;
    return [name,count(g.weeks),count(s.fits.find(f=>f.seed===results.primarySeed).decisions.changedFridayActions),int(g.friday.comparisons.fit211.net),int(g.weeklyTotals.previous.netCredits),credit(g.comparisons.planner)];}),"friday-banks");
const settings=table("Frozen checkpoints and settings chosen on separate selection weeks",["Fit","Training weeks","Selection weeks","Qualifying settings","Learned share","Service credit","Net hurdle"],
  models.map(f=>[fitName(f),count(f.training.weeks),count(f.selection.weeks),f.selection.feasible+" / "+f.selection.candidates.length,
    f.settings.alwaysDefault?"Kept fit 101":f.settings.blend,f.settings.serviceCredit,f.settings.hurdle]));
const selection=table("Selected rule on held-out selection weeks vs fit 101",["Fit","Morning moves changed","Extra Friday deliveries","Extra credits"],models.map(f=>{
  const chosen=f.settings.alwaysDefault?{changed:0,service:0,net:0}:f.selection.candidates.find(c=>Object.entries(f.settings).every(([k,v])=>c.settings[k]===v));
  assert(chosen);return [fitName(f),count(chosen.changed),int(chosen.service),int(chosen.net)];
}));
const forecastRows=forecasts.fits.flatMap(f=>[
  ["Rolling planner",f.public],["Learned probabilities",f.learned],["Selected blend",f.selected]
].filter(([,b])=>b).map(([label,b])=>[fitName(f),label,b.hubBrier.toFixed(4),b.repairBrier.toFixed(4)]));
const forecastTable='<p>Brier scores measure how closely the predicted probabilities matched the afternoon demand hub and depot status on '+count(forecasts.weeks)+' fresh weeks. Lower values indicate more accurate forecasts.</p>'+
  table("Afternoon forecast accuracy",["Fit","Forecast","Demand hub Brier score","Repair Brier score"],forecastRows);
const methods='<p>At Friday morning dispatch, each agent sees the trucks, current loads, public forecasts, past demand and the latest repair notice. It estimates the afternoon demand hub and the chance of a continued closure, then values each legal morning move using the expected final dispatch. If there was no incident, it follows fit 101.</p>'+
  '<p>Each fit used 180,224 training weeks and 90,112 separate selection weeks. The test compares complete simulated weeks on eight new schedules. Paired 95% intervals use 2,000 bootstrap draws within schedule, keeping both Friday contracts together.</p>'+
  section("See training and selection settings",settings+selection)+section("How accurate were the afternoon forecasts?",forecastTable)+section("Compare the original policies with the planner",inherited)+section("Break down the fresh schedules",markets)+section("Check development and open-depot controls",banks);
const feature='<article class="latest-study" id="fridayreturn" aria-labelledby="fridayreturn-title"><div><h2 id="fridayreturn-title">The Friday morning dispatch</h2><p>With one afternoon left, a trained dispatcher can change both trucks’ morning moves. On '+count(all.weeks)+' fresh closure weeks, the release passed '+passed(goals)+' of four tests. It earned '+difference(incumbent.netCredits,'credits')+' and delivered '+difference(incumbent.netDeliveries,'contracts')+' than frozen fit 101.</p></div>'+
  '<figure class="load-distribution"><figcaption>Release agent on fresh closures</figcaption>'+[["Friday deliveries vs fit 211",int(ff.net)],["Net credits/week vs planner",signed(planner.net,3)],["Week credits vs fit 101",int(incumbent.netCredits)]].map(([label,v])=>'<div class="load-bin"><strong>'+label+'</strong><span>'+v+'</span></div>').join("")+'</figure>'+
  '<nav aria-label="Friday morning study"><a href="./fridayreturn.html#results">Read the results →</a><a href="./fridayreturn.html#friday">Compare Friday routes →</a><a href="./fridayreturn.html#learning">What did learning add? →</a><a href="./fridayreturn.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("fridayreturn","fridayreturn.html",{results:top,friday:fridayBlock,fits:fitBlock+learning,methods});
await writeSections("fridayreturn","studies.html",{feature});
await writeSampleReport(data,results.suite,validation,"EvalSim Friday morning fleet",verifyFridayReturnReport);
