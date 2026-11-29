import {installClosureDesk} from "./closure-desk.js";
import {minimumContracts,rankPolicies,targetURL} from "./fridayservice-target.js";

export function installServiceTarget({page,version,workerURL}) {
  const get=id=>document.getElementById(id);
  const board=get("service-board"),input=get("service-min"),unit=get("service-unit");
  const total=Number(board.dataset.total), weeks=total/2, initial=Number(board.dataset.default);
  const format=n=>n.toLocaleString("en-US");
  const rateDigits=Number(board.dataset.rateDigits??3);
  const percent=n=>(n*100/total).toFixed(rateDigits)+"%";
  const published=[...get("service-ranks").tBodies[0].rows].map(r=>({
    id:r.dataset.policy,name:r.cells[0].textContent,fridayTotal:Number(r.dataset.friday),netCredits:Number(r.dataset.credits)
  }));
  const initialQuery=new URL(location.href).searchParams.get("minFriday");
  let custom=null, minimum=initialQuery===null?initial:minimumContracts(initialQuery,"count",total);
  let feedback="";
  if(minimum===null){minimum=initial;feedback="The link’s target was invalid. Showing the always-switch target.";}
  function render() {
    const policies=custom?[...published,custom]:published;
    const {rows,leaders,qualifying}=rankPolicies(policies,minimum);
    const best=leaders.map(p=>p.name).join(" and ");
    get("service-winner").textContent=leaders.length>1?leaders.length+" dispatchers tie":best||"No policy qualifies";
    get("service-ties").textContent=leaders.length>1?best:"";
    const high=Math.max(...policies.map(p=>p.fridayTotal));
    get("service-result").textContent=leaders.length
      ? (leaders.length===1?"Highest qualifying net":"Tied for the highest net")+" · "+format(leaders[0].netCredits)+" credits across "+format(weeks)+" weeks."
      : "The highest observed service is "+format(high)+" of "+format(total)+" Friday contracts ("+percent(high)+").";
    get("service-summary").textContent=format(qualifying.length)+" of "+format(rows.length)+" policies meet "+format(minimum)+" contracts ("+percent(minimum)+").";
    const body=get("service-ranks").tBodies[0];
    body.replaceChildren(...rows.map(p=>{
      const row=document.createElement("tr"),winner=leaders.includes(p),met=p.fridayTotal>=minimum;
      row.dataset.policy=p.id;row.dataset.friday=p.fridayTotal;row.dataset.credits=p.netCredits;
      const label=document.createElement("th");label.scope="row";label.textContent=p.name;row.append(label);
      for(const value of [format(p.fridayTotal)+" · "+percent(p.fridayTotal),format(p.netCredits),winner?(leaders.length===1?"Highest net":"Tied highest net"):met?"Meets target":"Below target"]){
        const cell=row.insertCell();cell.textContent=value;
      }
      if(winner)row.className="service-leader";
      return row;
    }));
    get("target-link").href=targetURL(location.href,minimum);
    get("service-feedback").textContent=feedback;
  }
  function setInput() {
    input.step=unit.value==="count"?"1":"any";
    input.max=unit.value==="count"?total:100;
    input.value=unit.value==="count"?minimum:String(100*minimum/total);
    input.setAttribute("aria-invalid","false");
    get("service-input-label").textContent=unit.value==="count"?"Minimum signed contracts":"Minimum service percent";
  }
  function updateURL() {
    const link=new URL(location.href);link.searchParams.set("minFriday",minimum);
    history.replaceState(null,"",link);
  }
  function choose(n) {
    minimum=n;feedback="";setInput();updateURL();render();
  }
  input.addEventListener("input",()=>{
    const n=minimumContracts(input.value,unit.value,total);
    input.setAttribute("aria-invalid",String(n===null));
    if(n===null) {
      feedback="Enter "+(unit.value==="count"?"a whole number from 0 to "+format(total):"a percentage from 0 to 100")+". The table still shows "+format(minimum)+" contracts.";
    } else {minimum=n;feedback="";updateURL();}
    render();
  });
  unit.addEventListener("change",()=>{feedback="";setInput();render();});
  get("target-presets").addEventListener("click",e=>{
    const button=e.target.closest("button");
    if(!button)return;
    const options=custom?[...published,custom]:published;
    const target=button.dataset.minimum!==undefined?Number(button.dataset.minimum):button.value==="always"?initial:button.value==="highest"?Math.max(...options.map(p=>p.fridayTotal)):0;
    choose(target);
  });
  get("target-copy").addEventListener("click",async()=>{
    try {await navigator.clipboard.writeText(get("target-link").href);feedback="Target link copied. It opens the published comparison.";}
    catch {get("target-link").focus();feedback="Use the target link to open or copy this comparison.";}
    get("service-feedback").textContent=feedback;
  });
  get("target-controls").hidden=false;get("service-link-tools").hidden=false;setInput();render();

  function updateEntrant(card,score) {
    custom=null;
    if(!card){get("entrant-note").textContent="";render();return;}
    if(card.v===version&&card.split==="test"&&card.bankHash===board.dataset.bank&&card.n===weeks&&score?.weeks===weeks&&Number.isSafeInteger(score.netCredits)&&score.fridayTotal===card.friday.total) {
      custom={id:"uploaded",name:"Your agent · "+card.policy,fridayTotal:score.fridayTotal,netCredits:score.netCredits};
      get("entrant-note").textContent="Your verified report is in the target comparison on this device.";
    } else {
      get("entrant-note").textContent="This scorecard covers the "+card.split+" split. Upload a full fresh test report to enter the target comparison.";
    }
    render();
  }
  installClosureDesk({page,workerURL,version,onVerifiedChange:updateEntrant});
}
