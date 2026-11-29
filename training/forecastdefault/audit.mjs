// Recalculate each dispatch and ledger on its own positions, on independently
// reconstructed public menus. Pair whole weeks and verify the individual Friday loads.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame,chooseClosurePlanner} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseFleetPlanner} from "../../docs/lib/fleetweek-planner.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeReopenSwitchPolicy} from "../../docs/lib/reopenswitch-policy.js";
import {makeVetoGuardPolicy} from "../../docs/lib/vetoguard-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {makeVetoKeepPolicy,forecastKeepHub} from "../../docs/lib/vetokeep-policy.js";
import {makeVetoSavePolicy} from "../../docs/lib/vetosave-policy.js";
import {forecastDefaultProposal,decideForecastDefault} from "../../docs/lib/forecastdefault-policy.js";
import {checkDecisions,independentChoice} from "./audit-decisions.mjs";
import {scoringRows as scoreRows,checkStatistics as checkOutcomesAndMoney,checkAbsolute,checkPair} from "../fleetweek/audit-veto-statistics.mjs";
import {fleetWeekActions,fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {loadForecastDefaultBank} from "../../docs/lib/forecastdefault-study.js";
import {average,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";
const fresh=["forecast-mainline","forecast-turnout","forecast-bridge","forecast-fan","forecast-branch","forecast-junction","forecast-link","forecast-loop","forecast-siding","forecast-transfer","forecast-arc","forecast-curve","forecast-return","forecast-fork","forecast-rail","forecast-handoff"];
const manifests=[
  ["validation",["forecast-yard","forecast-spur"],128,2500000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,8192,2510000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,256,2520000000,null,null],["archive",["double-return"],4096,2530000000,null,null],
];
const refs=["rl","always","parent211","forecast","keep73","guard73","previous","reopen73","planner","fit211","alwaysChallenge"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
const entrants=[false,true].flatMap(active=>fits.map(f=>({...f,active})));
assert.equal(report.suite,"dispatch-forecastdefault-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

const baseline=makeVetoSavePolicy(weights.save73,weights,{active:true,priorOnly:true});
const keep=makeVetoKeepPolicy(weights.keep73,weights);
const oldGuard=makeVetoGuardPolicy(weights.guard73,weights);
const reopening=makeReopenSwitchPolicy(weights.reopen73,weights);
const parent=makeAggregateFridayPolicy(weights.parent211,weights);
function checkOutcomes(p,legal){
  const accept=legal.find(a=>a.id===p.alwaysId),veto=legal.find(a=>a.id===p.parent211Id);
  const totals=[0,1,2].map(()=>({net:0,service:0,harm:0,protect:0,creditWin:0,creditLoss:0,exactHarm:0,exactProtect:0}));
  for(const board of fleetWeekBoardScenarios(9)){
    const terminal=positions=>[...fleetWeekActions({positions,orders:board.orders})]
      .sort((a,b)=>b.net-a.net||b.served-a.served||a.emptyMiles-b.emptyMiles)[0];
    const a=terminal(accept.positions),b=terminal(veto.positions),s=accept.served+a.served-veto.served-b.served;
    const target=totals[board.hub];
    const net=accept.net+a.net-veto.net-b.net,weight=board.weight;
    target.net+=weight*net;target.service+=weight*s;
    target.harm+=weight*Number(s>0);target.protect+=weight*Number(s<0);
    target.creditWin+=weight*Number(net>0);target.creditLoss+=weight*Number(net<0);
    target.exactHarm+=weight*Number(accept.served>veto.served||a.served>b.served);
    target.exactProtect+=weight*Number(accept.served<veto.served||a.served<b.served);
  }
  for(const [h,t] of totals.entries())for(const metric of Object.keys(t))
    assert(Math.abs(p.paired[h][metric]-t[metric])<1e-9,"Incorrect prospective veto outcome: "+metric);
  for(const [h,t] of totals.entries()){
    const side=p.fromVeto?1:-1,expected={net:side*t.net,service:side*t.service,gain:p.fromVeto?t.harm:t.protect,loss:p.fromVeto?t.protect:t.harm};
    for(const [key,value] of Object.entries(expected))assert(Math.abs(p.overrideOutcomes[h][key]-value)<1e-9);
  }
  assert.deepEqual(p.forecastPrior,forecastKeepHub(p.world,weights.keep73.full));
}
function auditCase(c,config) {
  const frames=closureFrames(config),underlying=publicFrames(config);
  checkNotices(frames,underlying,config.closure);
  const w=frames.findIndex(o=>o.incident.status==="warning");
  assert.equal(c.warningEpoch,w<0?null:w);
  assert.equal(c.duration,frames.filter(o=>o.incident.status==="closed").length);
  assert.equal(c.closedAtEnd,frames.at(-1).incident.status==="closed");
  assert.equal(c.fridayStatus,frames[8].incident.status);
  const cache=new Map();
  function board(obs,all){
    const key=9*obs.epoch+3*obs.positions[0]+obs.positions[1];
    if(!cache.has(key)){
      const legal=openMoves(obs,all),p=forecastDefaultProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),reopen73:reopening(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?unrestricted(obs,legal):ids.previous;
      assert.equal(p.defaultId,ids.previous);assert.equal(p.alwaysId,ids.always);assert.equal(p.reopen73Id,ids.reopen73);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.disagreement,ids.always!==ids.previous);
      ids.parent211=parent(obs,legal);assert.equal(p.parent211Id,ids.parent211);
      assert.equal(p.parentVeto,ids.parent211!==ids.always);if(p.parentVeto)checkOutcomes(p,legal);
      ids.guard73=oldGuard(obs,legal);assert.equal(p.guard73Id,ids.guard73);
      ids.keep73=keep(obs,legal);assert.equal(p.keep73Id,ids.keep73);
      assert.equal(p.reversal,ids.parent211!==ids.keep73);
      ids.forecast=baseline(obs,legal);
      assert.equal(p.forecastId,ids.forecast);assert.equal(p.eligible,ids.parent211!==ids.always);
      ids.alwaysChallenge=!p.eligible?ids.forecast:ids.forecast===ids.always?ids.parent211:ids.always;
      assert.equal(p.otherId,ids.alwaysChallenge);
      for(const [i,{model,active}] of entrants.entries()){
        assert.equal(decideForecastDefault(p,model,{noOverride:true}),ids.forecast);
        assert.equal(decideForecastDefault(p,model,{alwaysChallenge:true}),ids.alwaysChallenge);
        for(const [key,priorOnly] of [["model",false],["prior",true]]){
          const opts={diagnostic:active,priorOnly};
          const id=decideForecastDefault(p,model,opts);
          assert.equal(id,independentChoice(p,model,active,priorOnly));
          assert(p.eligible?[ids.forecast,ids.alwaysChallenge].includes(id):id===ids.forecast);
          ids[key+i]=id;
        }
      }
      cache.set(key,{ids,legal});
    }
    return cache.get(key);
  }
  function run(k,record) {
    const actions=[],fridayNet=[];
    const ledger=replay(frames,(obs,all)=>{
      const {ids,legal}=board(obs,all),id=ids[k],move=legal.find(a=>a.id===id);assert(move);actions.push(id);
      if(obs.epoch>=8)fridayNet.push(move.gross-move.emptyCost-move.loadedCost-34*(1-move.served));
      return id;
    },record);
    if(record)assert.deepEqual(fridayNet,record.fridayNet);
    return {actions,ledger,fridayNet};
  }
  for(const k of refs.slice(1))run(k,c[k]);
  const paths=entrants.map((_,i)=>run("model"+i,i===0?c.rl:undefined));
  const priors=entrants.map((_,i)=>run("prior"+i));
  for(const path of [...paths,...priors]) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    assert.deepEqual(path,path.actions[8]===c.previous.actions[8]?c.previous:c.always);
    if(frames[8].incident.status!=="reopened")assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return {paths:paths.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always),
    priors:priors.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always)};
}
const scoringRows=(cases,paths)=>scoreRows(cases,paths,refs);
function checkStatistics(rows,stats){
  checkOutcomesAndMoney(rows,stats,refs);
  const tests={netParent:stats.comparisons.parent211.net95[0]>0,fridayParent:stats.friday.comparisons.parent211.perWeek95[0]>0,
    netAlways:stats.comparisons.always.net95[0]>0,fridayAlways:stats.friday.comparisons.always.perWeek95[0]>0};
  assert.deepEqual(stats.goals,{...tests,joint:Object.values(tests).every(Boolean)});
}

for(const [split,families,count,first,starts,durations] of manifests) {
  const {cases}=await loadForecastDefaultBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=entrants.map(()=>[]),priors=entrants.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);}
  }
  const routes=Object.fromEntries(refs.map(key=>[key,cases.map(c=>c[key])])),populations=[],pairs=new Map(),verified=new Map();
  function equivalent(rows){
    const index=populations.findIndex(old=>old.every((path,i)=>path===rows[i]));
    return index<0?populations.push(rows)-1:index;
  }
  function checkContrast(left,right,result){
    const key=equivalent(left)+"/"+equivalent(right);
    if(pairs.has(key))assert.deepEqual(result,pairs.get(key));
    else{checkPair(cases,left,right,result);pairs.set(key,result);}
  }
  {
    checkContrast(routes.parent211,routes.always,s.parentVsAlways);
    checkContrast(routes.forecast,routes.always,s.forecastVsAlways);
    checkContrast(routes.forecast,routes.parent211,s.forecastVsParent);
    checkContrast(routes.alwaysChallenge,routes.forecast,s.challengeVsForecast);
    assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
    for(const k of ["previous","fit211","always","parent211","guard73","keep73","forecast","alwaysChallenge","reopen73"])checkContrast(routes[k],routes.planner,s.baselineVsPlanner[k]);
  }
  const arms=[...s.fits,...s.diagnosticFits];
  for(const [i,f] of entrants.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=arms[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.arm,f.active?"diagnostic":"deployed");assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    const key=equivalent(paths[i]);
    if(verified.has(key)){
      for(const field of ["comparisons","weeklyTotals","friday","goals"])assert.deepEqual(stats[field],verified.get(key)[field]);
    }else{checkStatistics(rows,stats);verified.set(key,stats);}
    checkAbsolute(rows,"agent",stats.absolute);checkDecisions(cases,paths[i],stats);checkDecisions(cases,priors[i],stats.matchedPrior);
    assert.equal(stats.combinedClaim,stats.goals.joint&&stats.mechanism.preservesCatches);
    if(f.active)checkContrast(paths[i],paths[i-fits.length],stats.vsDeployed);
    checkContrast(paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkContrast(priors[i],routes.always,stats.matchedPrior.priorVsAlways);
    checkContrast(priors[i],routes.parent211,stats.matchedPrior.priorVsParent);
    checkContrast(priors[i],routes.forecast,stats.matchedPrior.priorVsForecast);
    assert.equal(stats.matchedPrior.changedVsPrior,paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length);
    if(i===0){
      const checkSection=(group,section)=>{
        assert.equal(section.weeks,group.length);
        for(const k of ["agent",...refs])assert.deepEqual(section.policies[k],average(group,k));
        checkStatistics(group,section);
        for(const k of ["agent",...refs])checkAbsolute(group,k,section.scoreboard[k]);
      };
      checkSection(rows,s.summary.all);
      for(const family of families)checkSection(rows.filter(r=>r.family===family),s.summary.byFamily[family]);
      if(split==="test"||split==="clean"){
        const stable=new Set(["forecast-mainline","forecast-bridge","forecast-branch","forecast-link","forecast-siding","forecast-arc","forecast-return","forecast-rail"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited","forecast default",split,cases.length,"weeks,",22*cases.length,"policy paths, exact Friday scoreboards, matched controls and the four whole-bank tests.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
