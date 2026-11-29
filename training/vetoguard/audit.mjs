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
import {vetoGuardProposal,decideVetoGuard,vetoGuardEstimates} from "../../docs/lib/vetoguard-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {fleetWeekActions,fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {loadVetoGuardBank} from "../../docs/lib/vetoguard-study.js";
import {average,paired,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";
const fresh=["veto-relay","veto-ramp","veto-pivot","veto-return","veto-weave","veto-exchange","veto-transfer","veto-circuit","veto-shuttle","veto-bend","veto-ring","veto-lane","veto-crosshaul","veto-overpass","veto-loopback","veto-handoff"];
const manifests=[
  ["validation",["veto-crossing","veto-spur"],128,1950000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,4096,1960000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,256,1970000000,null,null],["archive",["double-return"],4096,1980000000,null,null],
];
const refs=["rl","always","parent211","previous","reopen73","planner","fit211"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
assert.equal(report.suite,"dispatch-vetoguard-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

const reopening=makeReopenSwitchPolicy(weights.reopen73,weights);
const parent=makeAggregateFridayPolicy(weights.parent211,weights);
function checkOutcomes(p,legal){
  const accept=legal.find(a=>a.id===p.alwaysId),veto=legal.find(a=>a.id===p.parent211Id);
  const totals=[0,1,2].map(()=>({net:0,service:0,risk:0,anyRisk:0}));
  for(const board of fleetWeekBoardScenarios(9)){
    const terminal=positions=>[...fleetWeekActions({positions,orders:board.orders})]
      .sort((a,b)=>b.net-a.net||b.served-a.served||a.emptyMiles-b.emptyMiles)[0];
    const a=terminal(accept.positions),b=terminal(veto.positions),s=accept.served+a.served-veto.served-b.served;
    const target=totals[board.hub];
    target.net+=board.weight*(accept.net+a.net-veto.net-b.net);target.service+=board.weight*s;
    target.risk+=board.weight*Number(s>0);target.anyRisk+=board.weight*Number(accept.served>veto.served||a.served>b.served);
  }
  for(const [i,hub] of p.rank.entries())for(const k of Object.keys(totals[hub]))
    assert(Math.abs(p.outcomes[i][k]-totals[hub][k])<1e-9,"Incorrect prospective veto outcome: "+k);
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
      const legal=openMoves(obs,all),p=vetoGuardProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),reopen73:reopening(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?unrestricted(obs,legal):ids.previous;
      assert.equal(p.defaultId,ids.previous);assert.equal(p.alwaysId,ids.always);assert.equal(p.reopen73Id,ids.reopen73);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.disagreement,ids.always!==ids.previous);assert.equal(p.eligible,eligible);
      ids.parent211=parent(obs,legal);assert.equal(p.parent211Id,ids.parent211);
      assert.equal(p.parentVeto,ids.parent211!==ids.always);if(p.parentVeto)checkOutcomes(p,legal);
      for(const [i,{model}] of fits.entries()){
        for(const [key,options] of [["model",{}],["prior",{priorOnly:true}]]){
          const e=vetoGuardEstimates(p,model,options),s=model.settings;
          const undo=p.parentVeto&&e.risk>=s.riskFloor&&(s.riskOnly||e.service>=0&&e.net+s.serviceCredit*e.service>s.hurdle);
          const id=undo?ids.always:ids.parent211;
          assert.equal(decideVetoGuard(p,model,options),id);ids[key+i]=id;
        }
        assert.equal(decideVetoGuard(p,model,{keepParent:true}),ids.parent211);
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
  const paths=fits.map((_,i)=>run("model"+i,i===0?c.rl:undefined));
  const priors=fits.map((_,i)=>run("prior"+i));
  for(const path of [...paths,...priors]) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    assert.deepEqual(path,path.actions[8]===c.previous.actions[8]?c.previous:c.always);
    if(frames[8].incident.status!=="reopened")assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return {paths:paths.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always),
    priors:priors.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always)};
}
const signed=id=>/^C\||\|C$/.test(id);
function fridayFlags(actions){return actions.slice(8).map(signed);}
function scoringRows(cases,paths) {
  return cases.map((c,i)=>{
    const policies={agent:paths[i],...Object.fromEntries(refs.map(k=>[k,c[k]]))};
    return {family:c.family,fridays:Object.fromEntries(Object.entries(policies).map(([k,p])=>[k,fridayFlags(p.actions)])),
      ...Object.fromEntries(Object.entries(policies).map(([k,p])=>[k,p.ledger]))};
  });
}
function checkStatistics(rows,stats) {
  const fridays=rows.map(r=>({family:r.family,...Object.fromEntries(Object.entries(r.fridays).map(([k,f])=>
    [k,{net:f.filter(Boolean).length,served:0}]))}));
  assert.equal(stats.friday.agentTotal,fridays.reduce((s,r)=>s+r.agent.net,0));
  for(const k of refs){
    const weekly=paired(rows,k);assert.deepEqual(stats.comparisons[k],weekly);
    const netCredits=rows.reduce((s,r)=>s+r.agent.net-r[k].net,0);
    const netDeliveries=rows.reduce((s,r)=>s+r.agent.served-r[k].served,0);
    assert.deepEqual(stats.weeklyTotals[k],{netCredits,netDeliveries,deliveriesPerWeek:netDeliveries/rows.length,
      deliveriesPerWeek95:weekly.service95.map(v=>v/10)});
    let saved=0,lost=0;
    for(const {fridays:d} of rows)for(const i of [0,1]){
      if(d.agent[i]&&!d[k][i])saved++;if(d[k][i]&&!d.agent[i])lost++;
    }
    const delta=paired(fridays,k);
    assert.deepEqual(stats.friday.comparisons[k],{saved,lost,net:saved-lost,perWeek:delta.net,perWeek95:delta.net95});
  }
  const netAlways=stats.comparisons.always.net95[0]>0,fridayAlways=stats.friday.comparisons.always.perWeek95[0]>=0;
  assert.deepEqual(stats.goals,{netAlways,fridayAlways,joint:netAlways&&fridayAlways});
}
function checkAbsolute(rows,k,point) {
  const byRound=[0,1].map(i=>rows.reduce((n,r)=>n+Number(r.fridays[k][i]),0));
  const [fridayAM,fridayPM]=byRound,weeks=rows.length,fridayTotal=fridayAM+fridayPM;
  const netCredits=rows.reduce((n,r)=>n+r[k].net,0);
  assert.deepEqual(point,{weeks,netCredits,meanNet:netCredits/weeks,fridayAM,fridayPM,fridayTotal,fridayPerWeek:fridayTotal/weeks});
}
function auditEvidence(cases,paths,stats){
  const items=cases.flatMap((c,i)=>{
    if(c.parent211.actions[8]===c.always.actions[8])return [];
    const delta=[8,9].map(t=>Number(signed(c.parent211.actions[t]))-Number(signed(c.always.actions[t])));
    return [{c,path:paths[i],kept:paths[i].actions[8]===c.parent211.actions[8],credit:c.parent211.ledger.net-c.always.ledger.net,
      service:delta[0]+delta[1],delta}];
  });
  const group={all:items,kept:items.filter(r=>r.kept),released:items.filter(r=>!r.kept)};
  const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0);
  for(const [key,rows] of Object.entries(group)){
    const adverse=rows.filter(r=>r.credit<0||r.service<0),win=rows.filter(r=>r.credit>0&&r.service>=0);
    assert.deepEqual(stats.inherited[key],{weeks:rows.length,adverse:adverse.length,jointWins:win.length,neutral:rows.length-adverse.length-win.length,
      creditLosses:rows.filter(r=>r.credit<0).length,serviceLosses:rows.filter(r=>r.service<0).length,serviceGains:rows.filter(r=>r.service>0).length,
      swaps:rows.filter(r=>r.delta.includes(-1)&&r.delta.includes(1)).length,specificMisses:rows.filter(r=>r.delta.includes(-1)).length,
      saved:sum(rows,r=>r.delta.filter(n=>n>0).length),lost:sum(rows,r=>r.delta.filter(n=>n<0).length),netDeliveries:sum(rows,r=>r.service),netCredits:sum(rows,r=>r.credit)});
    if(key==="all")continue;
    for(const [label,take] of [["Adverse",adverse[0]],["Win",win[0]]]){
      const c=take?.c,example=c?{family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:take.path,parent211:c.parent211,always:c.always,previous:c.previous,reopen73:c.reopen73,fit211:c.fit211}:null;
      assert.deepEqual(stats.examples[key+label],example);
    }
  }
  const {kept,released}=stats.inherited;
  assert.deepEqual(stats.decisions,{reopenedWeeks:cases.filter(c=>c.fridayStatus==="reopened").length,
    offered:cases.filter(c=>c.always.actions[8]!==c.previous.actions[8]).length,parentVetoes:items.length,
    kept:kept.weeks,released:released.weeks,prevented:released.adverse,remaining:kept.adverse,forgone:released.jointWins,
    missedContractsRecovered:released.lost,servedContractsSurrendered:released.saved});
  for(const [ref,effect] of [["parent211",stats.parentEffects],["always",stats.effects]]){
    const sums=Object.fromEntries(["before","am","pm"].map(k=>[k,{saved:0,lost:0,netDeliveries:0,netCredits:0}]));
    for(const [i,c] of cases.entries()){
      const p=paths[i],b=c[ref];
      for(let t=0;t<10;t++){
        const g=t<8?sums.before:t===8?sums.am:sums.pm,delta=Number(signed(p.actions[t]))-Number(signed(b.actions[t]));
        g.saved+=Number(delta>0);g.lost+=Number(delta<0);g.netDeliveries+=delta;
        if(t>=8)g.netCredits+=p.fridayNet[t-8]-b.fridayNet[t-8];
      }
      sums.before.netCredits+=p.ledger.net-b.ledger.net-p.fridayNet[0]-p.fridayNet[1]+b.fridayNet[0]+b.fridayNet[1];
    }
    assert.deepEqual(sums,effect);
  }
}
function checkPair(cases,paths,otherPaths,reported) {
  const rows=cases.map((c,i)=>({family:c.family,agent:paths[i].ledger,other:otherPaths[i].ledger}));
  const comparison=paired(rows,"other"), netCredits=rows.reduce((s,r)=>s+r.agent.net-r.other.net,0),
    netDeliveries=rows.reduce((s,r)=>s+r.agent.served-r.other.served,0);
  let saved=0,lost=0;
  const fridayRows=cases.map((c,i)=>{
    let n=0;
    for(const t of [8,9]){const diff=Number(signed(paths[i].actions[t]))-Number(signed(otherPaths[i].actions[t]));n+=diff;
      saved+=Number(diff>0);lost+=Number(diff<0);}
    return {family:c.family,agent:{net:n,served:0},other:{net:0,served:0}};
  });
  const sample=paired(fridayRows,"other");
  assert.deepEqual(reported,{comparison,netCredits,netDeliveries,friday:{saved,lost,net:saved-lost,perWeek:sample.net,perWeek95:sample.net95}});
}
for(const [split,families,count,first,starts,durations] of manifests) {
  const {cases}=await loadVetoGuardBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);}
  }
  {
    checkPair(cases,cases.map(c=>c.parent211),cases.map(c=>c.always),s.parentVsAlways);
    assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
    for(const k of ["previous","fit211","always","parent211","reopen73"])checkPair(cases,cases.map(c=>c[k]),cases.map(c=>c.planner),s.baselineVsPlanner[k]);
  }
  for(const [i,f] of fits.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=s.fits[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);checkAbsolute(rows,"agent",stats.absolute);auditEvidence(cases,paths[i],stats);
    checkPair(cases,paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkPair(cases,priors[i],cases.map(c=>c.always),stats.matchedPrior.priorVsAlways);
    checkPair(cases,priors[i],cases.map(c=>c.parent211),stats.matchedPrior.priorVsParent);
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
        const stable=new Set(["veto-relay","veto-pivot","veto-weave","veto-transfer","veto-shuttle","veto-ring","veto-crosshaul","veto-loopback"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited","veto guard",split,cases.length,"weeks,",12*cases.length,"policy paths, exact Friday scoreboards, matched controls and the two whole-bank tests.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
