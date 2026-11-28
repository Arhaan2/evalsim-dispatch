import assert from "node:assert/strict";

const serves=id=>id.split("|").includes("C");
export function returnEvidence(cases,paths) {
  const lossAccounting={losses101:0,prevented:0,remaining:0,introduced:0,gains101:0,kept:0,surrendered:0,newGains:0};
  const decisions={eligibleWeeks:0,changedFridayActions:0,closedChanges:0,reopenedChanges:0};
  const block=()=>({saved:0,lost:0,netDeliveries:0,netCredits:0});
  const effects={before:block(),am:block(),pm:block()};
  const examples={prevented:null,introduced:null,surrendered:null,newGain:null,saveVs211:null,lossVs211:null};
  for(const [j,c] of cases.entries()) {
    const path=paths[j],inc=c.previous;
    assert.deepEqual(path.actions.slice(0,8),inc.actions.slice(0,8));
    const eligible=["closed","reopened"].includes(c.fridayStatus);
    if(eligible)decisions.eligibleWeeks++;
    if(path.actions[8]!==inc.actions[8]){
      assert(eligible);decisions.changedFridayActions++;
      decisions[c.fridayStatus+"Changes"]++;
    }else assert.deepEqual(path,inc);
    const netBefore=p=>p.ledger.net-p.fridayNet[0]-p.fridayNet[1];
    effects.before.netCredits+=netBefore(path)-netBefore(inc);
    for(const t of [8,9]) {
      const a=serves(path.actions[t]),i=serves(inc.actions[t]),b=serves(c.frozen73.actions[t]),s=serves(c.fit211.actions[t]);
      const segment=t===8?effects.am:effects.pm;
      segment.saved+=Number(a&&!i);segment.lost+=Number(!a&&i);
      segment.netDeliveries+=Number(a)-Number(i);
      segment.netCredits+=path.fridayNet[t-8]-inc.fridayNet[t-8];
      function first(key) {
        if(!examples[key])examples[key]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,
          actionEpoch:8,epoch:t,candidate:path,previous:inc,fit211:c.fit211,frozen73:c.frozen73,guard73:c.guard73};
      }
      if(!i&&b) {
        lossAccounting.losses101++;
        if(a){first("prevented");lossAccounting.prevented++;}else lossAccounting.remaining++;
      }else if(i&&!b) {
        lossAccounting.gains101++;
        if(a)lossAccounting.kept++;else{first("surrendered");lossAccounting.surrendered++;}
      }else if(!a&&i){first("introduced");lossAccounting.introduced++;}
      else if(a&&!i){first("newGain");lossAccounting.newGains++;}
      if(a!==i && a!==s)first(a?"saveVs211":"lossVs211");
    }
  }
  assert.deepEqual(effects.before,block());
  return {lossAccounting,decisions,effects,examples};
}
