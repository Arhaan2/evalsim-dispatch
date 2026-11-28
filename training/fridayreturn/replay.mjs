import assert from "node:assert/strict";
import {FLEET_DEPOTS} from "../../docs/lib/fleetweek.js";
import {incidentText,traceClosure} from "../../docs/lib/closure-view.js";
import {dispatchText,roundName} from "../../docs/lib/overnight-view.js";
import {table} from "../fleetweek/render-decisions.mjs";

const outcomes=[
  ["saveVs211","A pickup saved against fit 211"],["lossVs211","A pickup lost against fit 211"],
  ["prevented","Recovered a fit 101 miss"],["introduced","Introduced a miss"],
  ["surrendered","Gave up a fit 101 save"],["newGain","Made a new save"],
];
const delivered=(p,t)=>p.trace[t].action.served?"Delivered":"Missed";
const trucks=frame=>frame.observation.positions.map(i=>FLEET_DEPOTS[i]).join(" / ");
function replay(fit,key,title,e) {
  assert.equal(e.actionEpoch,8);assert([8,9].includes(e.epoch));
  const vs211=key.endsWith("Vs211");
  const refs=vs211?["candidate","previous","fit211"]:["candidate","previous","frozen73"];
  const names=["Morning fit "+fit,"Frozen fit 101",vs211?"Frozen fit 211":"Original fit 73"];
  const paths=refs.map(ref=>{
    const p=traceClosure(e,e[ref].actions);
    assert.deepEqual(p.ledger,e[ref].ledger);return p;
  });
  assert.deepEqual(e.candidate.actions.slice(0,8),e.previous.actions.slice(0,8));
  const truth={saveVs211:[true,false,false],lossVs211:[false,true,true],prevented:[true,false,true],introduced:[false,true,true],surrendered:[false,true,false],newGain:[true,false,false]};
  assert.deepEqual(paths.map(p=>Boolean(p.trace[e.epoch].action.served)),truth[key]);
  const first=paths[0].trace[8],target=paths[0].trace[e.epoch].observation.orders.find(o=>o.id==="C");
  const rows=paths.map((p,i)=>[names[i],trucks(p.trace[8]),dispatchText(p.trace[8]),delivered(p,8),trucks(p.trace[9]),dispatchText(p.trace[9]),delivered(p,9),p.ledger.served+" / 10",p.ledger.net]);
  const targetRows=paths.map((p,i)=>[names[i],trucks(p.trace[e.epoch]),delivered(p,e.epoch)]);
  const journey=paths[0].trace.map((f,t)=>[roundName(t),incidentText(f.observation.incident),...paths.map(p=>{
    const frame=p.trace[t];return dispatchText(frame)+" · "+delivered(p,t)+" · "+frame.action.net+" net";
  })]);
  const referenceNote=vs211?"Fit 211 could choose a different warning move earlier in the week.":"Original fit 73 could choose a different warning move earlier in the week.";
  return '<details class="week-trace" id="replay-'+fit+'-'+key+'"><summary>'+title+' · week '+e.seed+'</summary>'+
    '<p><strong>'+roundName(e.epoch)+' · '+FLEET_DEPOTS[target.origin]+' → '+FLEET_DEPOTS[target.destination]+'</strong> · '+target.revenue+' credits. On Friday morning, the morning agent and fit 101 began with the same trucks at '+trucks(first)+'. '+incidentText(first.observation.incident)+'.</p>'+
    table("Same signed contract, different dispatches",["Dispatcher","Trucks at pickup","Contract"],targetRows,"friday-pickup")+
    table("Friday actions and full-week outcome",["Dispatcher","Friday AM trucks","AM dispatch","AM contract","Friday PM trucks","PM dispatch","PM contract","Week delivered","Week credits"],rows,"friday-routes")+
    '<p>'+referenceNote+' Truck 1 appears first in each pair.</p><details><summary>Follow all ten rounds</summary>'+
    table("Both trucks in each half-day",["Round","Public notice",...names],journey,"journey")+'</details></details>';
}
export function fitReplays(fits,primarySeed) {
  const groups=fits.map(f=>{
    const records=outcomes.flatMap(([key,title])=>f.examples[key]?[replay(f.seed,key,title,f.examples[key])]:[]);
    return '<details class="fit-replays"'+(f.seed===primarySeed?' open':'')+'><summary>Fit '+f.seed+' · '+(f.seed===primarySeed?'release':'secondary')+' · '+records.length+' replays</summary>'+
      (records.length?records.join("\n"):'<p>This fit produced no examples in the recorded categories.</p>')+'</details>';
  });
  return '<h3>Replay the trucks</h3><p>Open a fit and a pickup to compare the morning move, the afternoon load and full-week earnings. The examples are the first qualifying contracts in the benchmark’s fixed order.</p>'+groups.join("\n");
}
