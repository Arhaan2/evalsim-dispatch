import assert from "node:assert/strict";
import test from "node:test";
import {fleetWeekBoardScenarios} from "../docs/lib/fleetweek.js";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../docs/lib/preposition-policy.js";
import {chooseFridayService, creditResidual, decideFridayService, fridayServiceFeatures, fridayServiceProposal,
  serviceProfile} from "../docs/lib/fridayservice-policy.js";
import {fitCredit} from "../training/fridayservice/credit.mjs";
import {selectCandidate, settingsGrid, weights} from "../training/fridayservice/fit.mjs";

test("every structural screen matches exact frozen terminal actions across all possible Friday boards", () => {
  const obs = closureFrames({seed:12039, family:"eastbound", closure:{starts:[3], durations:[1]}})[9];
  const frozen = makePrepositionPolicy(weights.preposition101, weights);
  const pairs = Array.from({length:9}, (_, i) => [Math.floor(i / 3), i % 3]), boards = fleetWeekBoardScenarios(9);
  const delivered = pairs.map(positions => boards.map(b => {
    const frame = {...obs, hub:b.hub, positions, orders:b.orders}, menu = closureActions(frame);
    return menu.find(a => a.id === frozen(frame, menu)).served;
  }));
  for (const [i, from] of pairs.entries()) for (const [j, to] of pairs.entries()) for (const amDelta of [-1, 0, 1]) {
    const a = {positions:from, net:9, served:Number(amDelta < 0)}, v = {positions:to, net:17, served:Number(amDelta > 0)};
    const p = serviceProfile(a, v), changes = boards.map((_, k) => amDelta + delivered[j][k] - delivered[i][k]);
    const counts = [0, 0, 0];
    boards.forEach((b, k) => {counts[b.hub] += Math.round(b.weight * 400) * changes[k];});
    const eachHub = counts.every(n => n >= 0);
    assert.deepEqual(p.screens, {equal:changes.every(d => d === 0), pointwise:changes.every(d => d >= 0),
      eachHub, eachHubProtectAM:eachHub && amDelta >= 0});
  }
});
test("a veto needs a real offer, admissible service and strictly positive margin over the hurdle", () => {
  const p = {disagreement:true, defaultId:"veto", alwaysId:"take", priorCredit:1, screens:{equal:true, eachHub:false}},
    settings = {screen:"equal", hurdle:2, share:.5};
  assert.equal(chooseFridayService(p, 2, settings), "take");
  assert.equal(chooseFridayService(p, 4, settings), "veto");
  assert.equal(chooseFridayService(p, 4, settings, {priorOnly:true}), "take");
  assert.equal(chooseFridayService(p, -10, settings, {structureOnly:true}), "veto");
  assert.equal(chooseFridayService(p, 5, {...settings, screen:"eachHub"}, {structureOnly:true}), "take");
  assert.equal(chooseFridayService(p, 4, {...settings, alwaysAccept:true}, {structureOnly:true}), "take");
});
test("clean and closed boards stay with positioning101; taking all reproduces the reopened challenger", () => {
  let offers = 0;
  for (let seed = 225161; seed < 225185; seed++) {
    const c = {seed, family:"eastbound", closure:{starts:[7], durations:[1]}}, tape = closureFrames(c);
    const closed = closureFrames({...c, closure:{starts:[7], durations:[5]}})[8];
    for (const obs of [tape[7], closed, tape[9]]) {
      const p = fridayServiceProposal(closureFrame(obs), closureActions(obs), weights);
      assert.equal(decideFridayService(p, null), p.fit101Id); assert.equal(p.screens, null);
    }
    for (let i = 0; i < 9; i++) {
      const obs = {...tape[8], positions:[Math.floor(i / 3), i % 3]}, menu = closureActions(obs);
      const p = fridayServiceProposal(closureFrame(obs), menu, weights);
      assert.equal(decideFridayService(p, null, {alwaysAccept:true}), p.return73Id);
      if (p.disagreement) {offers++; assert.equal(p.x.length, fridayServiceFeatures.length); assert(p.x.every(Number.isFinite));}
    }
  }
  assert(offers > 0);
});
test("paired learning fits only the credit residual above the frozen estimate", () => {
  const rows = Array.from({length:160}, (_, i) => ({p:{x:[i], priorCredit:10}, net:i < 80 ? 2 : 18}));
  const settings = {rounds:12, rate:.2, bins:16, depth:2, minLeaf:8, l2:2};
  const credit = fitCredit(rows, settings);
  assert(creditResidual([12], {credit}) < -6);
  assert(creditResidual([145], {credit}) > 6);
  assert.deepEqual(credit, fitCredit(rows, settings));
});
test("exact equality of service qualifies, but neither negative credit confidence nor a failing synthetic stratum does", () => {
  assert.equal(settingsGrid().length, 32);
  const c = (id, netLower, subgroupService) => ({settings:{id}, vetoed:1, serviceLower:0, netLower,
    groups:{unchanged:{net:1, service:subgroupService}, turning:{net:0, service:0}}});
  assert.equal(selectCandidate([c(0, 0, 0), c(1, 1, -1)]).mode, "always-accept");
  assert.equal(selectCandidate([c(0, 1, 0), c(1, 2, 0), c(2, 2, 0)]).settings.id, 1);
});
