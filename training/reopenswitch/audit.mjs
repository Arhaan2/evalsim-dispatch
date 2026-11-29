// Recalculate each dispatch and ledger on its own positions, on independently
// reconstructed public menus. Pair whole weeks and verify the individual Friday loads.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame,chooseClosurePlanner} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseFleetPlanner} from "../../docs/lib/fleetweek-planner.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {reopenSwitchProposal,decideReopenSwitch,fittedOdds} from "../../docs/lib/reopenswitch-policy.js";
import {loadReopenSwitchBank} from "../../docs/lib/reopenswitch-study.js";
import {average,paired,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {verifyScores} from "../fleetweek/verify-split.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";

const fresh=["open-relay","open-ramp","open-pivot","open-return","open-weave","open-exchange","open-transfer","open-circuit"];
const manifests=[
  ["validation",["open-crossing","open-spur"],128,1750000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,4096,1760000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,512,1770000000,null,null],["archive",["double-return"],4096,1780000000,null,null],
];
const refs=["rl","previous","fit211","planner","always","return73"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
assert.equal(report.suite,"dispatch-reopenswitch-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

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
      const legal=openMoves(obs,all),p=reopenSwitchProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),return73:unrestricted(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?ids.return73:ids.previous;
      assert.equal(p.eligible,eligible);assert.equal(p.defaultId,ids.previous);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.return73Id,ids.return73);assert.equal(p.challengerId,ids.always);assert.equal(p.disagreement,ids.always!==ids.previous);
      for(const [i,{model}] of fits.entries()) {
        let selected=ids.previous,priorSelected=ids.previous;
        if(p.disagreement && !model.settings.alwaysDefault) {
          const {blend,netHurdle,minService,protectAM}=model.settings,odds=fittedOdds(p,model);
          assert(Math.abs(odds.reduce((x,y)=>x+y,0)-1)<1e-12);
          assert(odds.every(v=>v>=0 && v<=1+1e-12));
          const mass=p.prior.map((v,h)=>v+blend*(odds[h]-v));
          const actionFrom=probabilities=>{
            const forecast=k=>p.immediate[k]+probabilities.reduce((s,v,h)=>s+v*p.terminal[k][h],0);
            return (!protectAM||p.immediate.service>=0) && forecast("net")>netHurdle && forecast("service")>=minService?ids.always:ids.previous;
          };
          selected=actionFrom(mass);priorSelected=actionFrom(p.prior);
        }
        assert.equal(decideReopenSwitch(p,model),selected);
        assert.equal(decideReopenSwitch(p,model,{plannerBeliefs:true}),priorSelected);
        assert.equal(decideReopenSwitch(p,model,{alwaysDefault:true}),ids.previous);
        assert.equal(decideReopenSwitch(p,model,{alwaysAccept:true}),ids.always);
        ids["model"+i]=selected;ids["prior"+i]=priorSelected;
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
  return {paths,priors};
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
  const {fit211}=stats.friday.comparisons,{planner,previous}=stats.comparisons;
  const goals={fridayFit211:fit211.perWeek95[0]>0,profitPlanner:planner.net95[0]>0,
    retainDeliveries101:previous.service95[0]>=0,retainProfit101:previous.net95[0]>=0};
  assert.deepEqual(stats.goals,{...goals,joint:Object.values(goals).every(Boolean)});
}
function auditEvidence(cases,paths,stats) {
  const proposals=cases.flatMap((c,i)=>c.always.actions[8]===c.previous.actions[8]?[]:[{c,path:paths[i],
    accepted:paths[i].actions[8]===c.always.actions[8],net:c.always.ledger.net-c.previous.ledger.net,
    service:c.always.ledger.served-c.previous.ledger.served}]);
  const sum=(items,select)=>items.reduce((total,item)=>total+select(item),0);
  const rate=(n,d)=>d?n/d:null;
  const groups={taken:proposals.filter(v=>v.accepted),skipped:proposals.filter(v=>!v.accepted)};
  const examples={};
  for(const [kind,items] of Object.entries(groups)){
    const won=items.filter(r=>r.net>0),lostItems=items.filter(r=>r.net<0);
    const delta=(r,t)=>Number(signed(r.c.always.actions[t]))-Number(signed(r.c.previous.actions[t]));
    const count=direction=>sum(items,r=>[8,9].filter(t=>delta(r,t)===direction).length);
    assert.deepEqual(stats.opportunities[kind],{weeks:items.length,wins:won.length,losses:lostItems.length,
      ties:items.length-won.length-lostItems.length,winCredits:sum(won,r=>r.net),lossCredits:sum(lostItems,r=>r.net),
      jointWins:won.filter(r=>r.service>=0).length,saved:count(1),lost:count(-1),
      netDeliveries:sum(items,r=>r.service),netCredits:sum(items,r=>r.net)});
    for(const [outcome,subset] of [["Win",won],["Loss",lostItems]]){
      const row=subset[0];let example=null;
      if(row){const {c,path}=row;example={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:path,previous:c.previous,always:c.always,fit211:c.fit211,return73:c.return73};}
      examples[kind+outcome]=example;
    }
  }
  assert.deepEqual(stats.examples,examples);
  const all=stats.opportunities,t=all.taken,k=all.skipped;
  assert.deepEqual(stats.decisions,{reopenedWeeks:cases.filter(c=>c.fridayStatus==="reopened").length,
    offered:proposals.length,taken:t.weeks,skipped:k.weeks,creditPrecision:rate(t.wins,t.weeks),creditRecall:rate(t.wins,t.wins+k.wins),
    missedGainCredits:k.winCredits,avoidedLossCredits:Math.abs(k.lossCredits),regretCredits:k.winCredits-t.lossCredits});
  const effects=Object.fromEntries(["before","am","pm"].map(k=>[k,{saved:0,lost:0,netDeliveries:0,netCredits:0}]));
  for(const [i,c] of cases.entries()) {
    const p=paths[i],b=c.previous;
    for(let t=0;t<10;t++) {
      const g=t<8?effects.before:t===8?effects.am:effects.pm,delta=Number(signed(p.actions[t]))-Number(signed(b.actions[t]));
      g.saved+=Number(delta>0);g.lost+=Number(delta<0);g.netDeliveries+=delta;
      if(t>=8)g.netCredits+=p.fridayNet[t-8]-b.fridayNet[t-8];
    }
    effects.before.netCredits+=p.ledger.net-b.ledger.net-p.fridayNet[0]-p.fridayNet[1]+b.fridayNet[0]+b.fridayNet[1];
  }
  assert.deepEqual(effects,stats.effects);
  assert.equal(effects.am.netCredits+effects.pm.netCredits,t.netCredits);assert.equal(t.netCredits,stats.weeklyTotals.previous.netCredits);
  assert.equal(t.netDeliveries,stats.friday.comparisons.previous.net);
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
  const {cases}=await loadReopenSwitchBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);}
  }
  assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
  for(const k of ["previous","fit211","always","return73"])checkPair(cases,cases.map(c=>c[k]),cases.map(c=>c.planner),s.baselineVsPlanner[k]);
  for(const [i,f] of fits.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=s.fits[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);auditEvidence(cases,paths[i],stats);
    checkPair(cases,paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkPair(cases,priors[i],cases.map(c=>c.previous),stats.matchedPrior.priorVsPrevious);
    assert.equal(stats.matchedPrior.changedVsPrior,paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length);
    if(i===0){
      const checkSection=(group,section)=>{
        verifyScores(group,section,refs);
        checkStatistics(group,section);
      };
      checkSection(rows,s.summary.all);
      for(const family of families)checkSection(rows.filter(r=>r.family===family),s.summary.byFamily[family]);
      if(split==="test"||split==="clean"){
        const stable=new Set(["open-relay","open-pivot","open-weave","open-exchange"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited",split,cases.length,"weeks,",11*cases.length,"policy paths, paired opportunities, matched priors and all four goals.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
