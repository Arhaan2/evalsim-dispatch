// Diagnose the previously published bank. This file is independent of the new
// fits, bank and selection code. Positive differences favor the parent veto.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {fridayServiceProposal} from "../../docs/lib/fridayservice-policy.js";
import {decideAggregateFriday} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {loadFridayServiceBank} from "../../docs/lib/fridayservice-study.js";
import {aggregateCheckpoints} from "../fridayservice/aggregate-checkpoints.mjs";
import {data as previousData} from "../fridayservice/checkpoints.mjs";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";

const mode=process.argv[2],data=new URL("../../docs/data/vetoguard/",import.meta.url);
assert(["--write","--check"].includes(mode));
const release=JSON.parse(await readFile(new URL("challengers.json",previousData)));
const {weights,fits}=await aggregateCheckpoints(),parent=fits.find(f=>f.seed===211);
assert.equal(parent.sha,"818004ead417b2ea852c8af92607a77df51df02a8d7064a3f2f59a0890237492");
const {cases}=await loadFridayServiceBank("test",async(file,digest)=>{
  const bytes=await readFile(new URL(file,previousData));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);
},release.banks.test);
const counters=()=>({weeks:0,netCredits:0,saved:0,lost:0,swaps:0,creditWins:0,creditTies:0,creditLosses:0,
  am:{saved:0,lost:0},pm:{saved:0,lost:0}});
const groups={losesService:counters(),equalService:counters(),gainsService:counters()},all=counters();
let offers=0,adverseCreditOrService=0;
function update(group,net,am,pm){
  group.weeks++;group.netCredits+=net;
  group[net>0?"creditWins":net===0?"creditTies":"creditLosses"]++;
  group.swaps+=Number(am!==0&&am===-pm);
  for(const [shift,change] of [["am",am],["pm",pm]]){
    if(!change)continue;
    const key=change>0?"saved":"lost";
    group[key]++;group[shift][key]++;
  }
}
const signed=action=>Number(action.split("|").includes("C"));
for(const c of cases){
  if(c.always.actions[8]===c.previous.actions[8])continue;
  offers++;
  const sim=createClosureWeek(c);
  for(const action of c.previous.actions.slice(0,8))sim.step(action);
  const p=fridayServiceProposal(closureFrame(sim.observe()),sim.legalActions(),weights);
  assert.equal(p.alwaysId,c.always.actions[8]);assert.equal(p.defaultId,c.previous.actions[8]);
  const choice=decideAggregateFriday(p,parent.model);
  if(choice===p.alwaysId)continue;
  assert.equal(choice,p.defaultId);
  const veto=c.previous,accept=c.always,net=veto.ledger.net-accept.ledger.net;
  const [am,pm]=[8,9].map(i=>signed(veto.actions[i])-signed(accept.actions[i]));
  const service=am+pm;
  assert.equal(veto.ledger.served-accept.ledger.served,service);
  update(all,net,am,pm);
  update(groups[service<0?"losesService":service>0?"gainsService":"equalService"],net,am,pm);
  adverseCreditOrService+=Number(net<0||service<0);
}
const prior=release.splits.test.fits.find(f=>f.seed===211);
assert.equal(offers,prior.decisions.offered);assert.equal(all.weeks,prior.decisions.vetoed);
const pub=prior.opportunities.vetoed;
for(const key of ["saved","lost","netCredits"])assert.equal(all[key],pub[key]);
assert.equal(adverseCreditOrService,pub.adverse);
for(const [key,sign] of [["losesService","loss"],["equalService","tie"],["gainsService","win"]]){
  assert.equal(groups[key].weeks,Object.values(pub.grid).reduce((n,credits)=>n+credits[sign],0));
}
const harm=groups.losesService;
const hindsightVsParent={netCredits:-harm.netCredits,fridayDeliveries:harm.lost-harm.saved};
const hindsightVsAlways={netCredits:all.netCredits+hindsightVsParent.netCredits,fridayDeliveries:all.saved-all.lost+hindsightVsParent.fridayDeliveries};
const result={edition:"fridayservice-v1.0.0",split:"test",checkpointSha256:parent.sha,bankSha256:release.banks.test,
  weeks:cases.length,offers,vetoes:all.weeks,adverseCreditOrService,groups,all,hindsightVsParent,hindsightVsAlways};
await artifact(data,mode,"parent-history.json",result);
console.log("Previous bank only",JSON.stringify(result));
