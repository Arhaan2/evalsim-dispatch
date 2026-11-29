// Describe locked policies on the previous public bank. Historical replays are
// never used to fit the forecast or select a decision threshold.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadVetoGuardBank} from "../../docs/lib/vetoguard-study.js";
import {fleetLedger} from "../../docs/lib/fleetweek-study.js";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {makeVetoKeepPolicy} from "../../docs/lib/vetokeep-policy.js";
import {checkpoints, data} from "./checkpoints.mjs";
import {artifact, hash} from "../fleetweek/score-helpers.mjs";

const mode = process.argv[2];
assert(["--write", "--check"].includes(mode));
const previous = new URL("../vetoguard/", data);
const old = JSON.parse(await readFile(new URL("results.json", previous)));
const priorFit = old.splits.test.fits.find(f => f.seed === 73);
const {weights, fits} = await checkpoints();
const {cases} = await loadVetoGuardBank("test", async (file, sha) => {
  const b = await readFile(new URL(file, previous));
  assert.equal(hash(b), sha, file);
  return JSON.parse(b);
}, old.banks.test);
const stats = fits.map(f => ({seed:f.seed, keptOfPreviousHelpfulGivenUp:0,
  caughtHarmful:0, alsoCaughtByPrevious:0, newlyCaught:0, previousCatchesLost:0,
  otherHelpfulGivenUp:0, helpfulGivenUp:0, released:0, netCreditsVsParent:0, fridayVsParent:0}));
const signs = actions => actions.slice(8).reduce((n,id) => n + Number(id.split("|").includes("C")), 0);
let parentVetoes=0, harmful=0, helpful=0, previousCaught=0, previousHelpfulGivenUp=0;
for (const c of cases) {
  const accept=c.always, parent=c.parent211;
  if (parent.actions[8] === accept.actions[8]) continue;
  parentVetoes++;
  assert.deepEqual(parent.actions.slice(0,8), accept.actions.slice(0,8));
  const change=signs(parent.actions)-signs(accept.actions);
  const oldReleased=c.rl.actions[8]===accept.actions[8];
  harmful+=Number(change<0); helpful+=Number(change>0);
  previousCaught+=Number(change<0 && oldReleased);
  previousHelpfulGivenUp+=Number(change>0 && oldReleased);
  for (const [i, {model}] of fits.entries()) {
    const week=createClosureWeek(c), policy=makeVetoKeepPolicy(model, weights);
    let chosen=parent;
    while (!week.done) {
      const o=week.observe(), id=policy(o,week.legalActions());
      if (o.epoch<8) assert.equal(id,parent.actions[o.epoch]);
      if (o.epoch===8) {
        assert([accept.actions[8],parent.actions[8]].includes(id));
        const released=id===accept.actions[8], row=stats[i];
        chosen=released ? accept : parent;
        row.released+=Number(released);
        row.keptOfPreviousHelpfulGivenUp+=Number(change>0 && oldReleased && !released);
        row.caughtHarmful+=Number(change<0 && released);
        row.alsoCaughtByPrevious+=Number(change<0 && released && oldReleased);
        row.newlyCaught+=Number(change<0 && released && !oldReleased);
        row.previousCatchesLost+=Number(change<0 && !released && oldReleased);
        row.otherHelpfulGivenUp+=Number(change>0 && released && !oldReleased);
        row.helpfulGivenUp+=Number(change>0 && released);
        if (released) {
          row.netCreditsVsParent+=accept.ledger.net-parent.ledger.net;
          row.fridayVsParent-=change;
        }
      }
      assert.equal(id,chosen.actions[o.epoch]);
      week.step(id);
    }
    assert.deepEqual(fleetLedger(week.ledger),chosen.ledger);
  }
}
assert.equal(parentVetoes, priorFit.decisions.parentVetoes);
assert.equal(harmful, priorFit.inherited.all.serviceLosses);
assert.equal(helpful, priorFit.inherited.all.serviceGains);
assert.equal(previousCaught, priorFit.inherited.released.serviceLosses);
assert.equal(previousHelpfulGivenUp, priorFit.inherited.released.serviceGains);
assert.deepEqual([cases.length,parentVetoes,harmful,helpful,previousCaught,previousHelpfulGivenUp],[65536,78,17,43,3,12]);
for(const f of stats) {
  assert.equal(f.newlyCaught+f.alsoCaughtByPrevious,f.caughtHarmful);
  assert.equal(f.previousCatchesLost+f.alsoCaughtByPrevious,previousCaught);
  assert.equal(previousHelpfulGivenUp-f.keptOfPreviousHelpfulGivenUp+f.otherHelpfulGivenUp,f.helpfulGivenUp);
}
await artifact(data,mode,"history.json",{edition:"vetoguard-v1.0.0",split:"test",
  bankSha256:old.banks.test,previousGuardSha256:old.weightHashes[73],weeks:cases.length,
  parentVetoes,harmful,helpful,previousCaught,previousHelpfulGivenUp,fits:stats});
console.log("Historical replay",mode,stats);
