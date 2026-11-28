// Recalculate each dispatch and ledger on its own positions, on independently
// reconstructed public menus. Pair whole weeks and verify the individual Friday loads.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame,chooseClosurePlanner} from "../../docs/lib/closure-planner.js";
import {makeSwitchCostPolicy} from "../../docs/lib/switchcost-policy.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {fleetWeekBoardScenarios,fleetWeekActions} from "../../docs/lib/fleetweek.js";
import {chooseFleetPlanner} from "../../docs/lib/fleetweek-planner.js";
import {fridayReturnProposal,decideFridayReturn,returnActionValues,learnedBeliefs,terminalByHub} from "../../docs/lib/fridayreturn-policy.js";
import {makeFridayGuardPolicy} from "../../docs/lib/fridayguard-policy.js";
import {loadFridayReturnBank} from "../../docs/lib/fridayreturn-study.js";
import {average,paired,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {verifyScores} from "../fleetweek/verify-split.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";

const fresh=["late-relief-relay","late-relief-ramp","late-relief-pivot","late-relief-return","late-relief-weave","late-relief-exchange","late-relief-transfer","late-relief-circuit"];
const manifests=[
  ["validation",["late-crossing","late-spur"],128,1550000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,4096,1560000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,512,1570000000,null,null],["archive",["double-return"],4096,1580000000,null,null],
];
const refs=["rl","previous","fit211","frozen73","planner","guard73"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
assert.equal(report.suite,"dispatch-fridayreturn-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const parent=makeSwitchCostPolicy(weights.parent,weights),oldGuard=makeFridayGuardPolicy(weights.guard73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

function terminalChoice(menu) {
  return [...menu].sort((a,b)=>b.net-a.net || b.served-a.served || a.emptyMiles-b.emptyMiles)[0];
}
for(const depot of [null,0,1,2]) {
  const table=terminalByHub(depot);
  for(let i=0;i<9;i++) {
    const positions=[Math.floor(i/3),i%3],sums=Array.from({length:3},()=>({net:0,service:0}));
    for(const b of fleetWeekBoardScenarios(9)) {
      const o={positions,orders:b.orders,incident:{status:depot===null?"clear":"closed",depot}};
      const move=terminalChoice(openMoves(o,fleetWeekActions(o)));
      sums[b.hub].net+=b.weight*move.net;sums[b.hub].service+=b.weight*move.served;
    }
    assert.deepEqual(table[i],sums);
  }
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
      const legal=openMoves(obs,all),p=fridayReturnProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),frozen73:parent(obs,legal),planner:chooseClosurePlanner(obs,legal),guard73:oldGuard(obs,legal)};
      assert.equal(p.defaultId,ids.previous);assert.equal(p.fit101Id,ids.previous);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.parentId,ids.frozen73);assert.equal(p.plannerId,ids.planner);
      const eligible=obs.epoch===8 && ["closed","reopened"].includes(obs.incident.status);
      assert.equal(p.eligible,eligible);
      if(obs.epoch===9)assert.equal(terminalChoice(legal).id,ids.previous);
      for(const [i,{model}] of fits.entries()) {
        let selected=ids.previous;
        if(eligible&&!model.settings.alwaysDefault) {
          const {hurdle,serviceCredit,blend}=model.settings;
          const beliefs=learnedBeliefs(p.inputs,model);
          assert(Math.abs(beliefs.hub.reduce((x,y)=>x+y,0)-1)<1e-12);
          assert(beliefs.hub.every(v=>v>=0&&v<=1));assert(beliefs.closed>=0&&beliefs.closed<=1);
          const values=returnActionValues(p,beliefs,blend),base=values.find(m=>m.id===ids.previous);
          assert.deepEqual(values.map(v=>v.id),legal.map(a=>a.id));
          const scores=values.map(v=>v.net-base.net<hurdle?-Infinity:v.net-base.net+serviceCredit*(v.service-base.service));
          const high=Math.max(...scores);
          if(high>0)selected=values[scores.indexOf(high)].id;
        }
        assert.equal(decideFridayReturn(p,model),selected);
        assert.equal(decideFridayReturn(p,model,{alwaysDefault:true}),ids.previous);
        ids["model"+i]=selected;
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
  for(const path of paths) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    if(w<0||path.actions[8]===c.previous.actions[8])assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return paths;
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
  // Enumerate all eight combinations of parent, incumbent, candidate on the exact same Friday board.
  const histogram=Array(8).fill(0),first={};
  const decisions={eligibleWeeks:0,changedFridayActions:0,closedChanges:0,reopenedChanges:0};
  const effects=Object.fromEntries(["before","am","pm"].map(k=>[k,{saved:0,lost:0,netDeliveries:0,netCredits:0}]));
  for(const [i,c] of cases.entries()) {
    const candidate=paths[i],w=c.warningEpoch;
    if(c.fridayStatus==="closed"||c.fridayStatus==="reopened")decisions.eligibleWeeks++;
    if(candidate.actions[8]!==c.previous.actions[8]) {
      decisions.changedFridayActions++;decisions[c.fridayStatus+"Changes"]++;
    }
    const row={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:w,actionEpoch:8,
      candidate,previous:c.previous,fit211:c.fit211,frozen73:c.frozen73,guard73:c.guard73};
    for(let t=0;t<10;t++) {
      const segment=t<8?effects.before:t===8?effects.am:effects.pm;
      const served=signed(candidate.actions[t]),previous=signed(c.previous.actions[t]);
      segment.saved+=Number(served&&!previous);segment.lost+=Number(!served&&previous);
      segment.netDeliveries+=Number(served)-Number(previous);
      if(t>=8)segment.netCredits+=candidate.fridayNet[t-8]-c.previous.fridayNet[t-8];
    }
    const netBefore=p=>p.ledger.net-p.fridayNet.reduce((s,n)=>s+n,0);
    effects.before.netCredits+=netBefore(candidate)-netBefore(c.previous);
    for(const epoch of [8,9]){
      const code=[c.frozen73,c.previous,candidate].reduce((value,path)=>2*value+Number(signed(path.actions[epoch])),0);
      histogram[code]++;
      if(!first[code])first[code]={...row,epoch};
      if(signed(c.fit211.actions[epoch])!==signed(candidate.actions[epoch]) && [1,2,5,6].includes(code)){
        const kind=signed(candidate.actions[epoch])?"saveVs211":"lossVs211";
        first[kind]??={...row,epoch};
      }
    }
  }
  const [,newGains,surrendered,kept,remaining,prevented,introduced]=histogram;
  assert.deepEqual(stats.lossAccounting,{losses101:remaining+prevented,prevented,remaining,introduced,
    gains101:surrendered+kept,kept,surrendered,newGains});
  assert.deepEqual(stats.decisions,decisions);assert.deepEqual(stats.effects,effects);
  assert.equal(effects.before.netCredits,0);assert.equal(effects.am.netCredits+effects.pm.netCredits,stats.weeklyTotals.previous.netCredits);
  assert.equal(effects.am.netDeliveries+effects.pm.netDeliveries,stats.weeklyTotals.previous.netDeliveries);
  assert.deepEqual(stats.examples,{prevented:first[5]??null,introduced:first[6]??null,
    surrendered:first[2]??null,newGain:first[1]??null,saveVs211:first.saveVs211??null,lossVs211:first.lossVs211??null});
}
for(const [split,families,count,first,starts,durations] of manifests) {
  const {cases}=await loadFridayReturnBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=fits.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    for(const [m,path] of auditCase(c,config).entries())paths[m].push(path);
  }
  assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
  for(const [i,f] of fits.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=s.fits[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);auditEvidence(cases,paths[i],stats);
    if(i===0){
      const checkSection=(group,section)=>{
        verifyScores(group,section,refs);
        checkStatistics(group,section);
      };
      checkSection(rows,s.summary.all);
      for(const family of families)checkSection(rows.filter(r=>r.family===family),s.summary.byFamily[family]);
    }
  }
  console.log("Audited",split,cases.length,"weeks,",8*cases.length,"policy paths, signed Friday loads, AM/PM ledgers, default routes and four goals.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
