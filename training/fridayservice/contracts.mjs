import assert from "node:assert/strict";
const signed=id=>Number(id.split("|").includes("C"));
const sign=n=>n>0?"win":n<0?"loss":"tie";
const effect=()=>({saved:0,lost:0,netDeliveries:0,netCredits:0});
const opportunity=()=>({weeks:0,wins:0,losses:0,ties:0,winCredits:0,lossCredits:0,jointWins:0,adverse:0,
  ...effect(),grid:Object.fromEntries(["win","tie","loss"].map(k=>[k,{win:0,tie:0,loss:0}]))});
const ratio=(n,d)=>d?n/d:null;

// Both groups use the same sign convention: what vetoing the offered change
// would earn and deliver, relative to accepting it on this exact freight tape.
export function vetoEvidence(cases,paths){
  const opportunities={vetoed:opportunity(),accepted:opportunity()},effects={before:effect(),am:effect(),pm:effect()};
  const examples={vetoedWin:null,vetoedAdverse:null,acceptedWin:null,acceptedAdverse:null};
  let reopenedWeeks=0;
  for(const [i,c] of cases.entries()){
    const candidate=paths[i],veto=c.previous,accept=c.always;
    if(c.fridayStatus==="reopened")reopenedWeeks++;
    assert.deepEqual(veto.actions.slice(0,8),accept.actions.slice(0,8));
    const offered=accept.actions[8]!==veto.actions[8],vetoed=candidate.actions[8]!==accept.actions[8];
    assert.deepEqual(candidate,vetoed?veto:accept);
    if(!offered){assert.deepEqual(veto,accept);continue;}
    assert.equal(c.fridayStatus,"reopened");
    const key=vetoed?"vetoed":"accepted",g=opportunities[key],net=veto.ledger.net-accept.ledger.net,
      service=veto.ledger.served-accept.ledger.served;
    const credit=sign(net),del=sign(service),beneficial=net>0&&service>=0,adverse=net<0||service<0;
    g.weeks++;g.netCredits+=net;g.netDeliveries+=service;g.grid[credit][del]++;
    if(net>0){g.wins++;g.winCredits+=net;}else if(net<0){g.losses++;g.lossCredits+=net;}else g.ties++;
    if(beneficial)g.jointWins++;
    if(adverse)g.adverse++;
    if(beneficial||adverse){
      const kind=key+(beneficial?"Win":"Adverse");
      if(!examples[kind])examples[kind]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,
        actionEpoch:8,candidate,always:accept,previous:veto,reopen73:c.reopen73,fit211:c.fit211};
    }
    assert.equal(net,veto.fridayNet[0]+veto.fridayNet[1]-accept.fridayNet[0]-accept.fridayNet[1]);
    for(const t of [8,9]){
      const diff=signed(veto.actions[t])-signed(accept.actions[t]);
      g.saved+=Number(diff>0);g.lost+=Number(diff<0);
      if(!vetoed)continue;
      const part=t===8?effects.am:effects.pm;
      part.netCredits+=veto.fridayNet[t-8]-accept.fridayNet[t-8];part.netDeliveries+=diff;
      part.saved+=Number(diff>0);part.lost+=Number(diff<0);
    }
  }
  const {vetoed:v,accepted:a}=opportunities;
  for(const g of [v,a]){
    assert.equal(g.saved-g.lost,g.netDeliveries);assert.equal(g.winCredits+g.lossCredits,g.netCredits);
    assert.equal(g.wins+g.ties+g.losses,g.weeks);
  }
  return {opportunities,effects,examples,decisions:{reopenedWeeks,offered:v.weeks+a.weeks,vetoed:v.weeks,accepted:a.weeks,
    creditPrecision:ratio(v.wins,v.weeks),creditRecall:ratio(v.wins,v.wins+a.wins),falseVetoes:v.adverse,missedUsefulVetoes:a.jointWins}};
}
