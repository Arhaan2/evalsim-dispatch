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
import {fridayServiceProposal,decideFridayService,creditResidual} from "../../docs/lib/fridayservice-policy.js";
import {aggregateCorrections,priorFridayService,decideAggregateFriday} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {fleetWeekActions,fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {loadFridayServiceBank} from "../../docs/lib/fridayservice-study.js";
import {average,paired,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {verifyScores} from "../fleetweek/verify-split.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";
import {aggregateCheckpoints} from "./aggregate-checkpoints.mjs";

const fresh=["service-relay","service-ramp","service-pivot","service-return","service-weave","service-exchange","service-transfer","service-circuit"];
const manifests=[
  ["validation",["service-crossing","service-spur"],128,1850000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,4096,1860000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,512,1870000000,null,null],["archive",["double-return"],4096,1880000000,null,null],
];
const refs=["rl","always","previous","reopen73","planner","fit211"];
const aggregate=process.argv[2]==="--challengers";
assert(aggregate||process.argv.length===2,"Use --challengers for the second arm.");
const original=JSON.parse(await readFile(new URL("results.json",data)));
const report=aggregate?JSON.parse(await readFile(new URL("challengers.json",data))):original;
if(aggregate){assert.equal(report.arm,"aggregate");assert.deepEqual(report.banks,original.banks);}
const strict=await checkpoints(),{weights,hashes,fits}=aggregate?await aggregateCheckpoints():strict;
assert.equal(report.suite,"dispatch-fridayservice-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

const reopening=makeReopenSwitchPolicy(weights.reopen73,weights);
function verifyScreen(p,legal){
  const accept=legal.find(a=>a.id===p.alwaysId),veto=legal.find(a=>a.id===p.defaultId);
  const byHub=[0,0,0],outcomes=[];
  for(const b of fleetWeekBoardScenarios(9)){
    const terminal=positions=>[...fleetWeekActions({positions,orders:b.orders})]
      .sort((a,b)=>b.net-a.net||b.served-a.served||a.emptyMiles-b.emptyMiles)[0];
    const delta=veto.served+terminal(veto.positions).served-accept.served-terminal(accept.positions).served;
    outcomes.push(delta);byHub[b.hub]+=Math.round(400*b.weight)*delta;
  }
  const eachHub=byHub.every(v=>v>=0);
  assert.deepEqual(p.screens,{equal:outcomes.every(d=>d===0),pointwise:outcomes.every(d=>d>=0),
    eachHub,eachHubProtectAM:eachHub&&veto.served>=accept.served});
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
      const legal=openMoves(obs,all),p=fridayServiceProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),reopen73:reopening(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?unrestricted(obs,legal):ids.previous;
      assert.equal(p.defaultId,ids.previous);assert.equal(p.alwaysId,ids.always);assert.equal(p.reopen73Id,ids.reopen73);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.disagreement,ids.always!==ids.previous);assert.equal(p.eligible,eligible);
      if(p.disagreement)verifyScreen(p,legal);
      if(aggregate)ids.rl=decideFridayService(p,strict.fits[0].model);
      for(const [i,{model}] of fits.entries()) {
        if(aggregate) {
          function action(noLearning){
            if(!p.disagreement)return ids.always;
            const {alwaysVeto,minService,deliveryCredit,hurdle,share}=model.settings;
            if(alwaysVeto)return ids.previous;
            const delta=noLearning?{credit:0,service:0}:aggregateCorrections(p,model);
            const net=p.priorCredit+share*delta.credit,served=priorFridayService(p)+share*delta.service;
            return (minService===null||served>=minService)&&net+deliveryCredit*served>hurdle?ids.previous:ids.always;
          }
          const selected=action(false),prior=action(true);
          assert.equal(decideAggregateFriday(p,model),selected);
          assert.equal(decideAggregateFriday(p,model,{priorOnly:true}),prior);
          ids["model"+i]=selected;ids["prior"+i]=prior;
          continue;
        }
        const {screen,hurdle,share,alwaysAccept}=model.settings;
        const pass=p.disagreement&&!alwaysAccept&&p.screens[screen];
        const selected=pass&&p.priorCredit+share*creditResidual(p.x,model)>hurdle?ids.previous:ids.always;
        const prior=pass&&p.priorCredit>hurdle?ids.previous:ids.always,structural=pass?ids.previous:ids.always;
        assert.equal(decideFridayService(p,model),selected);
        assert.equal(decideFridayService(p,model,{priorOnly:true}),prior);
        assert.equal(decideFridayService(p,model,{structureOnly:true}),structural);
        assert.equal(decideFridayService(p,model,{alwaysAccept:true}),ids.always);
        ids["model"+i]=selected;ids["prior"+i]=prior;ids["screen"+i]=structural;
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
  for(const k of aggregate?refs:refs.slice(1))run(k,c[k]);
  const paths=fits.map((_,i)=>run("model"+i,i===0&&!aggregate?c.rl:undefined));
  const priors=fits.map((_,i)=>run("prior"+i));
  const screens=aggregate?[]:fits.map((_,i)=>run("screen"+i));
  for(const path of [...paths,...priors,...screens]) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    assert.deepEqual(path,path.actions[8]===c.previous.actions[8]?c.previous:c.always);
    if(frames[8].incident.status!=="reopened")assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return {paths,priors,screens};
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
function auditEvidence(cases,paths,stats) {
  const proposals=cases.flatMap((c,i)=>c.always.actions[8]===c.previous.actions[8]?[]:[{c,path:paths[i],
    vetoed:paths[i].actions[8]!==c.always.actions[8],net:c.previous.ledger.net-c.always.ledger.net,
    service:c.previous.ledger.served-c.always.ledger.served}]);
  const sum=(items,select)=>items.reduce((total,item)=>total+select(item),0),rate=(n,d)=>d?n/d:null;
  const groups={vetoed:proposals.filter(v=>v.vetoed),accepted:proposals.filter(v=>!v.vetoed)},examples={};
  for(const [kind,items] of Object.entries(groups)){
    const won=items.filter(r=>r.net>0),lostItems=items.filter(r=>r.net<0),benefit=won.filter(r=>r.service>=0),
      adverse=items.filter(r=>r.net<0||r.service<0);
    const delta=(r,t)=>Number(signed(r.c.previous.actions[t]))-Number(signed(r.c.always.actions[t]));
    const count=direction=>sum(items,r=>[8,9].filter(t=>delta(r,t)===direction).length);
    const bands={win:n=>n>0,tie:n=>n===0,loss:n=>n<0};
    const grid=Object.fromEntries(Object.entries(bands).map(([key,credit])=>[key,Object.fromEntries(Object.entries(bands)
      .map(([name,service])=>[name,items.filter(r=>credit(r.net)&&service(r.service)).length]))]));
    assert.deepEqual(stats.opportunities[kind],{weeks:items.length,wins:won.length,losses:lostItems.length,ties:items.length-won.length-lostItems.length,
      winCredits:sum(won,r=>r.net),lossCredits:sum(lostItems,r=>r.net),jointWins:benefit.length,adverse:adverse.length,
      saved:count(1),lost:count(-1),netDeliveries:sum(items,r=>r.service),netCredits:sum(items,r=>r.net),grid});
    for(const [outcome,subset] of [["Win",benefit],["Adverse",adverse]]){
      const row=subset[0];let example=null;
      if(row){const {c,path}=row;example={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:path,previous:c.previous,always:c.always,fit211:c.fit211,reopen73:c.reopen73};}
      examples[kind+outcome]=example;
    }
  }
  assert.deepEqual(stats.examples,examples);
  const all=stats.opportunities,t=all.vetoed,k=all.accepted;
  assert.deepEqual(stats.decisions,{reopenedWeeks:cases.filter(c=>c.fridayStatus==="reopened").length,
    offered:proposals.length,vetoed:t.weeks,accepted:k.weeks,creditPrecision:rate(t.wins,t.weeks),creditRecall:rate(t.wins,t.wins+k.wins),
    falseVetoes:t.adverse,missedUsefulVetoes:k.jointWins});
  const effects=Object.fromEntries(["before","am","pm"].map(k=>[k,{saved:0,lost:0,netDeliveries:0,netCredits:0}]));
  for(const [i,c] of cases.entries()) {
    const p=paths[i],b=c.always;
    for(let t=0;t<10;t++) {
      const g=t<8?effects.before:t===8?effects.am:effects.pm,delta=Number(signed(p.actions[t]))-Number(signed(b.actions[t]));
      g.saved+=Number(delta>0);g.lost+=Number(delta<0);g.netDeliveries+=delta;
      if(t>=8)g.netCredits+=p.fridayNet[t-8]-b.fridayNet[t-8];
    }
    effects.before.netCredits+=p.ledger.net-b.ledger.net-p.fridayNet[0]-p.fridayNet[1]+b.fridayNet[0]+b.fridayNet[1];
  }
  assert.deepEqual(effects,stats.effects);
  assert.equal(effects.am.netCredits+effects.pm.netCredits,t.netCredits);assert.equal(t.netCredits,stats.weeklyTotals.always.netCredits);
  assert.equal(t.netDeliveries,stats.friday.comparisons.always.net);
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
  const {cases}=await loadFridayServiceBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=fits.map(()=>[]),priors=fits.map(()=>[]),screens=fits.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);if(!aggregate)screens[m].push(result.screens[m]);}
  }
  if(!aggregate){
    assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
    for(const k of ["previous","fit211","always","reopen73"])checkPair(cases,cases.map(c=>c[k]),cases.map(c=>c.planner),s.baselineVsPlanner[k]);
  }
  for(const [i,f] of fits.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=s.fits[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);checkAbsolute(rows,"agent",stats.absolute);auditEvidence(cases,paths[i],stats);
    checkPair(cases,paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkPair(cases,priors[i],cases.map(c=>c.always),stats.matchedPrior.priorVsAlways);
    if(!aggregate){
      checkPair(cases,paths[i],screens[i],stats.matchedScreen.trainedVsScreen);
      checkPair(cases,screens[i],cases.map(c=>c.always),stats.matchedScreen.screenVsAlways);
      assert.equal(stats.matchedScreen.changedVsScreen,paths[i].filter((p,j)=>p.actions[8]!==screens[i][j].actions[8]).length);
    }
    assert.equal(stats.matchedPrior.changedVsPrior,paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length);
    if(i===0){
      const checkSection=(group,section)=>{
        verifyScores(group,section,refs);
        checkStatistics(group,section);
        for(const k of ["agent",...refs])checkAbsolute(group,k,section.scoreboard[k]);
      };
      checkSection(rows,s.summary.all);
      for(const family of families)checkSection(rows.filter(r=>r.family===family),s.summary.byFamily[family]);
      if(split==="test"||split==="clean"){
        const stable=new Set(["service-relay","service-pivot","service-weave","service-transfer"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited",aggregate?"aggregate":"strict",split,cases.length,"weeks,",(aggregate?12:14)*cases.length,"policy paths, exact Friday scoreboards, matched controls and the two whole-bank tests.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
