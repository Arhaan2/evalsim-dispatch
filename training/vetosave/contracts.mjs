import assert from "node:assert/strict";
import {inheritedEvidence} from "../vetoguard/contracts.mjs";

const signed=id=>Number(id.split("|").includes("C"));
function alternative(c,chosen){
  return {family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
    candidate:chosen,parent211:c.parent211,keep73:c.keep73,always:c.always,guard73:c.guard73,
    previous:c.previous,reopen73:c.reopen73,fit211:c.fit211};
}
export function vetoSaveEvidence(cases,paths){
  const evidence=inheritedEvidence(cases,paths);
  const groups={eligible:[],restored:[],leftReversed:[]};
  const samples={restoredHelpful:null,restoredCatch:null,leftHelpful:null,leftCatch:null};
  for(const [i,c] of cases.entries()){
    const candidate=paths[i],keep=c.keep73,parent=c.parent211;
    if(keep.actions[8]===parent.actions[8]){
      assert.deepEqual(candidate,keep);continue;
    }
    assert.deepEqual(keep,c.always);
    const restored=candidate.actions[8]===parent.actions[8];
    assert.deepEqual(candidate,restored?parent:keep);
    groups.eligible.push(c);groups[restored?"restored":"leftReversed"].push(c);
    const service=parent.ledger.served-keep.ledger.served;
    if(service===0)continue;
    const key=(restored?"restored":"left")+(service>0?"Helpful":"Catch");
    if(!samples[key])samples[key]=alternative(c,candidate);
  }
  const restoration={};
  for(const [key,rows] of Object.entries(groups)){
    const {inherited}=inheritedEvidence(rows,rows.map(c=>c.parent211));
    const safe=rows.filter(c=>c.zeroCatch),cert=inheritedEvidence(safe,safe.map(c=>c.parent211)).inherited.all;
    assert.equal(cert.serviceLosses,0);
    restoration[key]={...inherited.all,certified:cert,identities:rows.map(c=>{
      const parent=c.parent211,prior=c.keep73;
      return {family:c.family,seed:c.seed,zeroCatch:c.zeroCatch,netCredits:parent.ledger.net-prior.ledger.net,
        am:signed(parent.actions[8])-signed(prior.actions[8]),pm:signed(parent.actions[9])-signed(prior.actions[9])};
    })};
  }
  const {eligible,restored,leftReversed}=restoration;
  for(const key of Object.keys(eligible.certified)){
    assert.equal(eligible[key],restored[key]+leftReversed[key]);
    assert.equal(eligible.certified[key],restored.certified[key]+leftReversed.certified[key]);
  }
  const restoresHelpful=restored.serviceGains>0,preservesCatches=eligible.serviceLosses>0&&restored.serviceLosses===0;
  const mechanism={helpfulAvailable:eligible.serviceGains,helpfulRestored:restored.serviceGains,catchesAvailable:eligible.serviceLosses,
    catchesLost:restored.serviceLosses,catchesPreserved:leftReversed.serviceLosses,restoresHelpful,preservesCatches,joint:restoresHelpful&&preservesCatches};
  // Make the earlier guard's action explicit for the existing aggregate-veto examples.
  for(const e of Object.values(evidence.examples))if(e)e.guard73=cases.find(c=>c.seed===e.seed).guard73;
  return {...evidence,restoration,mechanism,restorationExamples:samples};
}
