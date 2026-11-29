export const policyNames=Object.freeze({
  always:"Always take the reopened offer", previous:"Never switch · frozen fit 101",
  reopen73:"Frozen reopening gate 73", planner:"Rolling planner", fit211:"Frozen positioning fit 211",
});

// A percentage is a minimum. Convert the decimal exactly before rounding up to a whole contract.
export function minimumContracts(value,unit,total) {
  const raw=String(value).trim();
  if(!Number.isSafeInteger(total)||total<1||raw.length>48)return null;
  if(unit==="count") {
    if(!/^\d+$/.test(raw))return null;
    const n=Number(raw);
    return Number.isSafeInteger(n)&&n<=total?n:null;
  }
  if(unit!=="percent"||!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return null;
  const [whole,fraction=""]=raw.split(".");
  const numerator=BigInt((whole||"0")+fraction);
  const denominator=100n*10n**BigInt(fraction.length);
  if(numerator>denominator)return null;
  return Number((numerator*BigInt(total)+denominator-1n)/denominator);
}

export function rankPolicies(policies,minimum) {
  const ordered=[...policies].sort((a,b)=>b.netCredits-a.netCredits||b.fridayTotal-a.fridayTotal||a.id.localeCompare(b.id));
  const qualifying=ordered.filter(p=>p.fridayTotal>=minimum);
  const leaders=qualifying.filter(p=>p.netCredits===qualifying[0].netCredits);
  return {rows:[...qualifying,...ordered.filter(p=>p.fridayTotal<minimum)],leaders,qualifying};
}

export function targetURL(location,minimum) {
  const link=new URL(location);
  link.search="";
  link.searchParams.set("minFriday",minimum);
  link.hash="challenge";
  return link.href;
}
