import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {verifyFridayServiceReport} from "../../docs/lib/fridayservice-benchmark.js";
import {policyNames,rankPolicies} from "../../docs/lib/fridayservice-target.js";
import {count,digits,signed,table,writeSections} from "../fleetweek/render-decisions.mjs";
import {section,writeSampleReport} from "../closure/repair-tables.mjs";

const data=new URL("../../docs/data/fridayservice/",import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,data),"utf8"));
const [results,challengers]=await Promise.all([read("results.json"),read("challengers.json")]);
assert.deepEqual(challengers.banks,results.banks);
const [models,aggregateModels]=await Promise.all(["fit-","aggregate-fit-"].map(prefix=>Promise.all(results.fitSeeds.map(seed=>read(prefix+seed+".json")))));
const {test:fresh,clean,archive,validation}=results.splits,all=fresh.summary.all;
const primary=fresh.fits.find(f=>f.seed===results.primarySeed);
const total=2*all.weeks, initial=all.scoreboard.always.fridayTotal;
const second=challengers.splits.test;
const aggregate=second.fits.find(f=>f.seed===challengers.primarySeed);
const label=(f,group="Strict service")=>group+" "+f.seed+" · "+(f.seed===results.primarySeed?"primary":"secondary");
const cohorts=[{name:"Strict service screen",short:"Strict service",run:fresh,fit:primary},{name:"Aggregate Friday service",short:"Aggregate service",run:second,fit:aggregate}];
const fmt=(n,places=0)=>signed(n,places);
const ci=(point,bounds,places)=>fmt(point,places)+" ["+bounds.map(n=>fmt(n,places)).join(", ")+"]";
const netCI=c=>ci(c.net,c.net95,3);
const friCI=f=>ci(f.perWeek,f.perWeek95,5);
const verdict=g=>g?"Met":"Missed";
const percent=n=>digits(100*n/total,3)+"%";
const direction=(n,unit)=>n===0?"the same number of "+unit:count(Math.abs(n))+(n>0?" more ":" fewer ")+unit;
const entrants=[...fresh.fits.map(f=>({id:"fit-"+f.seed,name:label(f),...f.absolute})),
  ...second.fits.map(f=>({id:"challenger-"+f.seed,name:label(f,"Aggregate service"),...f.absolute})),
  ...Object.entries(policyNames).map(([id,name])=>({id,name,...all.scoreboard[id]}))];
const {leaders,qualifying,rows}=rankPolicies(entrants,initial);
assert(leaders.length>0);assert.deepEqual(primary.absolute,all.scoreboard.agent);
for(const p of entrants)assert(p.weeks===all.weeks&&p.fridayTotal===p.fridayAM+p.fridayPM&&Number.isSafeInteger(p.netCredits));
const winner=leaders.map(p=>p.name).join(" and ");
const initialTable='<div class="table-frame" role="region" aria-label="Service and earnings by dispatcher" tabindex="0"><table id="service-ranks"><caption>Service and earnings on the same '+count(all.weeks)+' weeks</caption><thead><tr><th scope="col">Dispatcher</th><th scope="col">Friday contracts delivered</th><th scope="col">Total net credits</th><th scope="col">Target result</th></tr></thead><tbody>'+
  rows.map(p=>'<tr data-policy="'+p.id+'" data-friday="'+p.fridayTotal+'" data-credits="'+p.netCredits+'"'+(leaders.includes(p)?' class="service-leader"':'')+'><th scope="row">'+p.name+'</th><td>'+count(p.fridayTotal)+' · '+percent(p.fridayTotal)+'</td><td>'+count(p.netCredits)+'</td><td>'+(leaders.includes(p)?(leaders.length===1?"Highest net":"Tied highest net"):p.fridayTotal>=initial?"Meets target":"Below target")+'</td></tr>').join('')+'</tbody></table></div>';
const challenge='<div id="service-board" data-bank="'+results.banks.test+'" data-total="'+total+'" data-default="'+initial+'"><p>Every dispatcher faces '+count(total)+' signed Friday contracts, two per simulated week. The starting target matches the service of taking every reopened-depot switch.</p>'+
  '<div class="service-panel"><div class="service-controls" id="target-controls" hidden><div class="field-pair"><div><label id="service-input-label" for="service-min">Minimum signed contracts</label><input id="service-min" type="number" min="0" max="'+total+'" step="1" value="'+initial+'" aria-describedby="service-feedback"></div><div><label for="service-unit">Target units</label><select id="service-unit"><option value="count">Contracts</option><option value="percent">Percent</option></select></div></div>'+
  '<div id="target-presets" aria-label="Target presets"><button type="button" value="always">Match always switching</button><button type="button" value="highest">Highest service</button><button type="button" value="zero">Any service</button></div></div>'+
  '<div class="service-output" aria-live="polite" aria-atomic="true"><strong id="service-winner">'+(leaders.length>1?leaders.length+' dispatchers tie':winner)+'</strong><p id="service-ties">'+(leaders.length>1?winner:'')+'</p><p id="service-result">'+(leaders.length===1?"Highest qualifying net":"Tied for the highest net")+' · '+count(leaders[0].netCredits)+' credits across '+count(all.weeks)+' weeks.</p><p id="service-summary">'+qualifying.length+' of '+rows.length+' policies meet '+count(initial)+' contracts ('+percent(initial)+').</p></div></div>'+
  '<p id="service-feedback" role="status"></p>'+initialTable+
  '<div class="service-target-links" id="service-link-tools" hidden><button id="target-copy" type="button">Copy target link</button><a id="target-link" href="./fridayservice.html?minFriday='+initial+'#challenge">Open target link</a></div>'+
  '<noscript><p>The table shows the always-switch service target. Use the exact delivery and credit totals to compare other minimums.</p></noscript><p>The ranking compares observed earnings. Qualification uses exact counts. Percentage targets round up to a whole contract. Target links share the threshold and published policies. Uploaded agents stay on your device.</p></div>';
const pass=g=>Number(g.netAlways)+Number(g.fridayAlways);
const conclusion=["met neither test","met one of the two tests","met both tests"];
const aNet=aggregate.weeklyTotals.always.netCredits,aFriday=aggregate.friday.comparisons.always.net;
const outcomes=table("Two preregistered primary agents vs taking every switch",["Primary agent","Net credits","Credits/week [95% interval]","Higher earnings","Friday deliveries","Deliveries/week [95% interval]","Keep service"],cohorts.map(({name,fit})=>{
 const w=fit.weeklyTotals.always,c=fit.comparisons.always,v=fit.friday.comparisons.always;
 return [name,fmt(w.netCredits),netCI(c),verdict(fit.goals.netAlways),fmt(v.net),friCI(v),verdict(fit.goals.fridayAlways)];
}),"service-tests");
const contrasts=table("Exact differences on the same held-out weeks",["Primary policy","Reference","Only primary delivered","Only reference delivered","Net Friday deliveries","Net credits","Credits/week [95% interval]"],cohorts.flatMap(({short,fit})=>
 Object.entries(policyNames).map(([id,name])=>{const f=fit.friday.comparisons[id],w=fit.weeklyTotals[id];return [short,name,count(f.saved),count(f.lost),fmt(f.net),fmt(w.netCredits),netCI(fit.comparisons[id])];})),"service-comparisons");
const secondary=second.fits.find(f=>f.seed===211);
const secondaryNote='<p>Aggregate fit 211 earned '+direction(secondary.weeklyTotals.always.netCredits,"credits")+' and delivered '+direction(secondary.friday.comparisons.always.net,"Friday contracts")+'. Its earnings interval cleared zero, but its Friday interval included a small loss. None of the six fits passed both tests.</p>';
const tests='<p class="finding"><strong>The aggregate service agent '+conclusion[pass(aggregate.goals)]+' on '+count(all.weeks)+' fresh weeks.</strong> Against always taking the offer, it earned '+direction(aNet,"credits")+' and delivered '+direction(aFriday,"Friday contracts")+'. The strict-screen agent matched the baseline on every dispatch.</p>'+outcomes+secondaryNote+
 '<p>Each study required more net earnings and at least as many Friday deliveries. The lower 95% bound must be positive for earnings and at least zero for service. A tie passes only the service test. These criteria were set before scoring and stay fixed at every public service target.</p>'+section("Compare each primary with all five frozen dispatchers",contrasts);
const offers=table("What vetoing would have changed",["Primary policy","Decision","Offers","Profitable / tied / costly","Net credits if vetoed","Friday contracts saved / lost"],cohorts.flatMap(({short,fit})=>
 ["vetoed","accepted"].map(key=>{const o=fit.opportunities[key];return [short,key==="vetoed"?"Vetoed":"Accepted",count(o.weeks),[o.wins,o.ties,o.losses].map(count).join(" / "),fmt(o.netCredits),count(o.saved)+" / "+count(o.lost)];})),"service-offers");
const reliability=table("Trained method minus matched control",["Primary agent","Control","Net credits","Credits/week [95% interval]","Friday contracts","Deliveries/week [95% interval]"],cohorts.flatMap(({short,fit})=>{
 const views=[["Public-value rule",fit.matchedPrior.trainedVsPrior]];
 if(fit.matchedScreen)views.push(["Veto every eligible move",fit.matchedScreen.trainedVsScreen]);
 return views.map(([name,c])=>[short,name,fmt(c.netCredits),netCI(c.comparison),fmt(c.friday.net),friCI(c.friday)]);
}),"service-controls-table");
const timing=table("Realized differences vs accepting every offer",["Primary agent","Period","Only primary delivered","Only always delivered","Net credits"],cohorts.flatMap(({short,fit})=>[["Before Friday","before"],["Friday AM","am"],["Friday PM","pm"]].map(([name,k])=>{
 const e=fit.effects[k];return [short,name,count(e.saved),count(e.lost),fmt(e.netCredits)];
})));
const d=aggregate.decisions;
const prior=aggregate.matchedPrior.trainedVsPrior;
const learnedEffect='<p>Replacing the aggregate primary’s fitted corrections with its public estimates changed '+count(aggregate.matchedPrior.changedVsPrior)+' decisions. The trained rule earned '+direction(prior.netCredits,"credits")+' and delivered '+direction(prior.friday.net,"Friday contracts")+' against that control. Both intervals include zero.</p>';
const controls='<p>Both agents saw '+count(d.offered)+' different dispatches offered after a depot reopened. The aggregate primary vetoed '+count(d.vetoed)+' of them. Each veto restores frozen positioning fit 101’s route. Replaying both routes shows which vetoes would have paid while keeping service.</p>'+
 '<p>The aggregate agent missed '+count(d.missedUsefulVetoes)+' offers where a veto would have raised earnings without losing Friday deliveries, and made '+count(d.falseVetoes)+' vetoes that cost credits or service.</p>'+offers+
 '<p>The three counts show offers on which vetoing would have earned more, the same, or fewer credits. The accepted group shows what vetoing those offers would have done on identical freight.</p>'+section("Compare the morning and afternoon",timing)+
 '<h3>What did the learned adjustment add?</h3><p>The public-value control keeps the selected rule and removes its fitted adjustment. For the strict-screen agent, a second control vetoes every admissible offer without an earnings test.</p>'+learnedEffect+reliability;
const fitRows=cohorts.flatMap(({short,run})=>run.fits.map(f=>[label(f,short),count(f.decisions.vetoed),fmt(f.weeklyTotals.always.netCredits),netCI(f.comparisons.always),fmt(f.friday.comparisons.always.net),friCI(f.friday.comparisons.always),conclusion[pass(f.goals)]]));
const fits=table("Primary and secondary fits vs taking every offer",["Fit","Vetoes","Net credits","Credits/week [95% interval]","Friday contracts","Deliveries/week [95% interval]","Result"],fitRows,"service-fits");
const selection=table("Strict-screen training and selection",["Fit","Training weeks","Different proposals on selection","Selection weeks","Settings that qualified","Selected rule"],models.map(m=>[label(m),count(m.training.weeks),count(m.selection.disagreements),count(m.selection.weeks),m.selection.feasible+" / "+m.selection.candidates.length,m.settings.alwaysAccept?"Always accept":m.settings.screen]));
const modes={"joint":"Both selection bounds passed","service-first":"Service-first fallback","closest-active":"Closest supported rule","always-veto-emergency":"Veto every offer"};
const aggregateSelection=table("Aggregate rule on separate selection weeks",["Fit","Rule selection","Jointly qualifying settings","Vetoes","Net credits vs always","Friday contracts vs always"],aggregateModels.map(f=>{
 const chosen=f.settings.alwaysVeto?f.selection.emergency:f.selection.candidates.find(c=>Object.entries(f.settings).every(([k,v])=>c.settings[k]===v));
 assert(chosen);return [label(f,"Aggregate service"),modes[f.selection.mode],f.selection.feasible+" / "+f.selection.candidates.length,count(chosen.vetoed),fmt(chosen.net),fmt(chosen.service)];
}));
const bankTable=table("Aggregate primary minus accepting all offers",["Bank or ending","Weeks","Net credits","Credits/week [95% interval]","Friday contracts","Deliveries/week [95% interval]"],[
 ["Fresh closures",second.summary.all],["Stable Friday hub",second.summary.byEnding.stable],["Turning Friday hub",second.summary.byEnding.turn],["Development closures",challengers.splits.validation.summary.all],["Open depots",challengers.splits.clean.summary.all],["Original double-return",challengers.splits.archive.summary.all]
].map(([l,a])=>[l,count(a.weeks),fmt(a.weeklyTotals.always.netCredits),netCI(a.comparisons.always),fmt(a.friday.comparisons.always.net),friCI(a.friday.comparisons.always)]));
const m=models.find(m=>m.seed===results.primarySeed);
assert.equal(aggregateModels.find(m=>m.seed===challengers.primarySeed).selection.mode,"service-first");
const methods='<p>Two trucks dispatch twice daily from three depots. The default accepts every different Friday move the frozen Friday morning dispatcher proposes after reopening. A veto keeps positioning fit 101’s move. Both routes face the same future freight and the same 34-credit penalty for a missed signed load.</p>'+
 '<p>The first experiment trained 32 shallow decision trees on paired routes. On '+count(m.selection.weeks)+' separate selection weeks the primary saw '+count(m.selection.disagreements)+' different offers. Only '+count(m.selection.admissible.pointwise)+' could preserve deliveries on every possible Friday board. None cleared the earnings rule. All three fits used their registered fallback and took every offer.</p>'+
 '<p>The aggregate experiment was registered after strict-screen selection and before either experiment opened the fresh bank. It trained one 32-tree model for credits and one for signed deliveries on separate weeks. It tested 144 ways to weigh those predictions, allowing service gains and losses to offset across weeks. The aggregate primary used its registered service-first fallback because no candidate met both training-selection bounds. Each experiment named fit 73 as primary before training. Fits 101 and 211 test repeatability.</p>'+fits+
 '<p>The fresh bank covers eight schedules unseen in either training run. Paired 95% intervals use 2,000 resamples of whole weeks within schedule, keeping Friday’s two signed loads together.</p>'+section("Inspect the training and selection",selection+aggregateSelection)+section("Compare Friday endings and control banks",bankTable);
const feature='<article class="latest-study" id="fridayservice" aria-labelledby="fridayservice-title"><div><h2 id="fridayservice-title">The Friday service challenge</h2><p>Set how many signed Friday loads your fleet must deliver. Compare '+entrants.length+' dispatchers on the same '+count(all.weeks)+' weeks and enter your own agent. The aggregate service primary '+conclusion[pass(aggregate.goals)]+' against taking every switch.</p></div>'+
 '<figure class="load-distribution"><figcaption>Aggregate primary vs taking every switch</figcaption>'+[["Total net credits",fmt(aNet)],["Friday contracts",fmt(aFriday)],["Strict-screen primary","Matched always switching"]].map(([l,val])=>'<div class="load-bin"><strong>'+l+'</strong><span>'+val+'</span></div>').join("")+'</figure>'+
 '<nav aria-label="Friday service challenge"><a href="./fridayservice.html#challenge">Set a service target →</a><a href="./fridayservice.html#results">Read the fresh results →</a><a href="./fridayservice.html#controls">Inspect the vetoes →</a><a href="./fridayservice.html#own-agent">Benchmark your agent →</a></nav></article>';
await writeSections("fridayservice","fridayservice.html",{challenge,results:tests,controls,methods});
await writeSections("fridayservice","studies.html",{feature});
await writeSampleReport(data,results.suite,validation,"EvalSim Friday service fleet",verifyFridayServiceReport);
