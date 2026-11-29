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
import {vetoKeepProposal,decideVetoKeep,keepForecasts} from "../../docs/lib/vetokeep-policy.js";
import {scoringRows as scoreRows,checkStatistics as checkOutcomesAndMoney,checkAbsolute,auditEvidence,checkPair} from "../fleetweek/audit-veto-statistics.mjs";
import {fleetWeekActions,fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {loadVetoKeepBank} from "../../docs/lib/vetokeep-study.js";
import {average,publicFrames,replay} from "../fleetweek/audit-helpers.mjs";
import {checkNotices,openMoves} from "../fleetweek/audit-closures.mjs";
import {hash} from "../fleetweek/score-helpers.mjs";
import {checkpoints,data} from "./checkpoints.mjs";
const fresh=["keep-mainline","keep-turnout","keep-bridge","keep-fan","keep-branch","keep-junction","keep-link","keep-loop","keep-siding","keep-transfer","keep-arc","keep-curve","keep-return","keep-fork","keep-rail","keep-handoff"];
const manifests=[
  ["validation",["keep-yard","keep-spur"],128,2050000000,[2,4,6],[1,2,3,4,5]],
  ["test",fresh,8192,2060000000,[3,5,7],[1,2,3,4,4,4,5,5,5]],
  ["clean",fresh,256,2070000000,null,null],["archive",["double-return"],4096,2080000000,null,null],
];
const refs=["rl","always","parent211","guard73","previous","reopen73","planner","fit211"];
const report=JSON.parse(await readFile(new URL("results.json",data)));
const {weights,hashes,fits}=await checkpoints();
assert.equal(report.suite,"dispatch-vetokeep-v1");
assert.equal(report.primarySeed,73);assert.deepEqual(report.fitSeeds,[73,101,211]);
assert.deepEqual(report.weightHashes,Object.fromEntries(fits.map(f=>[f.seed,f.sha])));
for(const [k,v] of Object.entries(hashes))assert.equal(report[k],v);
const incumbent=makePrepositionPolicy(weights.preposition101,weights),fit211=makePrepositionPolicy(weights.preposition211,weights);
const unrestricted=makeFridayReturnPolicy(weights.return73,weights);
async function reader(file,digest){const bytes=await readFile(new URL(file,data));assert.equal(hash(bytes),digest,file);return JSON.parse(bytes);}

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
      const legal=openMoves(obs,all),p=vetoKeepProposal(closureFrame(obs),legal,weights);
      const ids={previous:incumbent(obs,legal),fit211:fit211(obs,legal),planner:chooseClosurePlanner(obs,legal),reopen73:reopening(obs,legal)};
      const eligible=obs.epoch===8 && obs.incident.status==="reopened";
      ids.always=eligible?unrestricted(obs,legal):ids.previous;
      assert.equal(p.defaultId,ids.previous);assert.equal(p.alwaysId,ids.always);assert.equal(p.reopen73Id,ids.reopen73);
      assert.equal(p.fit211Id,ids.fit211);assert.equal(p.fit101Id,ids.previous);assert.equal(p.plannerId,ids.planner);
      assert.equal(p.disagreement,ids.always!==ids.previous);assert.equal(p.eligible,eligible);
      ids.parent211=parent(obs,legal);assert.equal(p.parent211Id,ids.parent211);
      assert.equal(p.parentVeto,ids.parent211!==ids.always);if(p.parentVeto)checkOutcomes(p,legal);
      ids.guard73=oldGuard(obs,legal);assert.equal(p.guard73Id,ids.guard73);
      for(const [i,{model}] of fits.entries()){
        for(const [key,options] of [["model",{}],["prior",{priorOnly:true}]]){
          let id=ids.parent211;
          if(p.parentVeto){
            const s=model.settings,forecasts=keepForecasts(p,model,options);
            const passes=forecasts.map(probs=>{
              const delta=metric=>p.paired.reduce((n,v,h)=>n+(p.world.prior[h]+s.share*(probs[h]-p.world.prior[h]))*v[metric],0);
              const net=delta("net"),service=delta("service"),margin=delta("harm")-delta("protect");
              if(s.evidenceOnly)return net/34+service+delta("harm")-delta("protect")>=s.threshold;
              return net>=s.minNet&&service>=0&&margin>=s.margin&&net+s.deliveryCredit*service>0;
            });
            if(s.evidenceOnly||s.conservative?passes.every(Boolean):passes[0])id=ids.always;
          }
          assert.equal(decideVetoKeep(p,model,options),id);ids[key+i]=id;
        }
        assert.equal(decideVetoKeep(p,model,{keepParent:true}),ids.parent211);
      }
      cache.set(key,{ids,legal});
    }
    return cache.get(key);
  }
  function run(k,record) {
    const actions=[],fridayNet=[];
    const ledger=replay(frames,(obs,all)=>{
      const {ids,legal}=board(obs,all),id=ids[k],move=legal.find(a=>a.id===id);assert(move);actions.push(id);
      if(obs.epoch>=8)fridayNet.push(move.gross-move.emptyCost-move.loadedCost-34*(1-move.served));
      return id;
    },record);
    if(record)assert.deepEqual(fridayNet,record.fridayNet);
    return {actions,ledger,fridayNet};
  }
  for(const k of refs.slice(1))run(k,c[k]);
  const paths=fits.map((_,i)=>run("model"+i,i===0?c.rl:undefined));
  const priors=fits.map((_,i)=>run("prior"+i));
  for(const path of [...paths,...priors]) {
    assert.deepEqual(path.actions.slice(0,8),c.previous.actions.slice(0,8));
    assert.deepEqual(path,path.actions[8]===c.previous.actions[8]?c.previous:c.always);
    if(frames[8].incident.status!=="reopened")assert.deepEqual(path,c.previous);
  }
  if(w<0)replay(underlying,chooseFleetPlanner,c.planner);
  return {paths:paths.map(p=>p.actions[8]===c.parent211.actions[8]?c.parent211:c.always),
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

function checkPairedVetoes(cases,paths,stats){
  const inherits=cases.map((c,i)=>({c,p:paths[i]})).filter(({c})=>c.parent211.actions[8]!==c.always.actions[8]);
  const matches=(p,q)=>p.actions[8]===q.actions[8],signed=(id)=>Number(id.split("|").includes("C"));
  for(const [key,newReleased,oldReleased] of [["bothKept",false,false],["bothReleased",true,true],["newOnlyReleased",true,false],["oldOnlyReleased",false,true]]){
    const rows=inherits.filter(({c,p})=>matches(c.always,p)===newReleased&&matches(c.always,c.guard73)===oldReleased);
    const expected={weeks:rows.length,adverse:0,jointWins:0,neutral:0,creditLosses:0,serviceLosses:0,serviceGains:0,swaps:0,specificMisses:0,
      saved:0,lost:0,netDeliveries:0,netCredits:0,identities:rows.map(({c})=>({family:c.family,seed:c.seed}))};
    const examples={Caught:null,Sacrificed:null};
    for(const {c,p} of rows){
      const net=c.parent211.ledger.net-c.always.ledger.net;
      const ds=[8,9].map(t=>signed(c.parent211.actions[t])-signed(c.always.actions[t]));
      const served=ds[0]+ds[1],g=expected;
      if(net<0||served<0)g.adverse++;else if(net>0)g.jointWins++;else g.neutral++;
      g.creditLosses+=Number(net<0);g.serviceLosses+=Number(served<0);g.serviceGains+=Number(served>0);
      g.specificMisses+=Number(ds.includes(-1));g.swaps+=Number(ds.includes(-1)&&ds.includes(1));
      g.saved+=ds.filter(d=>d>0).length;g.lost+=ds.filter(d=>d<0).length;g.netDeliveries+=served;g.netCredits+=net;
      const label=served<0?"Caught":"Sacrificed";
      if(served!==0&&!examples[label])examples[label]={family:c.family,seed:c.seed,closure:c.closure,warningEpoch:c.warningEpoch,actionEpoch:8,
        candidate:p,guard73:c.guard73,parent211:c.parent211,always:c.always,previous:c.previous,reopen73:c.reopen73,fit211:c.fit211};
    }
    assert.deepEqual(stats.vsGuard73[key],expected);
    if(newReleased!==oldReleased)for(const [label,example] of Object.entries(examples)){
      assert.deepEqual(stats.comparisonExamples[(newReleased?"new":"old")+label],example);
    }
  }
}
for(const [split,families,count,first,starts,durations] of manifests) {
  const {cases}=await loadVetoKeepBank(split,reader,report.banks[split]);
  const s=report.splits[split],paths=fits.map(()=>[]),priors=fits.map(()=>[]);
  for(const [i,c] of cases.entries()) {
    const j=Math.floor(i/count),config={family:families[j],seed:first+10000*j+i%count,closure:starts?{starts,durations}:null};
    for(const [key,value] of Object.entries(config))assert.deepEqual(c[key],value);
    const result=auditCase(c,config);
    for(const [m,path] of result.paths.entries()){paths[m].push(path);priors[m].push(result.priors[m]);}
  }
  {
    checkPair(cases,cases.map(c=>c.parent211),cases.map(c=>c.always),s.parentVsAlways);
    checkPair(cases,cases.map(c=>c.guard73),cases.map(c=>c.always),s.guard73VsAlways);
    checkPair(cases,cases.map(c=>c.guard73),cases.map(c=>c.parent211),s.guard73VsParent);
    assert.equal(s.closedAtEnd,cases.filter(c=>c.closedAtEnd).length);
    for(const k of ["previous","fit211","always","parent211","guard73","reopen73"])checkPair(cases,cases.map(c=>c[k]),cases.map(c=>c.planner),s.baselineVsPlanner[k]);
  }
  for(const [i,f] of fits.entries()) {
    const rows=scoringRows(cases,paths[i]),stats=s.fits[i],av=average(rows,"agent");
    assert.equal(stats.seed,f.seed);assert.equal(stats.net,av.net);assert.equal(stats.onTime,av.onTime);
    checkStatistics(rows,stats);checkAbsolute(rows,"agent",stats.absolute);auditEvidence(cases,paths[i],stats);checkPairedVetoes(cases,paths[i],stats);
    checkPair(cases,paths[i],priors[i],stats.matchedPrior.trainedVsPrior);
    checkPair(cases,priors[i],cases.map(c=>c.always),stats.matchedPrior.priorVsAlways);
    checkPair(cases,priors[i],cases.map(c=>c.parent211),stats.matchedPrior.priorVsParent);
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
        const stable=new Set(["keep-mainline","keep-bridge","keep-branch","keep-link","keep-siding","keep-arc","keep-return","keep-rail"]);
        for(const [key,isStable] of [["stable",true],["turn",false]])checkSection(rows.filter(r=>stable.has(r.family)===isStable),s.summary.byEnding[key]);
      }
    }
  }
  console.log("Audited","veto keep",split,cases.length,"weeks,",13*cases.length,"policy paths, exact Friday scoreboards, matched controls and the four whole-bank tests.");
}
assert.deepEqual(report.goals,report.splits.test.fits[0].goals);
