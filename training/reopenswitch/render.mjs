import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {familyName} from "../../docs/lib/overnight-view.js";
import {verifyReopenSwitchReport} from "../../docs/lib/reopenswitch-benchmark.js";
import {count,digits,signed,table,writeSections} from "../fleetweek/render-decisions.mjs";
import {section,writeSampleReport} from "../closure/repair-tables.mjs";
import {renderSwitchDesk} from "./replay.mjs";

const data=new URL("../../docs/data/reopenswitch/",import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,data),"utf8"));
const [results,random]=await Promise.all([read("results.json"),read("selectivity.json")]);
assert.equal(random.bankHash,results.banks.test);
const models=await Promise.all(results.fitSeeds.map(seed=>read("fit-"+seed+".json")));
const {test:fresh,validation,clean,archive}=results.splits,all=fresh.summary.all;
const primary=fresh.fits.find(f=>f.seed===results.primarySeed),d=primary.decisions;
const refs=["previous","always","fit211","planner","return73"];
const names={previous:"Never switch · frozen fit 101",always:"Always take the reopened offer",fit211:"Frozen positioning fit 211",planner:"Rolling planner",return73:"Unrestricted Friday morning fit 73"};
const fitName=f=>f.seed+" · "+(f.seed===results.primarySeed?"release":"secondary");
const int=n=>(n>0?"+":"")+count(n);
const ci=(v,b,p)=>signed(v,p)+" ["+b.map(x=>signed(x,p)).join(", ")+"]";
const credit=c=>ci(c.net,c.net95,3);
const service=c=>ci(c.servicePP/10,c.service95.map(x=>x/10),4);
const friday=c=>ci(c.perWeek,c.perWeek95,4);
const rate=p=>p===null?"—":digits(100*p,1)+"%";
const strip=rows=>'<dl class="result-strip">'+rows.map(([label,v])=>'<div><dt>'+label+'</dt><dd>'+v+'</dd></div>').join("")+'</dl>';
const trials=[
  ["More Friday deliveries than fit 211","fridayFit211","fit211","friday"],
  ["Earn more than the rolling planner","profitPlanner","planner","net"],
  ["Keep fit 101’s weekly earnings","retainProfit101","previous","net"],
  ["Keep fit 101’s weekly deliveries","retainDeliveries101","previous","service"],
];
const passed=g=>trials.filter(([,key])=>g[key]).length;
const passedText=g=>["none of the four","one of four","two of four","three of four","all four"][passed(g)];
function difference(n,noun){return n===0?"the same number of "+noun:count(Math.abs(n))+" "+(n>0?"more ":"fewer ")+noun;}
const criterionRows=trials.map(([label,key,ref,measure])=>{
  const f=all.friday.comparisons[ref],c=all.comparisons[ref],totals=all.weeklyTotals[ref];
  if(measure==="friday")return [label,int(f.net),friday(f),"Friday deliveries",all.goals[key]?"Met":"Missed"];
  if(measure==="service")return [label,int(totals.netDeliveries),service(c),"Week deliveries",all.goals[key]?"Met":"Missed"];
  return [label,int(totals.netCredits),credit(c),"Net credits",all.goals[key]?"Met":"Missed"];
});
const tests=table("Four registered tests · release agent minus baseline",["Criterion","Total difference","Difference/week [95% interval]","Measure","Verdict"],criterionRows,"switch-tests");
const ff=all.friday.comparisons.fit211,plan=all.comparisons.planner,inc=all.weeklyTotals.previous;
const top='<p class="finding"><strong>The release agent passed '+passedText(all.goals)+' tests on '+count(all.weeks)+' fresh closure weeks.</strong> Against frozen fit 101, it earned '+difference(inc.netCredits,"credits")+' and delivered '+difference(inc.netDeliveries,"contracts")+'.</p>'+
  strip([["Friday deliveries vs fit 211",int(ff.net)],["Net credits/week vs planner",signed(plan.net,3)],["Tests passed",passed(all.goals)+" / 4"]])+tests+
  '<p>The first two tests require a positive lower 95% bound. The retention tests allow a lower bound of exactly zero. All four use the entire bank, including weeks without a reopened offer.</p>';
const accounting=table("What each offered switch would have done vs keeping fit 101’s route",["Release decision","Offers","Profitable","Tied","Costly","Net credits if switched","Friday loads saved / lost"],["taken","skipped"].map(k=>{
  const a=primary.opportunities[k];return [k==="taken"?"Took switch":"Skipped switch",count(a.weeks),count(a.wins),count(a.ties),count(a.losses),int(a.netCredits),count(a.saved)+" / "+count(a.lost)];
}),"switch-accounting");
const counterfactual='<p>The depot had reopened in '+count(d.reopenedWeeks)+' weeks. A different route was offered in '+count(d.offered)+'. The release took '+count(d.taken)+' and skipped '+count(d.skipped)+'. Both possible routes were replayed on the same freight and repairs.</p>'+
  accounting+'<p>Compared with taking every offer, the release earned '+difference(all.weeklyTotals.always.netCredits,"credits")+' across the bank ('+credit(all.comparisons.always)+' per week) and delivered '+difference(all.weeklyTotals.always.netDeliveries,"contracts")+'. The earnings interval includes zero.</p>'+
  '<p>Skipping avoided '+count(d.avoidedLossCredits)+' credits in losses and left '+count(d.missedGainCredits)+' credits in profitable offers untaken. For skipped offers, the table shows what taking the switch would have changed.</p>';
const exact=table("Exact Friday pickups served by only one dispatcher",["Reference","Only release delivered","Only reference delivered","Net deliveries","Difference/week [95% interval]"],refs.map(k=>{
  const c=all.friday.comparisons[k];return [names[k],count(c.saved),count(c.lost),int(c.net),friday(c)];
}),"switch-friday");
const timing=table("Release vs fit 101 through the week",["Board","Only release delivered","Only fit 101 delivered","Net contracts","Net credits"],
  [["Before Friday","before"],["Friday AM","am"],["Friday PM","pm"]].map(([label,k])=>{const e=primary.effects[k];return [label,count(e.saved),count(e.lost),int(e.netDeliveries),int(e.netCredits)];}));
const switches=counterfactual+renderSwitchDesk(fresh.fits)+section("Compare every Friday contract and half-day",exact+timing);
const fits=table("Independent gates on the same fresh weeks",["Gate fit","Offers taken","Profitable share of taken","Share of profitable offers found","Net Friday deliveries vs 211","Net credits vs 101","Week deliveries vs 101","Tests passed"],
  fresh.fits.map(f=>[fitName(f),count(f.decisions.taken),rate(f.decisions.creditPrecision),rate(f.decisions.creditRecall),int(f.friday.comparisons.fit211.net),
    int(f.weeklyTotals.previous.netCredits),int(f.weeklyTotals.previous.netDeliveries),passed(f.goals)+" / 4"]),"switch-fits");
const fitPairs=fresh.fits.map(f=>section("Gate fit "+fitName(f)+" · paired intervals",table("Differences per week [95% intervals]",["Reference","Friday deliveries","Full-week deliveries","Net credits"],refs.map(k=>
  [names[k],friday(f.friday.comparisons[k]),service(f.comparisons[k]),credit(f.comparisons[k])])))).join("");
const base=fresh.baselineVsPlanner;
const baselines=table("Frozen policies compared with the rolling planner",["Dispatcher","Net Friday deliveries","Full-week deliveries","Net credits","Credits/week [95% interval]"],
  ["previous","always","fit211","return73"].map(k=>{const b=base[k];return [names[k],int(b.friday.net),int(b.netDeliveries),int(b.netCredits),credit(b.comparison)];}),"switch-baselines");
const p=random.pooled;
const chance=table("Same switch frequency within each schedule · relative to never switching",["Rule","Offers taken","Net credits","Net Friday deliveries"],
  [["Trained release",count(p.taken),int(p.selectedNet),int(p.selectedService)],["Uniform random choice, expected",count(p.taken),signed(p.randomExpectedNet,1),signed(p.randomExpectedService,1)]],"switch-frequency");
const matched=table("Same switching settings, with and without the learned demand correction",["Fit","Comparison","Total credits","Credits/week [95% interval]","Net Friday deliveries","Friday deliveries/week [95% interval]"],
  fresh.fits.flatMap(f=>[["Learned vs planner prior",f.matchedPrior.trainedVsPrior],["Planner prior vs never switch",f.matchedPrior.priorVsPrevious]].map(([label,c])=>
    [fitName(f),label,int(c.netCredits),credit(c.comparison),int(c.friday.net),friday(c.friday)])),"switch-matched");
const fitted=primary.matchedPrior.trainedVsPrior;
const matchedText='<p>A second control keeps the gate’s chosen thresholds and replaces only its learned demand correction with the rolling planner’s probabilities. Relative to that control, the release earned '+difference(fitted.netCredits,"credits")+' and delivered '+difference(fitted.friday.net,"Friday contracts")+'.</p>';
const fitBlock='<p>The protocol designated gate fit '+results.primarySeed+' for release before training. Each fit trained and selected its switching rule on separate weeks. Frozen positioning fits 101 and 211 are the comparison policies from the earlier study.</p>'+fits+fitPairs+
  '<h3 id="controls">What did selecting the offers add?</h3><p>The never-switch fleet earned '+credit(base.previous.comparison)+' credits/week against the planner. Taking every reopened offer earned '+credit(base.always.comparison)+' against the planner. Compare the release directly with each policy to see what it added.</p>'+baselines+
  '<p>This descriptive control takes exactly as many offers as the release in each freight schedule but chooses them uniformly at random. Its values are exact expectations over those choices.</p>'+chance+matchedText+matched;
const banks=table("Development, fresh, and open-depot banks",["Bank","Weeks","Offers","Taken","Friday contracts vs 211","Credits vs 101","Credits/week vs planner"],[["Development closures",validation],["Fresh closures",fresh],["Open depots",clean],["Original double-return",archive]].map(([label,s])=>{
  const g=s.summary.all,f=s.fits.find(f=>f.seed===results.primarySeed);return [label,count(g.weeks),count(f.decisions.offered),count(f.decisions.taken),int(g.friday.comparisons.fit211.net),int(g.weeklyTotals.previous.netCredits),credit(g.comparisons.planner)];
}));
const markets=table("Fresh results by freight schedule",["Schedule","Weeks","Friday deliveries vs 211","Credit difference/week vs fit 101","Credit difference/week vs planner"],
  Object.entries(fresh.summary.byFamily).map(([family,g])=>[familyName(family),count(g.weeks),int(g.friday.comparisons.fit211.net),credit(g.comparisons.previous),credit(g.comparisons.planner)]));
const endings=table("Primary results by scheduled Friday ending",["Friday demand hub","Weeks","Friday deliveries vs 211","Credits/week vs fit 101","Credits/week vs planner"],[["Same as morning","stable"],["Different from morning","turn"]].map(([label,k])=>{
  const g=fresh.summary.byEnding[k];return [label,count(g.weeks),int(g.friday.comparisons.fit211.net),credit(g.comparisons.previous),credit(g.comparisons.planner)];
}));
const selection=table("Independent training and selection",["Gate fit","Learning weeks","Different routes in training","Selection weeks","Qualifying settings","Selected rule"],models.map(f=>[
  fitName(f),count(f.training.weeks),count(f.training.disagreements),count(f.selection.weeks),f.selection.feasible+" / "+f.selection.candidates.length,f.settings.alwaysDefault?"Keep fit 101":"Learned gate"]));
const rules=table("Selected policy settings",["Fit","Share from learned correction","Minimum predicted credit gain","Minimum predicted service gain","Protect the morning contract"],models.map(f=>
  [fitName(f),f.settings.blend,f.settings.netHurdle,f.settings.minService,f.settings.protectAM?"Yes":"No"]));
const selectionResults=table("Selected rule on selection weeks vs fit 101",["Fit","Changed dispatches","Net credits","Net deliveries"],models.map(f=>{
  const row=f.settings.alwaysDefault?{changed:0,net:0,service:0}:f.selection.candidates.find(c=>Object.entries(f.settings).every(([k,v])=>c.settings[k]===v));
  assert(row);return [fitName(f),count(row.changed),int(row.net),int(row.service)];
}));
const methods='<p>All dispatchers use the same two-truck simulator. The gate follows frozen fit 101 through Thursday. On a reopened Friday, it can accept a different legal action proposed by the previous Friday morning agent, then follows fit 101 from its new truck positions in the afternoon.</p>'+
  '<p>Training replays both choices on the same week. The gate uses their differences in credits and signed deliveries to learn an adjustment to the planner’s afternoon demand probabilities. It uses public freight, forecasts and observed demand to score a live offer. Each dispatcher pays the same travel costs and 34-credit penalty for a missed contract.</p>'+
  '<p>The gate compared 48 settings on separate selection weeks. The fresh benchmark uses eight unseen freight schedules and 2,000 paired bootstrap draws within schedule. Both Friday contracts stay inside their original week.</p>'+
  section("See training and selection",selection+rules+selectionResults)+section("Break down the fresh schedules and Friday endings",endings+'<p>On schedules with a turning Friday hub, the credit difference vs fit 101 was '+credit(fresh.summary.byEnding.turn.comparisons.previous)+' per week. Both a gain and a loss are consistent with this subgroup interval.</p>'+markets)+section("Check development and open-depot weeks",banks);
const feature='<article class="latest-study" id="reopenswitch" aria-labelledby="reopenswitch-title"><div><h2 id="reopenswitch-title">When a depot reopens</h2><p>The release took '+count(d.taken)+' of '+count(d.offered)+' offered Friday switches and passed '+passedText(all.goals)+' tests on '+count(all.weeks)+' fresh weeks. Follow the profitable and costly alternatives through Friday.</p></div>'+
  '<figure class="load-distribution"><figcaption>Release agent on fresh closures</figcaption>'+[["Friday deliveries vs fit 211",int(ff.net)],["Weekly credits vs planner",signed(plan.net,3)],["Total credits vs fit 101",int(inc.netCredits)]].map(([label,v])=>'<div class="load-bin"><strong>'+label+'</strong><span>'+v+'</span></div>').join("")+'</figure>'+
  '<nav aria-label="Reopened depot study"><a href="./reopenswitch.html#results">Read the results →</a><a href="./reopenswitch.html#replays">Take or skip a switch →</a><a href="./reopenswitch.html#controls">Compare the controls →</a><a href="./reopenswitch.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("reopenswitch","reopenswitch.html",{results:top,switches,fits:fitBlock,methods});
await writeSections("reopenswitch","studies.html",{feature});
await writeSampleReport(data,results.suite,validation,"EvalSim reopened-depot fleet",verifyReopenSwitchReport);
