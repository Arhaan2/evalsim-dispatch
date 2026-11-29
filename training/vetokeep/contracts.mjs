import assert from "node:assert/strict";
import {inheritedEvidence} from "../vetoguard/contracts.mjs";

// Condition on the exact inherited veto, never on every week where the two
// agents agree because no veto was available. Week identities survive publication.
export function vetoKeepEvidence(cases,paths){
  const evidence=inheritedEvidence(cases,paths);
  const cells={bothKept:[],bothReleased:[],newOnlyReleased:[],oldOnlyReleased:[]};
  const vetoes=new Map();
  for(const [i,c] of cases.entries()){
    if(c.parent211.actions[8]===c.always.actions[8])continue;
    vetoes.set(c.seed,c);
    const oldReleased=c.guard73.actions[8]===c.always.actions[8],newReleased=paths[i].actions[8]===c.always.actions[8];
    assert.equal(c.guard73.actions[8],oldReleased?c.always.actions[8]:c.parent211.actions[8]);
    const key=oldReleased?(newReleased?"bothReleased":"oldOnlyReleased"):(newReleased?"newOnlyReleased":"bothKept");
    cells[key].push(c);
  }
  const vsGuard73={};
  for(const [name,rows] of Object.entries(cells)){
    const {inherited}=inheritedEvidence(rows,rows.map(c=>c.parent211));
    vsGuard73[name]={...inherited.all,identities:rows.map(({family,seed})=>({family,seed}))};
  }
  for(const [key,value] of Object.entries(evidence.inherited.all)){
    assert.equal(Object.values(vsGuard73).reduce((n,g)=>n+g[key],0),value);
  }
  for(const e of Object.values(evidence.examples))if(e)e.guard73=vetoes.get(e.seed).guard73;
  const comparisonExamples={};
  for(const [prefix,rows] of [["new",cells.newOnlyReleased],["old",cells.oldOnlyReleased]]){
    for(const [kind,sign] of [["Caught",-1],["Sacrificed",1]]){
      const c=rows.find(c=>Math.sign(c.parent211.ledger.served-c.always.ledger.served)===sign);
      comparisonExamples[prefix+kind]=c?{family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:prefix==="new"?c.always:c.parent211,guard73:c.guard73,parent211:c.parent211,always:c.always,
        previous:c.previous,reopen73:c.reopen73,fit211:c.fit211}:null;
    }
  }
  return {...evidence,vsGuard73,comparisonExamples};
}
