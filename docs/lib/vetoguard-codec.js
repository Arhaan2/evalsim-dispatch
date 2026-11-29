import {fleetLedger} from "./fleetweek-study.js";
import {fleetTestShard} from "./fleet-bank-loader.js";

// Each tape stores a dictionary of unique whole-week trajectories. Seven named
// references index that dictionary; one symbol records both trucks' joint move.
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const moves=["W","E0","E1","E2","C","S0","S1"];
const actions=moves.flatMap(first=>moves.map(second=>first+"|"+second));
const encode=new Map(actions.map((id,i)=>[id,alphabet[i]]));
const format="joint49-week-v1";
const statuses=["clear","warning","closed","reopened"];
const numbers=["gross","loadedCost","emptyCost","penalty","served","emptyMiles"];
function requireField(test,description){if(!test)throw Error("Invalid veto guard bank "+description+".");}

function encodePath(path){
  const route=path.actions.map(id=>{requireField(encode.has(id),"joint action");return encode.get(id);}).join("");
  return [route,...numbers.map(k=>path.ledger[k]),...path.fridayNet];
}
function decodePath(data){
  requireField(Array.isArray(data)&&data.length===9&&typeof data[0]==="string"&&data[0].length===10&&
    data.slice(1).every(Number.isSafeInteger),"trajectory");
  const ids=Array.from(data[0],code=>actions[alphabet.indexOf(code)]);
  requireField(ids.every(Boolean)&&data.slice(1,7).every(n=>n>=0),"trajectory values");
  const [route,gross,loadedCost,emptyCost,penalty,served,emptyMiles,am,pm]=data;
  requireField(penalty===34*(10-served)&&ids.filter(id=>id.split("|").includes("C")).length===served,"signed ledger");
  return {actions:ids,ledger:fleetLedger({gross,loadedCost,emptyCost,penalty,served,emptyMiles,contracts:10,
    net:gross-loadedCost-emptyCost-penalty}),fridayNet:[am,pm]};
}
export function packVetoGuardBank(suite,split,rows,refs){
  const cases=rows.map(row=>{
    const paths=[],seen=new Map();
    const indices=refs.map(key=>{
      const record=encodePath(row[key]),signature=JSON.stringify(record);
      if(!seen.has(signature)){seen.set(signature,paths.length);paths.push(record);}
      return seen.get(signature);
    });
    return [row.seed,row.warningEpoch,row.duration,Number(row.closedAtEnd),row.fridayStatus,paths,indices];
  });
  return {suite,split,format,references:refs,cases};
}
export function expandVetoGuardBank(doc,suite,split,config,refs,file){
  requireField(doc?.suite===suite&&doc.split===split&&doc.format===format&&
    Array.isArray(doc.references)&&doc.references.length===refs.length&&refs.every((key,i)=>doc.references[i]===key),"schema");
  const shard=split==="test"?config.families.findIndex((_,i)=>fleetTestShard(i)===file):0;
  requireField(shard>=0&&Array.isArray(doc.cases)&&doc.cases.length===config.count*(split==="test"?1:config.families.length),"row count");
  const cases=doc.cases.map((raw,index)=>{
    requireField(Array.isArray(raw)&&raw.length===7,"row");
    const [seed,warningEpoch,duration,end,fridayStatus,paths,indices]=raw;
    const familyIndex=shard+Math.floor(index/config.count),family=config.families[familyIndex];
    requireField(seed===config.start+familyIndex*10000+index%config.count,"seed order");
    requireField((warningEpoch===null||Number.isInteger(warningEpoch)&&warningEpoch>=0&&warningEpoch<9)&&
      Number.isInteger(duration)&&duration>=0&&duration<=10&&(end===0||end===1)&&
      statuses.includes(fridayStatus),"timing");
    requireField(Array.isArray(paths)&&paths.length>=1&&paths.length<=refs.length&&
      Array.isArray(indices)&&indices.length===refs.length&&indices.every(i=>Number.isInteger(i)&&i>=0&&i<paths.length)&&
      new Set(indices).size===paths.length,"reference dictionary");
    requireField(new Set(paths.map(p=>p[0])).size===paths.length,"duplicate trajectories");
    const routes=paths.map(decodePath);
    return {family,seed,closure:config.starts?{starts:config.starts,durations:config.durations}:null,
      warningEpoch,duration,closedAtEnd:Boolean(end),fridayStatus,...Object.fromEntries(refs.map((key,i)=>[key,routes[indices[i]]]))};
  });
  return {suite,split,cases};
}
