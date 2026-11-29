import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadVetoGuardBank,verifyVetoGuardReport} from "../../docs/lib/vetoguard-benchmark.js";
import {policyNames} from "../../docs/lib/fridayservice-target.js";
import {dispatchText,roundName} from "../../docs/lib/overnight-view.js";
import {traceClosure} from "../../docs/lib/closure-view.js";
import {hash} from "../fleetweek/score-helpers.mjs";
import {count,signed,table,writeSections} from "../fleetweek/render-decisions.mjs";
import {section,writeSampleReport} from "../closure/repair-tables.mjs";
import {renderServiceTarget} from "../fridayservice/render-target.mjs";

const data=new URL("../../docs/data/vetoguard/",import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,data)));
const [results,history]=await Promise.all([read("results.json"),read("parent-history.json")]);
const models=await Promise.all(results.fitSeeds.map(seed=>read("fit-"+seed+".json")));
const {test:fresh,validation,clean,archive}=results.splits, all=fresh.summary.all;
const primary=fresh.fits.find(f=>f.seed===results.primarySeed);
const names={always:policyNames.always,parent211:"Frozen aggregate service fit 211",previous:policyNames.previous,
  reopen73:policyNames.reopen73,planner:policyNames.planner,fit211:policyNames.fit211};
const fitName=f=>"Veto guard "+f.seed+" · "+(f.seed===results.primarySeed?"primary":"secondary");
const entrants=[...fresh.fits.map(f=>({id:"fit-"+f.seed,name:fitName(f),...f.absolute})),
  ...Object.entries(names).map(([id,name])=>({id,name,...all.scoreboard[id]}))];
assert.deepEqual(all.scoreboard.agent,primary.absolute);
const challenge=renderServiceTarget({page:"vetoguard",weeks:all.weeks,initial:all.scoreboard.always.fridayTotal,
  bankHash:results.banks.test,entrants,rateDigits:4,presets:[{label:"Match parent 211",minimum:all.scoreboard.parent211.fridayTotal}]});
const netCI=c=>signed(c.net,3)+" ["+c.net95.map(n=>signed(n,3)).join(", ")+"]";
const fridayCI=c=>signed(c.perWeek,5)+" ["+c.perWeek95.map(n=>signed(n,5)).join(", ")+"]";
const int=n=>signed(n,0);
const diff=(n,unit)=>n===0?"the same number of "+unit:count(Math.abs(n))+(n>0?" more ":" fewer ")+unit;
const verdict=g=>g?"Met":"Missed";
const achieved=g=>Number(g.netAlways)+Number(g.fridayAlways);
const goals=["neither registered test","one of two registered tests","both registered tests"];
const always=primary.weeklyTotals.always,parent=primary.weeklyTotals.parent211;
const friday=primary.friday.comparisons;
const base=fresh.parentVsAlways;
assert(base.comparison.net95[0]>0&&base.friday.perWeek95[0]>=0);
const verdictIntro='<p><strong>The guard passed both tests against always switching. Its parent earned '+count(-parent.netCredits)+' more credits and delivered '+count(-friday.parent211.net)+' more Friday contracts.</strong> <a href="#results">See the paired results ↓</a></p>';
const objectives=table("Two registered tests · primary guard minus taking every offer",["Requirement","Total difference","Difference/week [paired 95% interval]","Test"],[
  ["Earn more net credits",int(always.netCredits),netCI(primary.comparisons.always),verdict(primary.goals.netAlways)],
  ["Keep Friday deliveries",int(friday.always.net),fridayCI(friday.always),verdict(primary.goals.fridayAlways)],
],"guard-tests");
const comparisons=table("The same guard against each frozen dispatcher",["Reference","Friday loads saved","Friday loads lost","Net Friday loads","Friday loads/week [95% interval]","Total net credits","Credits/week [95% interval]"],
  Object.entries(names).map(([id,name])=>{const f=friday[id];return [name,count(f.saved),count(f.lost),int(f.net),fridayCI(f),int(primary.weeklyTotals[id].netCredits),netCI(primary.comparisons[id])];}),"guard-comparisons");
const inherited=primary.inherited;
const findings='<p class="finding"><strong>The guard reversed '+count(inherited.released.serviceLosses)+' of '+count(inherited.all.serviceLosses)+' parent vetoes that would have cost Friday deliveries.</strong> It also reversed '+count(inherited.released.serviceGains)+' of '+count(inherited.all.serviceGains)+' parent vetoes that would have increased Friday deliveries. These counts compare the two routes on identical fresh weeks.</p>'+
  '<p>Across all '+count(all.weeks)+' fresh simulated weeks, the primary guard met '+goals[achieved(primary.goals)]+'. It earned '+diff(always.netCredits,"credits")+' and delivered '+diff(friday.always.net,"Friday contracts")+' against taking every offer. Its frozen parent also passed both tests. Keeping the parent’s decisions earned '+count(-parent.netCredits)+' more credits and delivered '+count(-friday.parent211.net)+' more contracts than using the guard.</p>'+objectives+
  '<p>Both tests use complete weeks. The earnings difference needs a positive lower 95% bound. The Friday delivery difference needs a lower bound of at least zero. The challenge’s service target changes the ranking while these tests stay fixed.</p>'+
  '<h3>What changed from parent fit 211?</h3><p>Relative to its frozen parent on these same weeks, the guard earned '+diff(parent.netCredits,"credits")+' and delivered '+diff(friday.parent211.net,"Friday contracts")+'. The unmodified parent earned '+netCI(base.comparison)+' credits per week and delivered '+fridayCI(base.friday)+' additional Friday loads per week against taking every offer.</p>'+comparisons;
function freshExamples() {
  const labels={releasedAdverse:"Reversed a costly veto",releasedWin:"Gave up a profitable veto",keptAdverse:"Kept a costly veto",keptWin:"Kept a profitable veto"};
  return Object.entries(labels).flatMap(([key,title])=>{
    const e=primary.examples[key];if(!e)return [];
    const alt=e.always,base=e.parent211,released=key.startsWith("released");
    assert.deepEqual(e.candidate.actions,(released?alt:base).actions);
    const variants=[["Keep parent veto",base],["Accept offer",alt]].map(([l,v])=>{
      const p=traceClosure(e,v.actions);assert.deepEqual(p.ledger,v.ledger);return [l,p];
    });
    const branches=table("Same week, both choices",["Friday action","Truck moves on Friday AM","AM contract","PM contract","Whole-week net credits"],
      variants.map(([l,p])=>[l,dispatchText(p.trace[8]),p.trace[8].action.served?"Delivered":"Missed",p.trace[9].action.served?"Delivered":"Missed",count(p.ledger.net)]));
    return [section(title+" · week "+e.seed,'<p>The guard '+(released?'reversed':'kept')+' the parent’s Friday morning veto.</p>'+branches)];
  }).join("");
}
const d=primary.decisions;
const impacts=table("If the parent’s veto were kept instead of taking the offer",["Parent vetoes","Weeks","Costly in credits or service","More credits with service kept","Other non-costly","Net credits","Net Friday contracts"],
  [["All inherited","all"],["Guard kept","kept"],["Guard reversed","released"]].map(([label,key])=>{
    const i=primary.inherited[key];return [label,count(i.weeks),count(i.adverse),count(i.jointWins),count(i.neutral),int(i.netCredits),int(i.netDeliveries)];
  }),"guard-inheritance");
const impactsText='<p>The parent vetoed '+count(d.parentVetoes)+' of '+count(d.offered)+' Friday offers. The guard kept '+count(d.kept)+' vetoes and reversed '+count(d.released)+'. Reversing means accepting the route change the parent turned down.</p>'+impacts+
  '<p>Vetoes count as costly if they cut weekly credits or Friday deliveries. A profitable veto earns more credits without losing Friday deliveries. Other non-costly vetoes tied on credits without losing Friday deliveries.</p>'+
  '<p>Reversals prevented '+count(d.prevented)+' costly parent vetoes and gave up '+count(d.forgone)+' profitable ones. Of the parent vetoes that reduced the number of Friday deliveries, the guard reversed '+count(primary.inherited.released.serviceLosses)+' of '+count(primary.inherited.all.serviceLosses)+'. The guard recovered '+count(d.missedContractsRecovered)+' specific Friday deliveries from the parent and surrendered '+count(d.servedContractsSurrendered)+'.</p>';
const deliveryHarm=table("Parent vetoes that lost or exchanged actual Friday loads",["Inherited set","Fewer Friday deliveries","More Friday deliveries","At least one exact load missed","AM/PM exchanges"],
  [["All parent vetoes","all"],["Guard kept","kept"],["Guard reversed","released"]].map(([label,key])=>{
    const i=primary.inherited[key];assert.equal(i.swaps,i.specificMisses-i.serviceLosses);return [label,count(i.serviceLosses),count(i.serviceGains),count(i.specificMisses),count(i.swaps)];
  }));
const timeTable=table("Where delivery and earnings differences happened",["Reference","Board","Only guard delivered","Only reference delivered","Net credits"],[["Frozen parent",primary.parentEffects],["Always take",primary.effects]].flatMap(([label,group])=>
 [["Through Thursday","before"],[roundName(8),"am"],[roundName(9),"pm"]].map(([board,key])=>{const c=group[key];return [label,board,count(c.saved),count(c.lost),int(c.netCredits)];})));
const controls=impactsText+section("Count service losses and Friday contract exchanges",deliveryHarm)+section("Follow individual fresh vetoes",freshExamples())+section("Compare morning and afternoon outcomes",timeTable);
const fits=table("Three independently trained guards vs taking all offers",["Guard","Vetoes reversed","Net credits","Credits/week [95% interval]","Friday contracts","Deliveries/week [95% interval]","Tests met"],fresh.fits.map(f=>
 [fitName(f),count(f.decisions.released),int(f.weeklyTotals.always.netCredits),netCI(f.comparisons.always),int(f.friday.comparisons.always.net),fridayCI(f.friday.comparisons.always),achieved(f.goals)+" / 2"]),"guard-fits");
const matched=table("Effect of the learned guard and its matched prior",["Fit","Comparison","Total net credits","Credits/week [95% interval]","Friday contracts","Deliveries/week [95% interval]"],fresh.fits.flatMap(f=>
 [["Trained vs matched prior",f.matchedPrior.trainedVsPrior],["Matched prior vs taking all offers",f.matchedPrior.priorVsAlways],["Matched prior vs frozen parent",f.matchedPrior.priorVsParent]].map(([label,c])=>[fitName(f),label,int(c.netCredits),netCI(c.comparison),int(c.friday.net),fridayCI(c.friday)])),"guard-matched");
const m=primary.matchedPrior.trainedVsPrior;
const contribution='<p>With the same rule but its fitted adjustment removed, the primary changed '+count(primary.matchedPrior.changedVsPrior)+' decisions. Compared with that matched prior, the trained guard earned '+diff(m.netCredits,"credits")+' and delivered '+diff(m.friday.net,"Friday contracts")+'. Both primary intervals include zero.</p>';
const banks=table("Primary guard vs taking all offers",["Bank or Friday ending","Weeks","Net credits","Credits/week [95% interval]","Net Friday contracts","Deliveries/week [95% interval]"],
 [["Fresh closures",all],["Stable Friday hub",fresh.summary.byEnding.stable],["Turning Friday hub",fresh.summary.byEnding.turn],
  ["Development closures",validation.summary.all],["Open depots",clean.summary.all],["Original double-return",archive.summary.all]].map(([label,s])=>
  [label,count(s.weeks),int(s.weeklyTotals.always.netCredits),netCI(s.comparisons.always),int(s.friday.comparisons.always.net),fridayCI(s.friday.comparisons.always)]));
const historyRows=table("Previous bank only · frozen parent veto minus taking the offer",["Weekly Friday service","Parent vetoes","Total net credits","Contracts saved","Contracts lost"],
  [["Lost service","losesService"],["Equal service","equalService"],["Gained service","gainsService"]].map(([label,key])=>{
    const h=history.groups[key];return [label,count(h.weeks),int(h.netCredits),count(h.saved),count(h.lost)];
  }),"guard-history");
const historical='<p>On the original challenge’s '+count(history.weeks)+' weeks, parent fit 211 vetoed '+count(history.vetoes)+' of '+count(history.offers)+' offers. Of those vetoes, '+count(history.adverseCreditOrService)+' reduced net credits or Friday deliveries, and '+count(history.groups.losesService.weeks)+' caused a net loss of Friday service. Those original outcomes motivated this edition.</p>'+historyRows+'<p>All '+count(history.groups.losesService.lost)+' loads lost in the service-reducing group were afternoon contracts. The equal-service group included '+count(history.groups.equalService.swaps)+' morning-for-afternoon exchanges. In hindsight, reversing only the service-reducing vetoes would have recovered '+count(history.hindsightVsParent.netCredits)+' credits and '+count(history.hindsightVsParent.fridayDeliveries)+' deliveries. The guard must decide before it sees afternoon freight.</p><p><a href="./fridayservice.html#results">Original study and service targets →</a></p>';
const tiers={"joint":"Joint selection bounds","earnings-first":"Earnings-first fallback","closest-active":"Closest supported rule","training-risk-quartile":"Training risk quartile"};
const selection=table("Independent training and selection",["Fit","Learning weeks","Natural parent vetoes","Extra truck placements with a veto","Selection weeks","Supported settings","Jointly qualifying settings","Selected rule"],
  models.map(m=>[fitName(m),count(m.training.weeks),count(m.training.natural.vetoes),count(m.training.extraPlacements.vetoes),count(m.selection.weeks),m.selection.supported+" / "+m.selection.candidates.length,count(m.selection.feasible),tiers[m.selection.mode]]));
const methods='<p>Both trucks dispatch twice a day from three depots. On a reopened Friday the parent can veto a different route proposed by the earlier Friday morning dispatcher. This guard can reconsider only those parent vetoes. The simulator charges each dispatcher the same travel costs and 34 credits for a missed signed load.</p>'+
  '<p>Training replays each veto and the offered route. Using twelve public forecast and demand inputs, the guard fits an adjustment to the planner’s afternoon hub probabilities. It prices credits, signed deliveries and the chance of missing a specific load across 18 possible afternoon boards. Learning includes alternate truck placements. Selection uses only positions the parent actually reached.</p>'+fits+
  '<h3>What did the new training add?</h3>'+contribution+matched+'<p>The benchmark uses 16 schedules unseen in training, half with a persistent Friday demand hub and half with a turn. The paired 95% intervals use 2,000 resamples of entire weeks within schedule. Fit 73 was designated primary before training. Fits 101 and 211 are independent replications.</p>'+section("Inspect training and selection",selection)+section("Inspect the fresh endings and control banks",banks)+section("Why revisit vetoes? Results from the original bank",historical);
const feature='<article class="latest-study" id="vetoguard" aria-labelledby="vetoguard-title"><div><h2 id="vetoguard-title">The Friday veto guard</h2><p>Can a second agent rescue the Friday offers that its parent should have taken? Set a service target for '+count(all.weeks)+' fresh weeks. The guard passed both tests against taking every offer. Its frozen parent earned '+count(-parent.netCredits)+' more credits and served '+count(-friday.parent211.net)+' more Friday contracts.</p></div>'+
 '<figure class="load-distribution"><figcaption>Guard vs taking every offer</figcaption>'+[["Total credits",int(always.netCredits)],["Friday contracts",int(friday.always.net)],["Service-losing vetoes reversed",count(inherited.released.serviceLosses)+" of "+count(inherited.all.serviceLosses)]].map(([l,v])=>'<div class="load-bin"><strong>'+l+'</strong><span>'+v+'</span></div>').join("")+'</figure>'+
 '<nav aria-label="Friday veto guard"><a href="./vetoguard.html#challenge">Set a service target →</a><a href="./vetoguard.html#results">Read the results →</a><a href="./vetoguard.html#controls">Inspect the vetoes →</a><a href="./vetoguard.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("vetoguard","vetoguard.html",{verdict:verdictIntro,challenge,results:findings,controls,methods});
await writeSections("vetoguard","studies.html",{feature});
const bank=await loadVetoGuardBank("validation",async(file,digest)=>{
  const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest);return JSON.parse(bytes);
},results.banks.validation);
await writeSampleReport(data,results.suite,validation,"EvalSim Friday veto guard",verifyVetoGuardReport,bank);
