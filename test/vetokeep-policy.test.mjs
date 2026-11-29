import assert from "node:assert/strict";
import test from "node:test";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {chooseVetoKeep, decideVetoKeep, forecastKeepHub, hubFeatureNames, keepAdvantages, keepForecasts, keepHubInputs,
  vetoKeepProposal} from "../docs/lib/vetokeep-policy.js";
import {config, selectCandidate, settingsGrid, weights} from "../training/vetokeep/fit.mjs";

test("hub forecasts are invariant to relabeling all three depots and consult the published morning history", () => {
  const obs = closureFrames({seed:23411, family:"eastbound", closure:{starts:[3], durations:[1]}})[8];
  const perm = [2, 0, 1], rotate = row => [0, 1, 2].map(h => row[perm.indexOf(h)]);
  const other = {...obs, hub:perm[obs.hub], history:obs.history.map(b => ({...b, hub:perm[b.hub]})), forecast:obs.forecast.map(rotate)};
  const a = keepHubInputs(obs), b = keepHubInputs(other);
  const weights = hubFeatureNames.map((_, j) => .01 * Math.sin(j));
  const f = forecastKeepHub(a, weights), rotated = forecastKeepHub(b, weights);
  assert.equal(a.x[0].length, hubFeatureNames.length);
  for (let h = 0; h < 3; h++) {
    assert(Math.abs(rotated[perm[h]] - f[h]) < 1e-12);
    for (let j = 0; j < hubFeatureNames.length; j++) assert(Math.abs(b.x[perm[h]][j] - a.x[h][j]) < 1e-12);
  }
  for (let j = 0; j < hubFeatureNames.length; j++) assert(Math.abs(a.x.reduce((s, v) => s + v[j], 0)) < 1e-12);
  assert(f.every(v => v >= 0)); assert(Math.abs(f.reduce((s, v) => s + v, 0) - 1) < 1e-12);
});
test("the guard considers upside and downside and uses every fold for a conservative release", () => {
  const p = {parentVeto:true, parent211Id:"parent", alwaysId:"accept"};
  const r = {net:1, service:.2, harm:.4, protect:.1}, adverse = {...r, protect:.5};
  const s = {conservative:false, minNet:0, deliveryCredit:34, margin:.1};
  assert.equal(chooseVetoKeep(p, [r, adverse, r], s), "accept");
  assert.equal(chooseVetoKeep(p, [r, adverse, r], {...s, conservative:true}), "parent");
  assert.equal(chooseVetoKeep(p, [{...r, net:0, service:0}], s), "parent");
  assert.equal(chooseVetoKeep(p, [{...r, net:-7}], {...s, minNet:-6}), "parent");
  assert.equal(decideVetoKeep(p, null, {keepParent:true}), "parent");
});
test("public matched ablation preserves the same candidate actions and both service and credit outcome signs", () => {
  let found = 0;
  for (let seed = 291601; seed < 291805 && found < 2; seed++) {
    const week = closureFrames({seed, family:"eastbound", closure:{starts:[3], durations:[1]}});
    for (let i = 0; i < 9; i++) {
      const obs = {...week[8], positions:[Math.floor(i / 3), i % 3]}, menu = closureActions(obs);
      const p = vetoKeepProposal(closureFrame(obs), menu, weights);
      if (!p.parentVeto) {assert.equal(decideVetoKeep(p, null), p.parent211Id); continue;}
      found++;
      const priors = keepForecasts(p, null, {priorOnly:true});
      const [e] = keepAdvantages(p, priors, 1);
      assert(e.harm + e.protect <= 1 + 1e-12 && e.creditWin + e.creditLoss <= 1 + 1e-12);
      assert(e.exactHarm >= e.harm - 1e-12 && e.exactProtect >= e.protect - 1e-12);
      assert.equal(decideVetoKeep(p, {settings:{share:1, conservative:true, minNet:0, margin:0, deliveryCredit:34}}, {priorOnly:true}),
        chooseVetoKeep(p, [e, e, e], {conservative:true, minNet:0, margin:0, deliveryCredit:34}));
    }
  }
  assert(found > 0);
});
test("selection requires positive Friday service versus always, preserves equality against parent and exposes support", () => {
  assert.equal(settingsGrid().length, 72); assert.equal(config.families.length, 83); assert.equal(config.heldFamilies.length, 16);
  const group = () => ({undone:5, netParent:0, serviceParent:0});
  const c = {settings:{id:1}, undone:24, kept:24, netAlwaysLower:1, serviceAlwaysLower:0, netParentLower:1, serviceParentLower:0,
    groups:{unchanged:group(), turning:group()}};
  const emergency = {settings:{evidenceOnly:true}};
  assert.equal(selectCandidate([c], emergency).mode, "retention-first");
  assert.equal(selectCandidate([{...c, serviceAlwaysLower:.1}], emergency).mode, "joint");
  assert.equal(selectCandidate([{...c, netAlwaysLower:-1}], emergency).mode, "closest-active");
  assert.equal(selectCandidate([{...c, undone:23}], emergency).mode, "calibrated-evidence");
});
