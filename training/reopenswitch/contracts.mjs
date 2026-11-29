import assert from "node:assert/strict";

const signed=id=>Number(id.split("|").includes("C"));
const effect=()=>({saved:0,lost:0,netDeliveries:0,netCredits:0});
const opportunity=()=>({weeks:0,wins:0,losses:0,ties:0,winCredits:0,lossCredits:0,jointWins:0,...effect()});
const ratio=(n,d)=>d?n/d:null;

export function switchEvidence(cases,paths) {
  const opportunities={taken:opportunity(),skipped:opportunity()};
  const effects={before:effect(),am:effect(),pm:effect()};
  const examples={takenWin:null,takenLoss:null,skippedWin:null,skippedLoss:null};
  let reopenedWeeks=0;
  for(const [i,c] of cases.entries()){
    const path=paths[i],base=c.previous,proposal=c.always,reopened=c.fridayStatus==="reopened";
    if(reopened)reopenedWeeks++;
    assert.deepEqual(proposal.actions.slice(0,8),base.actions.slice(0,8));
    const changed=path.actions[8]!==base.actions[8],offered=proposal.actions[8]!==base.actions[8];
    assert.deepEqual(path,changed?proposal:base);
    if(!offered){assert.deepEqual(proposal,base);continue;}
    assert(reopened);
    const group=changed?opportunities.taken:opportunities.skipped;
    const credits=proposal.ledger.net-base.ledger.net,service=proposal.ledger.served-base.ledger.served;
    group.weeks++;group.netCredits+=credits;group.netDeliveries+=service;
    if(credits>0){group.wins++;group.winCredits+=credits;if(service>=0)group.jointWins++;}
    else if(credits<0){group.losses++;group.lossCredits+=credits;}
    else group.ties++;
    if(credits!==0) {
      const kind=(changed?"taken":"skipped")+(credits>0?"Win":"Loss");
      if(!examples[kind])examples[kind]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:path,previous:base,always:proposal,fit211:c.fit211,return73:c.return73};
    }
    assert.equal(credits,proposal.fridayNet[0]+proposal.fridayNet[1]-base.fridayNet[0]-base.fridayNet[1]);
    for(const t of [8,9]){
      const delta=signed(proposal.actions[t])-signed(base.actions[t]);
      group.saved+=Number(delta>0);group.lost+=Number(delta<0);
      if(!changed)continue;
      const part=t===8?effects.am:effects.pm;
      part.saved+=Number(delta>0);part.lost+=Number(delta<0);part.netDeliveries+=delta;
      part.netCredits+=proposal.fridayNet[t-8]-base.fridayNet[t-8];
    }
  }
  const {taken,skipped}=opportunities;
  for(const g of [taken,skipped]){
    assert.equal(g.saved-g.lost,g.netDeliveries);assert.equal(g.winCredits+g.lossCredits,g.netCredits);
    assert.equal(g.wins+g.losses+g.ties,g.weeks);
  }
  return {opportunities,effects,examples,decisions:{reopenedWeeks,offered:taken.weeks+skipped.weeks,taken:taken.weeks,
    skipped:skipped.weeks,creditPrecision:ratio(taken.wins,taken.weeks),creditRecall:ratio(taken.wins,taken.wins+skipped.wins),
    avoidedLossCredits:Math.abs(skipped.lossCredits),missedGainCredits:skipped.winCredits,
    regretCredits:skipped.winCredits-taken.lossCredits}};
}
