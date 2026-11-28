import assert from "node:assert/strict";
import test from "node:test";
import {fleetPairIndex, fleetWeekBoardScenarios} from "../docs/lib/fleetweek.js";
import {bestFleetAction} from "../docs/lib/fleetweek-planner.js";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../docs/lib/preposition-policy.js";
import {chooseFridayReturn, decideFridayReturn, fridayReturnProposal, learnedBeliefs,
  publicReturnInputs, returnActionValues, terminalByHub} from "../docs/lib/fridayreturn-policy.js";
import {emptyBeliefs, learnTransition, lowerMean, selectCandidate, weights} from "../training/fridayreturn/fit.mjs";

const week = duration => closureFrames({seed:225161, family:"eastbound", closure:{starts:[7], durations:[duration]}});
const incumbent = makePrepositionPolicy(weights.preposition101, weights);

test("every terminal board, truck ordering and repair status uses exactly frozen fit 101's final action", () => {
  const template = week(5)[9];
  for (const depot of [null, 0, 1, 2]) for (let i = 0; i < 9; i++) {
    const positions = [Math.floor(i / 3), i % 3], expected = [0, 1, 2].map(() => ({net:0, service:0}));
    for (const board of fleetWeekBoardScenarios(9)) {
      const incident = {...template.incident, status:depot === null ? "reopened" : "closed", depot:depot ?? 0};
      const obs = {...template, positions, ...board, incident}, menu = closureActions(obs);
      const exact = incumbent(obs, menu);
      assert.equal(bestFleetAction(menu, null), exact);
      const choice = menu.find(a => a.id === exact);
      expected[board.hub].service += board.weight * choice.served;
      expected[board.hub].net += board.weight * choice.net;
    }
    assert.deepEqual(expected, terminalByHub(depot)[i]);
  }
});

test("the zero-blend net continuation equals the closure planner for every Friday morning action", () => {
  for (const duration of [1, 3, 5]) for (let i = 0; i < 9; i++) {
    const obs = {...week(duration)[8], positions:[Math.floor(i / 3), i % 3]}, menu = closureActions(obs);
    const frame = closureFrame(obs), p = fridayReturnProposal(frame, menu, weights);
    const values = returnActionValues(p, {hub:[1, 0, 0], closed:1}, 0);
    for (const [j, a] of menu.entries()) {
      assert.equal(values[j].id, a.id);
      assert(Math.abs(values[j].net - (a.net + frame.base[fleetPairIndex(a.positions)])) < 1e-10);
    }
    const settings = {blend:1, serviceCredit:10, hurdle:.5};
    assert.equal(decideFridayReturn(p, {settings}, {plannerBeliefs:true}), chooseFridayReturn(p.defaultId, values, settings));
    assert.equal(decideFridayReturn(p, {settings}, {alwaysDefault:true}), p.defaultId);
  }
});

test("observed history determines beliefs; identical published updates hide the unrevealed PM repair outcome", () => {
  const a = week(3)[8], b = week(5)[8];
  const identical = {...b, incident:a.incident};
  assert.deepEqual(publicReturnInputs(a), publicReturnInputs(identical));
  const inputs = publicReturnInputs(a), model = emptyBeliefs();
  assert.deepEqual(learnedBeliefs(inputs, model), {hub:inputs.hubPrior, closed:inputs.closedPrior});
  const sample = week(5)[9];
  for (let i = 0; i < 50; i++) learnTransition(model, a, sample);
  const fitted = learnedBeliefs(inputs, model);
  assert(fitted.hub[sample.hub] > inputs.hubPrior[sample.hub]); assert(fitted.closed >= inputs.closedPrior);
  assert(Math.abs(fitted.hub.reduce((s, p) => s + p, 0) - 1) < 1e-12);
});

test("clean weeks and all boards except Friday morning stay on the exact frozen dispatcher", () => {
  const tape = closureFrames({seed:11321, family:"eastbound", closure:null});
  for (const obs of [...tape, ...week(4).filter(o => o.epoch !== 8)]) {
    const menu = closureActions(obs), p = fridayReturnProposal(closureFrame(obs), menu, weights);
    assert.equal(p.eligible, false);
    assert.equal(decideFridayReturn(p, null), incumbent(obs, menu));
  }
});

test("each alternative must pass the net hurdle and strictly improve utility, ties preserve menu order", () => {
  const values = [{id:"loss", net:9, service:1}, {id:"base", net:10, service:0},
    {id:"first", net:10.5, service:0}, {id:"second", net:10.5, service:0}];
  assert.equal(chooseFridayReturn("base", values, {hurdle:.5, serviceCredit:100}), "first");
  assert.equal(chooseFridayReturn("base", values, {hurdle:1, serviceCredit:100}), "base");
  assert.equal(chooseFridayReturn("second", values, {hurdle:0, serviceCredit:0}), "second");
});

test("selection requires both paired lower bounds and ranks true feasible options deterministically", () => {
  const option = (id, serviceLower, netLower) => ({settings:{id}, changed:4, service:5, serviceLower, netLower});
  assert.equal(selectCandidate([option(0, 2, -.01), option(1, -1, 3)]).mode, "always-default");
  assert.equal(selectCandidate([option(0, .9, 3), option(1, 1, 1), option(2, 1, 2), option(3, 1, 2)]).settings.id, 2);
  assert.equal(lowerMean(5, 5, 5), 1);
  assert(Math.abs(lowerMean(0, 2, 2) + 1.645) < 1e-12);
});
