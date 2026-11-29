// Recalculate each dispatch and ledger on its own positions, on independently
// reconstructed public menus. Pair whole weeks and verify the individual Friday loads.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame,chooseClosurePlanner} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseFleetPlanner} from "../../docs/lib/fleetweek-planner.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeReopenSwitchPolicy} from "../../docs/lib/reopenswitch-policy.js";
import {makeVetoGuardPolicy} from "../../docs/lib/vetoguard-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {makeVetoKeepPolicy} from "../../docs/lib/vetokeep-policy.js";
import {vetoSaveProposal,decideVetoSave,saveEstimates} from "../../docs/lib/vetosave-policy.js";
import {scoringRows as scoreRows,checkStatistics as checkOutcomesAndMoney,checkAbsolute,auditEvidence,checkPair} from "../fleetweek/audit-veto-statistics.mjs";
import {fleetWeekActions,fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {loadVetoSaveBank} from "../../docs/lib/vetosave-study.js";
import {average,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";
const fresh=["save-mainline","save-turnout","save-bridge","save-fan","save-branch","save-junction","save-link","save-loop","save-siding","save-transfer","save-arc","save-curve","save-return","save-fork","save-rail","save-handoff"];
const manifests=[
  ["validation",["save-yard","save-spur"],128,2200000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,8192,2210000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,256,2220000000,null,null],["archive",["double-return"],4096,2230000000,null,null],
];
const refs=["rl","always","parent211","keep73","guard73","previous","reopen73","planner","fit211"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
const entrants=[false,true].flatMap(active=>fits.map(f=>({...f,active})));
assert.equal(report.suite,"dispatch-vetosave-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

const keep=makeVetoKeepPolicy(weights.keep73,weights);
const oldGuard=makeVetoGuardPolicy(weights.guard73,weights);
const reopening=makeReopenSwitchPolicy(weights.reopen73,weights);
const parent=makeAggregateFridayPolicy(weights.parent211,weights);
function checkOutcomes(p,legal){
  const accept=legal.find(a=>a.id===p.alwaysId),veto=legal.find(a=>a.id===p.parent211Id);
  const totals=[0,1,2].map(()=>({net:0,service:0,harm:0,protect:0,creditWin:0,creditLoss:0,exactHarm:0,exactProtect:0}));
  for(const board of fleetWeekBoardScenarios(9)){
    const terminal=positions=>[...fleetWeekActions({positions,orders:board.orders})]
      .sort((a,b)=>b.net-a.net||b.served-a.served||a.emptyMiles-b.emptyMiles)[0];
    const a=terminal(accept.positions),b=terminal(veto.positions),s=accept.served+a.served-veto.served-b.served;
    const target=totals[board.hub];
    const net=accept.net+a.net-veto.net-b.net,weight=board.weight;
    target.net+=weight*net;target.service+=weight*s;
    target.harm+=weight*Number(s>0);target.protect+=weight*Number(s<0);
    target.creditWin+=weight*Number(net>0);target.creditLoss+=weight*Number(net<0);
    target.exactHarm+=weight*Number(accept.served>veto.served||a.served>b.served);
    target.exactProtect+=weight*Number(accept.served<veto.served||a.served<b.served);
  }
  for(const [h,t] of totals.entries())for(const metric of Object.keys(t))
    assert(Math.abs(p.paired[h][metric]-t[metric])<1e-9,"Incorrect prospective veto outcome: "+metric);
}
function auditCase(c,config) {
  const frames=closureFrames(config),underlying=publicFrames(config);
  checkNotices(frames,underlying,config.closure);
  const w=frames.findIndex(o=>o.incident.status==="warning");
  assert.equal(c.warningEpoch,w<0?null:w);
  assert.equal(c.duration,frames.filter(o=>o.incident.status==="closed").length);
  assert.equal(c.closedAtEnd,frames.at(-1).incident.status==="closed");
  assert.equal(c.fridayStatus,frames[8].incident.status);
  const cache=new Map();
  function board(obs,all){
    const key=9*obs.epoch+3*obs.positions[0]+obs.positions[1];
    if(!cache.has(key)){
      const legal=openMoves(obs,all),p=vetoSaveProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),reopen73:reopening(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?unrestricted(obs,legal):ids.previous;
      assert.equal(p.defaultId,ids.previous);assert.equal(p.alwaysId,ids.always);assert.equal(p.reopen73Id,ids.reopen73);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.disagreement,ids.always!==ids.previous);assert.equal(p.eligible,eligible);
      ids.parent211=parent(obs,legal);assert.equal(p.parent211Id,ids.parent211);
      assert.equal(p.parentVeto,ids.parent211!==ids.always);if(p.parentVeto)checkOutcomes(p,legal);
      ids.guard73=oldGuard(obs,legal);assert.equal(p.guard73Id,ids.guard73);
      ids.keep73=keep(obs,legal);assert.equal(p.keep73Id,ids.keep73);
      assert.equal(p.reversal,ids.parent211!==ids.keep73);
      const certified=p.reversal&&p.paired.every(t=>t.harm===0);
      assert.equal(p.zeroCatch,certified);
      if(p.reversal)for(const [h,t] of p.paired.entries()){
        const expected={net:-t.net,service:-t.service,restore:t.protect,erase:t.harm,exactErase:t.exactHarm,creditSign:t.creditLoss-t.creditWin};
        assert.deepEqual(p.cancelOutcomes[h],expected);
      }
      for(const [i,{model,active}] of entrants.entries()){
        const settings=active?model.activeSettings:model.settings;
        for(const [key,options] of [["model",{active}],["prior",{priorOnly:true,active}]]){
          let id=ids.keep73;
          if(p.reversal&&!settings.inherit&&(settings.cap!=="exact"||certified)){
            const heads=saveEstimates(p,model,options),tested=settings.conservative?heads:[heads[0]];
            const accept=tested.every(v=>(settings.cap==="exact"||v.erase<=settings.cap)&&v.restore>=settings.minRestore&&
              v.restore>settings.lossPenalty*v.erase&&v.service>=0&&v.net>=settings.minNet&&v.net+34*v.service>0);
            if(accept)id=ids.parent211;
          }
          assert.equal(decideVetoSave(p,model,options),id);ids[key+i]=id;
        }
        assert.equal(decideVetoSave(p,model,{active,keepGuard:true}),ids.keep73);
      }
      cache.set(key,{ids,legal,certified});
    }
    return cache.get(key);
  }
  let zeroCatch=false;
  function run(k,record) {
    const actions=[],fridayNet=[];
    const ledger=replay(frames,(obs,all)=>{
      const {ids,legal}=board(obs,all),id=ids[k],move=legal.find(a=>a.id===id);assert(move);actions.push(id);
      if(k==="keep73"&&obs.epoch===8)zeroCatch=board(obs,all).certified;
      if(obs.epoch>=8)fridayNet.push(move.gross-move.emptyCost-move.loadedCost-34*(1-move.served));
      return id;
    },record);
    if(record)assert.deepEqual(fridayNet,record.fridayNet);
    return {actions,ledger,fridayNet};
  }
  for(const k of refs.slice(1))run(k,c[k]);
  const paths=entrants.map((_,i)=>run("model"+i,i===0?c.rl:undefined));
  const priors=entrants.map((_,i)=>run("prior"+i));
  for(const path of [...paths,...priors]) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    assert.deepEqual(path,path.actions[8]===c.previous.actions[8]?c.previous:c.always);
    if(frames[8].incident.status!=="reopened")assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return {zeroCatch,paths:paths.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always),
    priors:priors.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always)};
}
const scoringRows=(cases,paths)=>scoreRows(cases,paths,refs);
function checkStatistics(rows,stats){
  checkOutcomesAndMoney(rows,stats,refs);
  const tests={netParent:stats.comparisons.parent211.net95[0]>0,fridayParent:stats.friday.comparisons.parent211.perWeek95[0]>=0,
    netAlways:stats.comparisons.always.net95[0]>0,fridayAlways:stats.friday.comparisons.always.perWeek95[0]>0};
  assert.deepEqual(stats.goals,{...tests,joint:Object.values(tests).every(Boolean)});
  assert.equal(stats.strictFridayParent,stats.friday.comparisons.parent211.perWeek95[0]>0);
  assert.equal(stats.matchesFridayAlways,stats.friday.comparisons.always.perWeek95[0]>=0);
}

function checkRestoration(cases,paths,stats){
  const eligible=[];
  for(const [i,c] of cases.entries()){
    if(c.keep73.actions[8]===c.parent211.actions[8]){assert.deepEqual(paths[i],c.keep73);continue;}
    assert.deepEqual(c.keep73,c.always);
    const served=act=>Number(act.split("|").includes("C"));
    const [am,pm]=[8,9].map(t=>served(c.parent211.actions[t])-served(c.keep73.actions[t]));
    const netCredits=c.parent211.ledger.net-c.keep73.ledger.net;
    eligible.push({c,path:paths[i],restored:paths[i].actions[8]===c.parent211.actions[8],netCredits,am,pm});
  }
  function counts(rows){
    const group={weeks:rows.length,adverse:0,jointWins:0,neutral:0,creditLosses:0,serviceLosses:0,serviceGains:0,swaps:0,specificMisses:0,
      saved:0,lost:0,netDeliveries:0,netCredits:0};
    for(const {netCredits,am,pm} of rows){
      const service=am+pm;if(netCredits<0||service<0)group.adverse++;else if(netCredits>0)group.jointWins++;else group.neutral++;
      group.creditLosses+=Number(netCredits<0);group.serviceLosses+=Number(service<0);group.serviceGains+=Number(service>0);
      group.swaps+=Number(am!==0&&am===-pm);group.specificMisses+=Number(am<0||pm<0);
      group.saved+=Number(am>0)+Number(pm>0);group.lost+=Number(am<0)+Number(pm<0);group.netCredits+=netCredits;group.netDeliveries+=service;
    }
    return group;
  }
  const groups={eligible,restored:eligible.filter(r=>r.restored),leftReversed:eligible.filter(r=>!r.restored)},ex={};
  for(const [key,rows] of Object.entries(groups)){
    const cert=counts(rows.filter(r=>r.c.zeroCatch));
    assert.equal(cert.serviceLosses,0);
    const identities=rows.map(({c,netCredits,am,pm})=>({family:c.family,seed:c.seed,zeroCatch:c.zeroCatch,netCredits,am,pm}));
    assert.deepEqual(stats.restoration[key],{...counts(rows),certified:cert,identities});
    if(key==="eligible")continue;
    for(const [type,sg] of [["Helpful",1],["Catch",-1]]){
      const target=rows.find(r=>Math.sign(r.am+r.pm)===sg),c=target?.c;
      ex[(key==="restored"?"restored":"left")+type]=c?{family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:target.path,parent211:c.parent211,keep73:c.keep73,always:c.always,guard73:c.guard73,previous:c.previous,reopen73:c.reopen73,fit211:c.fit211}:null;
    }
  }
  assert.deepEqual(stats.restorationExamples,ex);
  const a=counts(eligible),r=counts(groups.restored),preservesCatches=a.serviceLosses>0&&!r.serviceLosses,restoresHelpful=r.serviceGains>0;
  assert.deepEqual(stats.mechanism,{helpfulAvailable:a.serviceGains,helpfulRestored:r.serviceGains,catchesAvailable:a.serviceLosses,
    catchesLost:r.serviceLosses,catchesPreserved:a.serviceLosses-r.serviceLosses,restoresHelpful,preservesCatches,joint:restoresHelpful&&preservesCatches});
}
for(const [split,families,count,first,starts,durations] of manifests) {
  const {cases}=await loadVetoSaveBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=entrants.map(()=>[]),priors=entrants.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);c.zeroCatch=result.zeroCatch;
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);}
  }
  {
    checkPair(cases,cases.map(c=>c.parent211),cases.map(c=>c.always),s.parentVsAlways);
    checkPair(cases,cases.map(c=>c.keep73),cases.map(c=>c.always),s.keep73VsAlways);
    checkPair(cases,cases.map(c=>c.keep73),cases.map(c=>c.parent211),s.keep73VsParent);
    assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
    for(const k of ["previous","fit211","always","parent211","guard73","keep73","reopen73"])checkPair(cases,cases.map(c=>c[k]),cases.map(c=>c.planner),s.baselineVsPlanner[k]);
  }
  const arms=[...s.fits,...s.activeFits];
  for(const [i,f] of entrants.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=arms[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.arm,f.active?"active":"strict");assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);checkAbsolute(rows,"agent",stats.absolute);auditEvidence(cases,paths[i],stats);checkRestoration(cases,paths[i],stats);
    if(f.active)checkPair(cases,paths[i],paths[i-fits.length],stats.vsStrict);
    checkPair(cases,paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkPair(cases,priors[i],cases.map(c=>c.always),stats.matchedPrior.priorVsAlways);
    checkPair(cases,priors[i],cases.map(c=>c.parent211),stats.matchedPrior.priorVsParent);
    checkPair(cases,priors[i],cases.map(c=>c.keep73),stats.matchedPrior.priorVsKeep);
    assert.equal(stats.matchedPrior.changedVsPrior,paths[i].filter((p,j)=>p.actions[8]!==priors[i][j].actions[8]).length);
    if(i===0){
      const checkSection=(group,section)=>{
        assert.equal(section.weeks,group.length);
        for(const k of ["agent",...refs])assert.deepEqual(section.policies[k],average(group,k));
        checkStatistics(group,section);
        for(const k of ["agent",...refs])checkAbsolute(group,k,section.scoreboard[k]);
      };
      checkSection(rows,s.summary.all);
      for(const family of families)checkSection(rows.filter(r=>r.family===family),s.summary.byFamily[family]);
      if(split==="test"||split==="clean"){
        const stable=new Set(["save-mainline","save-bridge","save-branch","save-link","save-siding","save-arc","save-return","save-rail"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited","veto save",split,cases.length,"weeks,",20*cases.length,"policy paths, exact Friday scoreboards, matched controls and the four whole-bank tests.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
