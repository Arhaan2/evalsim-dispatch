import assert from "node:assert/strict";
import {FLEET_DEPOTS} from "../../docs/lib/fleetweek.js";
import {incidentText,traceClosure} from "../../docs/lib/closure-view.js";
import {dispatchText,moveName,roundName} from "../../docs/lib/overnight-view.js";
import {count,signed,table} from "../fleetweek/render-decisions.mjs";

const kinds=["takenWin","skippedLoss","takenLoss","skippedWin"];
const stamp=({fit,e})=>fit+"-"+e.seed;
const delivered=(path,t)=>path.trace[t].action.served?"Delivered":"Missed";
const freight=o=>FLEET_DEPOTS[o.origin]+" → "+FLEET_DEPOTS[o.destination];
function renderCase(record) {
  const {fit,kind,e}=record, taken=kind.startsWith("taken");
  const refs=["previous","always"],labels=["Keep fit 101’s route","Take the switch"];
  const paths=refs.map(k=>{const p=traceClosure(e,e[k].actions);assert.deepEqual(p.ledger,e[k].ledger);return p;});
  const [keep,alternative]=paths, net=alternative.ledger.net-keep.ledger.net, service=alternative.ledger.served-keep.ledger.served;
  assert.equal(e.actionEpoch,8);assert.equal(keep.trace[8].observation.incident.status,"reopened");
  assert.deepEqual(e.candidate.actions,e[refs[Number(taken)]].actions);
  assert.deepEqual(e.previous.actions.slice(0,8),e.always.actions.slice(0,8));
  assert.notEqual(e.previous.actions[8],e.always.actions[8]);
  assert.equal(Math.sign(net),kind.endsWith("Win")?1:-1);
  const o=keep.trace[8].observation, depot=FLEET_DEPOTS[o.incident.depot];
  const loads=o.orders.map(order=>[(order.id==="C"?"Signed contract":order.id==="S0"?"Spot load A":"Spot load B"),freight(order),count(order.revenue)]);
  const buttons=paths.map((p,i)=>{
    const f=p.trace[8],feedback='Your route earned '+p.ledger.net+' credits by Friday close and delivered '+p.ledger.served+' of 10 signed loads. Fit '+fit+(i===Number(taken)?' chose this route.':' chose the other route.');
    return '<div class="shift-choice"><button type="button" data-pick="'+i+'" data-feedback="'+feedback+'" data-net="'+p.ledger.net+'" aria-pressed="false"><strong>'+labels[i]+'</strong>'+
      f.action.moves.map((m,t)=>'<span>Truck '+(t+1)+' · '+moveName(m,o,t)+'</span>').join('')+'<span>'+f.action.net+' net credits this morning</span></button></div>';
  });
  const ledger=paths.map((p,i)=>[labels[i],delivered(p,8),delivered(p,9),p.ledger.served+" / 10",p.ledger.net,p.ledger.emptyMiles]);
  const journey=keep.trace.map((frame,t)=>[roundName(t),incidentText(frame.observation.incident),...paths.map(p=>dispatchText(p.trace[t])+" · "+delivered(p,t)+" · "+p.trace[t].action.net+" net")]);
  const staticChoices=paths.map((p,i)=>'<p><strong>'+labels[i]+'</strong> · '+dispatchText(p.trace[8])+'</p>').join('');
  const positions=o.positions.map((depot,i)=>'Truck '+(i+1)+' at '+FLEET_DEPOTS[depot]).join(' · ');
  return '<article class="night-case" data-case="'+stamp(record)+'"><h3>Fit '+fit+' · week '+e.seed+'</h3>'+
    '<div class="notice-board"><div><h4>'+depot+' has reopened</h4><p>Friday morning · '+positions+'</p><p>Signed pickup · '+freight(o.orders.find(order=>order.id==="C"))+'</p></div>'+
    '<div><h4>Afternoon hub forecast</h4><p>'+o.forecast[9].map((v,i)=>FLEET_DEPOTS[i]+' '+Math.round(100*v)+'%').join(' · ')+'</p></div></div>'+
    '<details><summary>Inspect the morning freight</summary>'+table("Available Friday morning loads",["Freight","Route","Fare in credits"],loads)+'</details>'+
    '<div class="call-row shift-choices" hidden>'+buttons.join('')+'</div><noscript>'+staticChoices+'</noscript><p class="call-status" role="status"></p>'+
    '<details class="outcome"><summary>Reveal Friday’s outcome</summary><p><strong>Fit '+fit+(taken?' took the switch.':' kept fit 101’s route.')+'</strong> Taking the offer would change weekly earnings by '+signed(net,0)+' credits and signed deliveries by '+signed(service,0)+' on this week.</p>'+
    table("Friday contracts and full-week ledgers",["Dispatch","Friday AM","Friday PM","Full week delivered","Full week net credits","Empty miles"],ledger,"switch-ledgers")+
    '<details><summary>Follow both routes for ten rounds</summary>'+table("Actions on the same freight and repairs",["Board","Public notice","Keep fit 101’s route","Take the switch"],journey,"journey")+'</details></details>'+
    '<a class="case-link" href="./reopenswitch.html?case='+stamp(record)+'#replays">Link to this decision</a></article>';
}
export function renderSwitchDesk(fits) {
  const examples=fits.flatMap(f=>kinds.flatMap(kind=>f.examples[kind]?[{fit:f.seed,kind,e:f.examples[kind]}]:[]));
  if(!examples.length)return '<p id="replays">The recorded fresh offers produced no positive- or negative-credit examples.</p>';
  assert.equal(new Set(examples.map(stamp)).size,examples.length);
  const options=examples.map(r=>'<option value="'+stamp(r)+'">Fit '+r.fit+' · week '+r.e.seed+'</option>').join('');
  return '<div class="shift-sheet" id="replays"><h3>Would you take the switch?</h3><p>Dispatch the two trucks before seeing the afternoon loads. Each case is the first fresh week of its outcome type for that fit.</p>'+
    '<div class="case-list" hidden><label for="case-select">Choose a Friday dispatch</label><select id="case-select">'+options+'</select></div>'+
    examples.map(renderCase).join('\n')+'</div>';
}
