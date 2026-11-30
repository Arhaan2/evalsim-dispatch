import assert from "node:assert/strict";
import test from "node:test";
import { recordFreightStep } from "../docs/lib/decision-replay.js";
import { fleetEvidence } from "../docs/lib/fleet-replay.js";
import { WAITCOST_SUITE as suite, WAITCOST_PATTERNS as patterns, createWaitcost, observeWaitcost, stepWaitcost, verifyWaitcost } from "../docs/lib/waitcost.js";
import { pairedDesk } from "../docs/lib/paired-desk.js";
import { createFleetWeek, FLEET_FAMILIES } from "../docs/lib/fleetweek.js";

const world = {observe:observeWaitcost, step:stepWaitcost, verify:verifyWaitcost};
test("the linked six-decision prefix shows only signed information and reconciles the purchased survey", () => {
  const {picker} = pairedDesk({suite, patterns, extraSplits:["validation", "retention", "archive"]});
  const seed = 19300881, family = picker.decode("8", seed);
  const state = createWaitcost({seed, family, priceCents:5}), frames = [];
  for (const action of ["pass","pass","accept","pass","pass"]) recordFreightStep(world, state, action, frames);
  assert.ok(frames.every(frame => frame.ok && !frame.change.includes("of 6 high")));
  const skipped = structuredClone(state), alternate = [];
  recordFreightStep(world, state, "buy", frames);
  recordFreightStep(world, skipped, "skip", alternate);
  assert.match(frames[5].change, /5 of 6 high.+24 → 23.95/);
  assert.match(frames[5].check, /survey fee of 0.05/);
  assert.match(alternate[0].change, /24 → 24/);
  assert.doesNotMatch(alternate[0].change, /of 6 high/);
  assert.ok(frames[5].ok && alternate[0].ok);
  state.loads[0].revenue += 1;
  recordFreightStep(world, state, "pass", frames);
  assert.equal(frames[6].ok, false);
  assert.match(frames[6].check,/mismatch/i);
});
test("the fleet replay tests the cumulative freight equation independently of the displayed total", () => {
  const shift = createFleetWeek({family:FLEET_FAMILIES.test[0], seed:42});
  const observation = shift.observe();
  const {action, ledger} = shift.step(shift.legalActions()[0].id);
  assert.equal(fleetEvidence({observation, action, ledger}).ok, true);
  assert.equal(fleetEvidence({observation, action, ledger:{...ledger, net:ledger.net + 1}}).ok, false);
});
