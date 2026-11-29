import assert from "node:assert/strict";
import test from "node:test";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {chooseVetoSave, decideVetoSave, saveEstimates, saveFeatures, saveOdds, vetoSaveProposal} from "../docs/lib/vetosave-policy.js";
import {config, fitHeads, weights} from "../training/vetosave/fit.mjs";
import {confirm, ledger, nominate, qualifies, record, saveGrid} from "../training/vetosave/selection.mjs";

test("primary inheritance and active restoration remain separate, even when one frozen guard reversed the parent", () => {
  const p = {reversal:true, keep73Id:"offer", parent211Id:"parent", zeroCatch:false, saveWorld:{prior:[1, 0, 0], x:[[0],[0],[0]]},
    cancelOutcomes:[[1, .4, .4, .1], [0, 0, 0, 0], [0, 0, 0, 0]].map(([net, service, restore, erase]) => ({net, service, restore, erase, exactErase:erase}))};
  const s = {cap:.1, conservative:false, minNet:0, minRestore:.2, lossPenalty:2};
  const m = {full:[0], folds:[[0],[0]], settings:{inherit:true}, activeSettings:s};
  assert.equal(decideVetoSave(p, m), "offer"); assert.equal(decideVetoSave(p, m, {active:true}), "parent");
  assert.equal(decideVetoSave(p, m, {active:true, keepGuard:true}), "offer");
  const estimates = saveEstimates(p, m, {priorOnly:true});
  assert.equal(chooseVetoSave(p, estimates, {...s, cap:"exact"}), "offer");
  assert.equal(chooseVetoSave(p, [estimates[0], {...estimates[0], restore:.2}, estimates[0]], {...s, conservative:true}), "offer");
  assert.equal(chooseVetoSave({...p, reversal:false}, null, s), "offer");
});
test("a real proposal is eligible only when keep73 reversed an existing parent veto", () => {
  let reversals = 0;
  for (let seed = 381211; seed < 382211 && !reversals; seed++) {
    const tape = closureFrames({seed, family:"eastbound", closure:{starts:[3], durations:[1]}});
    for (let i = 0; i < 9; i++) {
      const obs = {...tape[8], positions:[Math.floor(i / 3), i % 3]};
      const p = vetoSaveProposal(closureFrame(obs), closureActions(obs), weights);
      assert.equal(p.reversal, p.parentVeto && p.keep73Id === p.alwaysId);
      if (!p.reversal) {assert.equal(decideVetoSave(p, null), p.keep73Id); continue;}
      reversals++;
      assert.equal(p.saveWorld.x[0].length, saveFeatures.length);
      for (let k = 0; k < saveFeatures.length; k++) assert(Math.abs(p.saveWorld.x.reduce((s, r) => s + r[k], 0)) < 1e-9);
      assert.equal(p.zeroCatch, p.paired.every(o => o.harm === 0));
    }
  }
  assert(reversals > 0);
});
test("paired targets move the frozen prior and every learned probability remains on the simplex", () => {
  const p = {saveWorld:{prior:[.4, .3, .3], x:[1, 0, -1].map(x => [x, ...Array(saveFeatures.length - 1).fill(0)])},
    cancelOutcomes:[0, 1, 2].map(h => ({net:34 * Number(h === 0), service:Number(h === 0),
      restore:Number(h === 0), erase:Number(h === 2), exactErase:Number(h !== 0)}))};
  const rows = [0, 1].map(fold => ({p, fold, label:p.cancelOutcomes[0], weight:4}));
  const m = fitHeads(rows);
  const odds = saveOdds(p, m.full);
  assert(odds[0] > .6 && odds.every(x => x >= 0));
  assert(Math.abs(odds.reduce((s, v) => s + v, 0) - 1) < 1e-10);
});
test("paired week accounting includes parent vetoes retained by the guard in Always comparisons", () => {
  const c = ledger({}), row = {p:{reversal:false}, actual:{net:16, service:1}, ending:"turning"};
  record(c, row, false);
  assert.equal(c.netGuard, 0); assert.equal(c.netParent, 0); assert.equal(c.netAlways, 16); assert.equal(c.retained, 0);
  record(c, {...row, p:{reversal:true}}, false);
  assert.equal(c.netParent, -16); assert.equal(c.retained, 1); assert.equal(c.netAlways, 16);
  record(c, {...row, p:{reversal:true}}, true);
  assert.equal(c.restored, 1); assert.equal(c.netGuard, 16); assert.equal(c.netAlways, 32);
});
test("safety-first permits a supported zero-loss nominee and pre-nominated exact backup, never a replacement from confirmation", () => {
  const row = (id, cap, changes, restored, erased) => ({...ledger({id, cap}), cancelled:changes, retained:15,
    byEnding:{unchanged:Math.floor(changes/2), turning:Math.ceil(changes/2)}, restored, erased, netGuard:10,
    netParentLower:0, serviceParentLower:0, netAlwaysLower:1, serviceAlwaysLower:1});
  assert.equal(saveGrid().length, 80); assert.equal(config.families.length, 83);
  const exact = row(1, "exact", 4, 2, 0), safer = row(2, .1, 15, 5, 0), risky = row(3, .5, 22, 9, 2);
  const choice = nominate([exact, safer, risky]);
  assert.equal(choice.nominee.id, 2); assert.equal(choice.backup.id, 1); assert.equal(choice.activeSettings.id, 2);
  assert(!qualifies(risky)); assert(!qualifies({...exact, netGuard:-1}));
  const empty = confirm(choice, {rows:[], summary:{weeks:100}}, {});
  assert.equal(empty.mode, "inherit"); assert.deepEqual(empty.settings, {inherit:true});
});
