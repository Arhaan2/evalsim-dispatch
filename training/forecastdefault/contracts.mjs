import assert from "node:assert/strict";

const signed=id=>Number(id.split("|").includes("C"));
const metric=()=>({creditWins:0,creditLosses:0,serviceGains:0,serviceLosses:0,netCredits:0,netDeliveries:0,exactSaved:0,exactLost:0,swapWeeks:0});
function difference(a,b){
  return {netCredits:a.ledger.net-b.ledger.net,am:signed(a.actions[8])-signed(b.actions[8]),pm:signed(a.actions[9])-signed(b.actions[9])};
}
function add(target,{netCredits:n,am,pm}){
  const service=am+pm;
  target.creditWins+=Number(n>0);target.creditLosses+=Number(n<0);target.serviceGains+=Number(service>0);target.serviceLosses+=Number(service<0);
  target.netCredits+=n;target.netDeliveries+=service;target.exactSaved+=Number(am>0)+Number(pm>0);target.exactLost+=Number(am<0)+Number(pm<0);
  target.swapWeeks+=Number(am!==0&&am===-pm);
}
const group=()=>({weeks:0,changed:0,...metric(),potential:metric(),identities:[]});
export function forecastEvidence(cases,paths){
  const overrides=Object.fromEntries(["eligible","changed","unchanged","restoreParent","takeOffer","defaultHeld","defaultTook"].map(k=>[k,group()]));
  const examples=Object.fromEntries(["overrideWin","overrideLoss","overrideTie","catchLost","beneficialRestoreLost","swap","keptGoodDefault","missedImprovement"].map(k=>[k,null]));
  let catchesAvailable=0,catchesLost=0,beneficialRestoresAvailable=0,beneficialRestoresLost=0,beneficialHoldsAvailable=0,beneficialHoldsLost=0;
  for(const [i,c] of cases.entries()){
    const f=c.forecast,p=paths[i],v=c.parent211,t=c.always,alt=c.alwaysChallenge;
    if(v.actions[8]===t.actions[8]){
      assert.deepEqual(p,f);assert.deepEqual(f,alt);continue;
    }
    assert.equal(c.fridayStatus,"reopened");assert.deepEqual(v.actions.slice(0,8),t.actions.slice(0,8));
    const held=f.actions[8]===v.actions[8],changed=p.actions[8]!==f.actions[8];
    assert.deepEqual(f,held?v:t);assert.deepEqual(alt,held?t:v);assert.deepEqual(p,changed?alt:f);
    const d=difference(p,f),other=difference(alt,f),oppService=other.am+other.pm;
    const earned=d.netCredits,service=d.am+d.pm,betterDefault=oppService<0;
    const caught=!held&&betterDefault,helpfulHold=held&&betterDefault,helpfulRestore=helpfulHold&&c.keep73.actions[8]===t.actions[8];
    catchesAvailable+=Number(caught);catchesLost+=Number(caught&&changed);
    beneficialHoldsAvailable+=Number(helpfulHold);beneficialHoldsLost+=Number(helpfulHold&&changed);
    beneficialRestoresAvailable+=Number(helpfulRestore);beneficialRestoresLost+=Number(helpfulRestore&&changed);
    const evidence={family:c.family,seed:c.seed,parentId:v.actions[8],takeId:t.actions[8],forecastId:f.actions[8],candidateId:p.actions[8],
      am:d.am,pm:d.pm,netCredits:earned,otherAM:other.am,otherPM:other.pm,otherCredits:other.netCredits};
    const keys=["eligible",changed?"changed":"unchanged",held?"defaultHeld":"defaultTook"];
    if(changed)keys.push(held?"takeOffer":"restoreParent");
    for(const key of keys){const g=overrides[key];g.weeks++;g.changed+=Number(changed);add(g,d);add(g.potential,other);g.identities.push(evidence);}
    function keep(key,eligible){
      if(eligible&&!examples[key])examples[key]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:p,forecast:f,parent211:v,always:t,alwaysChallenge:alt,keep73:c.keep73,evidence};
    }
    keep("overrideWin",changed&&earned>0&&service>=0);
    keep("overrideLoss",changed&&(earned<0||service<0));
    keep("overrideTie",changed&&earned===0&&service===0);
    keep("catchLost",caught&&changed);keep("beneficialRestoreLost",helpfulRestore&&changed);
    keep("swap",d.am!==0&&d.am===-d.pm);
    keep("keptGoodDefault",!changed&&other.netCredits<0&&oppService<=0);
    keep("missedImprovement",!changed&&other.netCredits>0&&oppService>=0);
  }
  const g=overrides.eligible;
  assert.equal(g.exactSaved-g.exactLost,g.netDeliveries);
  assert.equal(g.weeks,overrides.changed.weeks+overrides.unchanged.weeks);
  assert.equal(g.weeks,overrides.defaultHeld.weeks+overrides.defaultTook.weeks);
  assert.equal(g.changed,overrides.restoreParent.weeks+overrides.takeOffer.weeks);
  assert.equal(catchesLost+beneficialHoldsLost,g.serviceLosses);
  const mechanism={catchesAvailable,catchesLost,catchesPreserved:catchesAvailable-catchesLost,preservesCatches:catchesAvailable>0&&catchesLost===0,
    beneficialRestoresAvailable,beneficialRestoresLost,beneficialRestoresPreserved:beneficialRestoresAvailable-beneficialRestoresLost,
    beneficialHoldsAvailable,beneficialHoldsLost,beneficialHoldsPreserved:beneficialHoldsAvailable-beneficialHoldsLost,
    additionalCatches:overrides.takeOffer.serviceGains,additionalRestorations:overrides.restoreParent.serviceGains,
    weeksLosingService:g.serviceLosses,exactSaved:g.exactSaved,exactLost:g.exactLost,swapWeeks:g.swapWeeks};
  return {mechanism,overrides,examples};
}
