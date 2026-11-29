import assert from "node:assert/strict";

const effect=()=>({saved:0,lost:0,netDeliveries:0,netCredits:0});
const population=()=>({weeks:0,adverse:0,jointWins:0,neutral:0,creditLosses:0,serviceLosses:0,serviceGains:0,swaps:0,specificMisses:0,...effect()});
const effects=()=>({before:effect(),am:effect(),pm:effect()});
const signed=id=>Number(id.split("|").includes("C"));

function addEffect(total,net,service){
  total.netCredits+=net;total.netDeliveries+=service;
  total.saved+=Number(service>0);total.lost+=Number(service<0);
}
function compareFriday(a,b,target){
  for(const [i,key] of ["am","pm"].entries())
    addEffect(target[key],a.fridayNet[i]-b.fridayNet[i],signed(a.actions[8+i])-signed(b.actions[8+i]));
}
export function inheritedEvidence(cases,paths){
  const inherited={all:population(),kept:population(),released:population()},realized=effects(),parentEffects=effects();
  const examples={releasedAdverse:null,releasedWin:null,keptAdverse:null,keptWin:null};
  let reopenedWeeks=0,offered=0;
  for(const [i,c] of cases.entries()){
    const candidate=paths[i],parent=c.parent211,always=c.always;
    reopenedWeeks+=Number(c.fridayStatus==="reopened");
    offered+=Number(always.actions[8]!==c.previous.actions[8]);
    if(parent.actions[8]===always.actions[8]){
      assert.deepEqual(parent,always);assert.deepEqual(candidate,parent);continue;
    }
    assert.equal(c.fridayStatus,"reopened");
    assert.deepEqual(parent.actions.slice(0,8),always.actions.slice(0,8));
    assert.equal(parent.actions[8],c.previous.actions[8]);
    const released=candidate.actions[8]===always.actions[8];
    assert.deepEqual(candidate,released?always:parent);
    const net=parent.ledger.net-always.ledger.net,service=parent.ledger.served-always.ledger.served;
    const delta=[8,9].map(t=>signed(parent.actions[t])-signed(always.actions[t]));
    assert.equal(delta[0]+delta[1],service);
    assert.equal(parent.fridayNet[0]+parent.fridayNet[1]-always.fridayNet[0]-always.fridayNet[1],net);
    const adverse=net<0||service<0,win=net>0&&service>=0,key=released?"released":"kept";
    for(const group of [inherited.all,inherited[key]]){
      group.weeks++;group.adverse+=Number(adverse);group.jointWins+=Number(win);group.neutral+=Number(!adverse&&!win);
      group.creditLosses+=Number(net<0);group.serviceLosses+=Number(service<0);group.serviceGains+=Number(service>0);
      group.swaps+=Number(delta[0]!==0&&delta[0]===-delta[1]);group.specificMisses+=Number(delta.includes(-1));
      group.saved+=delta.filter(d=>d>0).length;group.lost+=delta.filter(d=>d<0).length;group.netCredits+=net;group.netDeliveries+=service;
    }
    compareFriday(candidate,always,realized);compareFriday(candidate,parent,parentEffects);
    if(adverse||win){
      const kind=key+(win?"Win":"Adverse");
      if(!examples[kind])examples[kind]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate,parent211:parent,always,previous:c.previous,reopen73:c.reopen73,fit211:c.fit211};
    }
  }
  const {kept,released,all}=inherited;
  for(const field of Object.keys(all))assert.equal(kept[field]+released[field],all[field]);
  return {inherited,effects:realized,parentEffects,examples,decisions:{reopenedWeeks,offered,parentVetoes:all.weeks,kept:kept.weeks,
    released:released.weeks,prevented:released.adverse,remaining:kept.adverse,forgone:released.jointWins,
    missedContractsRecovered:released.lost,servedContractsSurrendered:released.saved}};
}
