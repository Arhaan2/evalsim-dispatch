import assert from "node:assert/strict";

// Independently integrate probability of each public PM board and apply the
// frozen return thresholds to each selected mixture, including the no-fit control.
export function independentChoice(p,model,diagnostic,priorOnly) {
  const rule=diagnostic?model.diagnosticSettings:model.settings;
  if(!p.eligible||rule.inherit||(rule.vetoOnly&&!p.fromVeto))return p.forecastId;
  const masses=[p.forecastPrior];
  if(!priorOnly){
    const estimate=[1/3,1/3,1/3];
    for(const [level,table] of model.world.tables.entries()){
      for(const h of [0,1,2]){
        const cell=table[p.contexts[h][level]];
        if(cell)estimate[h]=(cell[1]+64*estimate[h])/(cell[0]+64);
      }
      const total=estimate.reduce((sum,v)=>sum+v,0);
      masses.push(estimate.map(v=>v/total));
    }
  }
  const selected=rule.consensus?[model.full,...model.folds]:[model.full];
  for(const head of selected){
    const ws=priorOnly?[1]:p.fromVeto?head.fromVeto:head.fromTake;
    const expectation=k=>ws.reduce((sum,w,i)=>sum+w*masses[i].reduce((s,v,h)=>s+v*p.overrideOutcomes[h][k],0),0);
    if(!(expectation("net")>rule.creditFloor&&expectation("service")>rule.serviceFloor&&expectation("loss")<=rule.lossCap))return p.forecastId;
  }
  return p.otherId;
}

// Recover the two signed contracts from completed traces. Select the relevant
// identities by their underlying options before checking what each candidate did.
const signed=(route,i)=>Number(/^C\||\|C$/.test(route.actions[i]));
const sum=(items,fn)=>items.reduce((n,x)=>n+fn(x),0);
function totals(rows,get){
  const d=rows.map(get),svc=t=>t.am+t.pm;
  return {creditWins:d.filter(t=>t.netCredits>0).length,creditLosses:d.filter(t=>t.netCredits<0).length,
    serviceGains:d.filter(t=>svc(t)>0).length,serviceLosses:d.filter(t=>svc(t)<0).length,
    netCredits:sum(d,t=>t.netCredits),netDeliveries:sum(d,svc),
    exactSaved:sum(d,t=>Number(t.am>0)+Number(t.pm>0)),exactLost:sum(d,t=>Number(t.am<0)+Number(t.pm<0)),
    swapWeeks:d.filter(t=>svc(t)===0&&t.am!==0).length};
}
export function checkDecisions(cases,paths,stats){
  const eligible=[];
  for(const [i,c] of cases.entries()){
    const candidate=paths[i],f=c.forecast,parent=c.parent211,offer=c.always,alt=c.alwaysChallenge;
    if(parent.actions[8]===offer.actions[8]){assert.deepEqual(f,candidate);assert.deepEqual(f,alt);continue;}
    const held=parent.actions[8]===f.actions[8],changed=candidate.actions[8]!==f.actions[8];
    assert.deepEqual(f,held?parent:offer);assert.deepEqual(alt,held?offer:parent);assert.deepEqual(candidate,changed?alt:f);
    const diff=b=>({am:signed(b,8)-signed(f,8),pm:signed(b,9)-signed(f,9),netCredits:b.ledger.net-f.ledger.net});
    const actual=diff(candidate),possible=diff(alt);
    const catchWeek=!held&&offer.ledger.served>parent.ledger.served,preciousHold=held&&parent.ledger.served>offer.ledger.served;
    const restored=preciousHold&&c.keep73.actions[8]===offer.actions[8];
    const id={family:c.family,seed:c.seed,parentId:parent.actions[8],takeId:offer.actions[8],forecastId:f.actions[8],candidateId:candidate.actions[8],
      am:actual.am,pm:actual.pm,netCredits:actual.netCredits,otherAM:possible.am,otherPM:possible.pm,otherCredits:possible.netCredits};
    eligible.push({c,candidate,held,changed,catchWeek,preciousHold,restored,actual,possible,id});
  }
  const groups={eligible,changed:eligible.filter(v=>v.changed),unchanged:eligible.filter(v=>!v.changed),
    restoreParent:eligible.filter(v=>v.changed&&!v.held),takeOffer:eligible.filter(v=>v.changed&&v.held),
    defaultHeld:eligible.filter(v=>v.held),defaultTook:eligible.filter(v=>!v.held)};
  for(const [key,rows] of Object.entries(groups)){
    assert.deepEqual(stats.overrides[key],{weeks:rows.length,changed:rows.filter(r=>r.changed).length,
      ...totals(rows,r=>r.actual),potential:totals(rows,r=>r.possible),identities:rows.map(r=>r.id)});
  }
  const compareSet=key=>{const rows=eligible.filter(r=>r[key]);return [rows.length,rows.filter(r=>r.changed).length,rows.filter(r=>!r.changed).length];};
  const [catchesAvailable,catchesLost,catchesPreserved]=compareSet("catchWeek");
  const [beneficialRestoresAvailable,beneficialRestoresLost,beneficialRestoresPreserved]=compareSet("restored");
  const [beneficialHoldsAvailable,beneficialHoldsLost,beneficialHoldsPreserved]=compareSet("preciousHold");
  const g=stats.overrides.eligible,additionalCatches=groups.takeOffer.filter(r=>r.candidate.ledger.served>r.c.forecast.ledger.served).length,
    additionalRestorations=groups.restoreParent.filter(r=>r.candidate.ledger.served>r.c.forecast.ledger.served).length;
  assert.deepEqual(stats.mechanism,{catchesAvailable,catchesLost,catchesPreserved,preservesCatches:catchesAvailable>0&&catchesLost===0,
    beneficialRestoresAvailable,beneficialRestoresLost,beneficialRestoresPreserved,beneficialHoldsAvailable,beneficialHoldsLost,beneficialHoldsPreserved,
    additionalCatches,additionalRestorations,weeksLosingService:g.serviceLosses,exactSaved:g.exactSaved,exactLost:g.exactLost,swapWeeks:g.swapWeeks});
  if(!stats.examples)return;
  const service=d=>d.am+d.pm;
  const clauses={overrideWin:r=>r.changed&&r.actual.netCredits>0&&service(r.actual)>=0,
    overrideLoss:r=>r.changed&&(r.actual.netCredits<0||service(r.actual)<0),overrideTie:r=>r.changed&&r.actual.netCredits===0&&service(r.actual)===0,
    catchLost:r=>r.catchWeek&&r.changed,beneficialRestoreLost:r=>r.restored&&r.changed,swap:r=>r.actual.am!==0&&service(r.actual)===0,
    keptGoodDefault:r=>!r.changed&&r.possible.netCredits<0&&service(r.possible)<=0,missedImprovement:r=>!r.changed&&r.possible.netCredits>0&&service(r.possible)>=0};
  for(const [key,test] of Object.entries(clauses)){
    const item=eligible.find(test),c=item?.c;
    assert.deepEqual(stats.examples[key],c?{family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
      candidate:item.candidate,forecast:c.forecast,parent211:c.parent211,always:c.always,alwaysChallenge:c.alwaysChallenge,keep73:c.keep73,evidence:item.id}:null);
  }
}
