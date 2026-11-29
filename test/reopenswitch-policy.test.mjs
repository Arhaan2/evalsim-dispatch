import assert from "node:assert/strict";
import test from "node:test";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {decideFridayReturn, fridayReturnProposal} from "../docs/lib/fridayreturn-policy.js";
import {chooseReopenSwitch, contextNames, decideReopenSwitch, fittedOdds, projectOdds, reopenSwitchProposal,
  switchEstimates} from "../docs/lib/reopenswitch-policy.js";
import {fitCoefficients, regressionRow, selectCandidate, settingsGrid, weights} from "../training/reopenswitch/fit.mjs";

test("Friday switch proposals exactly match the frozen pair and require a public reopening", () => {
  let changed = 0;
  for (let seed = 225161; seed < 225185; seed++) {
    const c = {seed, family:"eastbound", closure:{starts:[7], durations:[1]}}, tape = closureFrames(c);
    const closed = closureFrames({...c, closure:{starts:[7], durations:[5]}});
    const clear = closureFrames({...c, closure:null});
    for (const obs of [tape[6], closed[8], clear[8], tape[9]]) {
      const p = reopenSwitchProposal(closureFrame(obs), closureActions(obs), weights);
      assert(!p.eligible && !p.disagreement); assert.equal(decideReopenSwitch(p, null), p.defaultId);
    }
    for (let i = 0; i < 9; i++) {
      const obs = {...tape[8], positions:[Math.floor(i / 3), i % 3]}, frame = closureFrame(obs), menu = closureActions(obs);
      const p = reopenSwitchProposal(frame, menu, weights), parent = fridayReturnProposal(frame, menu, weights);
      assert.equal(p.challengerId, decideFridayReturn(parent, weights.return73)); assert.equal(p.defaultId, parent.defaultId);
      assert.equal(decideReopenSwitch(p, null, {alwaysAccept:true}), p.challengerId);
      assert.equal(decideReopenSwitch(p, null, {alwaysDefault:true}), p.defaultId);
      if (p.disagreement) {changed++; assert.equal(p.x.length, contextNames.length);assert(p.x.every(Number.isFinite));}
    }
  }
  assert(changed > 0);
});
test("mass projection preserves ordering and sums to one at the boundary", () => {
  assert.deepEqual(projectOdds([1.25, .25, -.5]), [1, 0, 0]);
  const adjusted = projectOdds([-.2, .6, .6]); assert.deepEqual(adjusted, [0, .5, .5]);
  assert.deepEqual(projectOdds([.5, .25, .25]), [.5, .25, .25]);
});
test("only strictly profitable switches may pass, allowing inclusive predicted service and immediate-service protection", () => {
  const p = {defaultId:"A", challengerId:"B", immediate:{service:-1}}, settings = {netHurdle:1, minService:.025, protectAM:false};
  assert.equal(chooseReopenSwitch(p, {net:1, service:1}, settings), "A");
  assert.equal(chooseReopenSwitch(p, {net:2, service:.024}, settings), "A");
  assert.equal(chooseReopenSwitch(p, {net:2, service:.025}, settings), "B");
  assert.equal(chooseReopenSwitch(p, {net:2, service:.025}, {...settings, protectAM:true}), "A");
});
test("joint regression learns a reward-relevant mass correction with no terminal hub labels", () => {
  const p = {x:[1,...Array(contextNames.length - 1).fill(0)], prior:[.25, .25, .5],
    immediate:{net:3, service:0}, terminal:{net:[34, 0, 0], service:[0, 1, 0]}};
  const rows = Array.from({length:200}, () => ({p, net:3 + 34 * .6, service:.3}));
  assert.equal(regressionRow(rows[0], "net").x[0], 1);
  assert.equal(regressionRow(rows[0], "service").x[contextNames.length], 1);
  const mass = fittedOdds(p, {coefficients:fitCoefficients(rows)}), prediction = switchEstimates(p, mass, 1);
  assert(Math.abs(mass[0] - .6) < .01 && Math.abs(mass[1] - .3) < .01);
  assert(Math.abs(prediction.net - rows[0].net) < .2);
});
test("selection protects both synthetic ending strata, retaining the published exact fallback", () => {
  assert.equal(settingsGrid().length, 48);
  const candidate = (id, netLower, stableNet) => ({settings:{id}, changed:3, netLower, serviceLower:.01, service:1,
    groups:{unchanged:{net:stableNet, service:0}, turning:{net:1, service:1}}});
  assert.equal(selectCandidate([candidate(0, .4, -1), candidate(1, .1, 1)]).settings.id, 1);
  assert.equal(selectCandidate([candidate(0, -.2, 1), candidate(1, .5, -4)]).mode, "always-default");
});
