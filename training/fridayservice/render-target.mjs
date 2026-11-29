import assert from "node:assert/strict";
import {rankPolicies} from "../../docs/lib/fridayservice-target.js";
import {count,digits} from "../fleetweek/render-decisions.mjs";

export function renderServiceTarget({page,bankHash,weeks,initial,entrants,presets=[],rateDigits=3}) {
  const total=2*weeks;
  const percent=n=>digits(100*n/total,rateDigits)+"%";
  const extra=presets.map(({label,minimum})=>'<button type="button" data-minimum="'+minimum+'">'+label+'</button>').join("");
  const {leaders,qualifying,rows}=rankPolicies(entrants,initial);
  assert(leaders.length>0);
  for(const p of entrants)assert(p.weeks===weeks&&p.fridayTotal===p.fridayAM+p.fridayPM&&Number.isSafeInteger(p.netCredits));
  const winner=leaders.map(p=>p.name).join(" and ");
  const initialTable='<div class="table-frame" role="region" aria-label="Service and earnings by dispatcher" tabindex="0"><table id="service-ranks"><caption>Service and earnings on the same '+count(weeks)+' weeks</caption><thead><tr><th scope="col">Dispatcher</th><th scope="col">Friday contracts delivered</th><th scope="col">Total net credits</th><th scope="col">Target result</th></tr></thead><tbody>'+
    rows.map(p=>'<tr data-policy="'+p.id+'" data-friday="'+p.fridayTotal+'" data-credits="'+p.netCredits+'"'+(leaders.includes(p)?' class="service-leader"':'')+'><th scope="row">'+p.name+'</th><td>'+count(p.fridayTotal)+' · '+percent(p.fridayTotal)+'</td><td>'+count(p.netCredits)+'</td><td>'+(leaders.includes(p)?(leaders.length===1?"Highest net":"Tied highest net"):p.fridayTotal>=initial?"Meets target":"Below target")+'</td></tr>').join('')+'</tbody></table></div>';
  return '<div id="service-board"'+(rateDigits===3?'':' data-rate-digits="'+rateDigits+'"')+' data-bank="'+bankHash+'" data-total="'+total+'" data-default="'+initial+'"><p>Every dispatcher faces '+count(total)+' signed Friday contracts, two per simulated week. The starting target matches the service of taking every reopened-depot switch.</p>'+
    '<div class="service-panel"><div class="service-controls" id="target-controls" hidden><div class="field-pair"><div><label id="service-input-label" for="service-min">Minimum signed contracts</label><input id="service-min" type="number" min="0" max="'+total+'" step="1" value="'+initial+'" aria-describedby="service-feedback"></div><div><label for="service-unit">Target units</label><select id="service-unit"><option value="count">Contracts</option><option value="percent">Percent</option></select></div></div>'+
    '<div id="target-presets" aria-label="Target presets"><button type="button" value="always">Match always switching</button>'+extra+'<button type="button" value="highest">Highest service</button><button type="button" value="zero">Any service</button></div></div>'+
    '<div class="service-output" aria-live="polite" aria-atomic="true"><strong id="service-winner">'+(leaders.length>1?leaders.length+' dispatchers tie':winner)+'</strong><p id="service-ties">'+(leaders.length>1?winner:'')+'</p><p id="service-result">'+(leaders.length===1?"Highest qualifying net":"Tied for the highest net")+' · '+count(leaders[0].netCredits)+' credits across '+count(weeks)+' weeks.</p><p id="service-summary">'+qualifying.length+' of '+rows.length+' policies meet '+count(initial)+' contracts ('+percent(initial)+').</p></div></div>'+
    '<p id="service-feedback" role="status"></p>'+initialTable+
    '<div class="service-target-links" id="service-link-tools" hidden><button id="target-copy" type="button">Copy target link</button><a id="target-link" href="./'+page+'.html?minFriday='+initial+'#challenge">Open target link</a></div>'+
    '<noscript><p>The table shows the always-switch service target. Use the exact delivery and credit totals to compare other minimums.</p></noscript><p>The ranking compares observed earnings. Qualification uses exact counts. Percentage targets round up to a whole contract. Target links share the threshold and published policies. Uploaded agents stay on your device.</p></div>';
}
