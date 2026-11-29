import assert from "node:assert/strict";
import {paired} from "./audit-helpers.mjs";

const signed=id=>/^C\||\|C$/.test(id);
function fridayFlags(actions){return actions.slice(8).map(signed);}
export function scoringRows(cases,paths,refs) {
  return cases.map((c,i)=>{
    const policies={agent:paths[i],...Object.fromEntries(refs.map(k=>[k,c[k]]))};
    return {family:c.family,fridays:Object.fromEntries(Object.entries(policies).map(([k,p])=>[k,fridayFlags(p.actions)])),
      ...Object.fromEntries(Object.entries(policies).map(([k,p])=>[k,p.ledger]))};
  });
}
export function checkStatistics(rows,stats,refs) {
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

}
export function checkAbsolute(rows,k,point) {
  const byRound=[0,1].map(i=>rows.reduce((n,r)=>n+Number(r.fridays[k][i]),0));
  const [fridayAM,fridayPM]=byRound,weeks=rows.length,fridayTotal=fridayAM+fridayPM;
  const netCredits=rows.reduce((n,r)=>n+r[k].net,0);
  assert.deepEqual(point,{weeks,netCredits,meanNet:netCredits/weeks,fridayAM,fridayPM,fridayTotal,fridayPerWeek:fridayTotal/weeks});
}
export function auditEvidence(cases,paths,stats){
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
        candidate:take.path,...(c.guard73?{guard73:c.guard73}:{}),parent211:c.parent211,always:c.always,previous:c.previous,reopen73:c.reopen73,fit211:c.fit211}:null;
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
export function checkPair(cases,paths,otherPaths,reported) {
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
