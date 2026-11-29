import assert from "node:assert/strict";
import test from "node:test";
import {fleetWeekBoardScenarios} from "../docs/lib/fleetweek.js";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../docs/lib/preposition-policy.js";
import {contextNames} from "../docs/lib/reopenswitch-policy.js";
import {chooseVetoGuard, decideVetoGuard, mixVetoEstimates, vetoGuardOdds, vetoGuardProposal, vetoOutcomes} from "../docs/lib/vetoguard-policy.js";
import {fitCorrection, selectCandidate, settingsGrid, weights} from "../training/vetoguard/fit.mjs";
test("all paired credit, weekly-delivery and two distinct risk targets agree with actual frozen terminal dispatches", () => {
  const template = closureFrames({seed:82771, family:"eastbound", closure:{starts:[3], durations:[1]}})[9];
  const frozen = makePrepositionPolicy(weights.preposition101, weights), boards = fleetWeekBoardScenarios(9);
  const positions = Array.from({length:9}, (_, i) => [Math.floor(i / 3), i % 3]);
  const tails = positions.map(pair => boards.map(b => {
    const obs = {...template, hub:b.hub, orders:b.orders, positions:pair}, menu = closureActions(obs);
    const id = frozen(obs, menu);
    return menu.find(a => a.id === id);
  }));
  let sawSwap = false;
  for (const [i, from] of positions.entries()) for (const [j, to] of positions.entries()) for (const d of [-1, 0, 1]) {
    const accept = {positions:from, net:1, served:Number(d > 0)}, veto = {positions:to, net:8, served:Number(d < 0)};
    const rank = [2, 0, 1], profile = vetoOutcomes(accept, veto, rank);
    for (const [k, h] of rank.entries()) {
      const expected = {net:0, service:0, risk:0, anyRisk:0};
      for (const [b, board] of boards.entries()) if (board.hub === h) {
        const a = tails[i][b], v = tails[j][b], service = d + a.served - v.served, w = board.weight;
        expected.net += w * (-7 + a.net - v.net); expected.service += w * service;
        expected.risk += w * Number(service > 0); expected.anyRisk += w * Number(d > 0 || a.served > v.served);
      }
      for (const name of Object.keys(expected)) assert(Math.abs(profile[k][name] - expected[name]) < 1e-10);
      if (expected.anyRisk > expected.risk + .01) sawSwap = true;
    }
  }
  assert(sawSwap);
});
test("outside parent vetoes the dispatcher cannot move; on a veto risk and utility gates use correct strictness", () => {
  const obs = closureFrames({seed:82772, family:"eastbound", closure:null})[8];
  const noVeto = vetoGuardProposal(closureFrame(obs), closureActions(obs), weights);
  assert(!noVeto.parentVeto); assert.equal(decideVetoGuard(noVeto, null), noVeto.parent211Id);
  const p = {parentVeto:true, alwaysId:"undo", parent211Id:"keep"};
  const settings = {riskFloor:.2, serviceCredit:34, hurdle:5};
  assert.equal(chooseVetoGuard(p, {net:5, service:0, risk:.2}, settings), "keep");
  assert.equal(chooseVetoGuard(p, {net:5, service:.025, risk:.2}, settings), "undo");
  assert.equal(chooseVetoGuard(p, {net:99, service:-.01, risk:.5}, settings), "keep");
  assert.equal(chooseVetoGuard(p, {net:99, service:1, risk:.19}, settings), "keep");
  assert.equal(chooseVetoGuard(p, {risk:.2}, {...settings, riskOnly:true}), "undo");
});
test("four conditional paired outcomes teach a joint return correction with auditable natural weights", () => {
  const p = {x:[1, ...Array(contextNames.length - 1).fill(0)], prior:[.4, .3, .3],
    outcomes:[{net:34, service:1, risk:1, anyRisk:1}, {net:4, service:0, risk:0, anyRisk:1}, {net:0, service:0, risk:0, anyRisk:0}]};
  const rows = [0, 1, 2].map((i) => ({p, label:p.outcomes[i], weight:i === 0 ? 4 : 1}));
  const odds = vetoGuardOdds(p, {coefficients:fitCorrection(rows)});
  assert(Math.abs(odds.reduce((s, n) => s + n, 0) - 1) < 1e-12);
  assert(odds[0] > .6); assert(mixVetoEstimates(p, odds, 1).risk > .6);
});
test("selector demands active supported behavior and ranks preregistered fallback tiers", () => {
  assert.equal(settingsGrid().length, 60);
  const g = () => ({suppressed:4, net:1, service:0});
  const c = (id, netLower, serviceLower) => ({settings:{id}, suppressed:25, kept:90, serviceVsParent:3, netLower, serviceLower,
    groups:{established:g(), unchanged:g(), turning:g()}});
  const a = c(1, 1, -4), b = c(2, 2, -3), emergency = {settings:{riskOnly:true}};
  assert.equal(selectCandidate([a, b], emergency).mode, "earnings-first");
  assert.equal(selectCandidate([a, b], emergency).settings.id, 2);
  assert.equal(selectCandidate([c(3, -1, .5)], emergency).mode, "closest-active");
  assert.equal(selectCandidate([c(3, 1, 0)], emergency).mode, "joint");
  a.suppressed = 23; b.groups.unchanged.suppressed = 2;
  assert.equal(selectCandidate([a, b], emergency).mode, "training-risk-quartile");
});
