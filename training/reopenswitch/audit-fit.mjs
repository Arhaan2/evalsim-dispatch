// Independently check the trained ridge normal equations and compare sampled
// paired return labels to complete trajectories using the public policy API.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {decideReopenSwitch, makeReopenSwitchPolicy} from "../../docs/lib/reopenswitch-policy.js";
import {config, pairedWeek, visit, weights} from "./fit.mjs";
const frozen = makePrepositionPolicy(weights.preposition101, weights);
const proposal = makeFridayReturnPolicy(weights.return73, weights);

function independentWeek(c, behavior) {
  const world = createClosureWeek(c);
  let am, reopened;
  while (!world.done) {
    const obs = world.observe(), menu = world.legalActions();
    const eligible = obs.epoch === 8 && obs.incident.status === "reopened";
    const id = eligible ? behavior(obs, menu) : frozen(obs, menu);
    if (obs.epoch === 8) {am = id; reopened = eligible;}
    world.step(id);
  }
  return {am, reopened, ledger:world.ledger};
}
function updateGradient(gradient, row, model) {
  const p = row.p, dimensions = p.x.length;
  const mass = [...p.prior];
  // Evaluate the unconstrained quadratic training prediction. The probability
  // projection belongs to action selection, after the return fit.
  for (let k = 0; k < 2; k++) for (let j = 0; j < dimensions; j++) {
    const amount = p.x[j] * model.coefficients[k * dimensions + j];
    mass[k] += amount;
    mass[2] -= amount;
  }
  for (const label of ["net", "service"]) {
    const scale = label === "net" ? 34 : 1, pm = p.terminal[label];
    const prediction = p.immediate[label] + pm.reduce((s, value, k) => s + value * mass[k], 0);
    const residual = (prediction - row[label]) / (scale * scale);
    for (let k = 0; k < 2; k++) for (let j = 0; j < dimensions; j++) {
      gradient[k * dimensions + j] += residual * (pm[k] - pm[2]) * p.x[j];
    }
  }
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/reopenswitch/fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  const gradient = model.coefficients.map(() => 0);
  let weeks = 0, rows = 0;
  visit(model.trainStart, config.fitCount, c => {
    const row = pairedWeek(c);
    if (row.p) {updateGradient(gradient, row, model); rows++;}
    weeks++;
  });
  assert.equal(rows, model.training.disagreements); assert.equal(weeks, model.training.weeks);
  const normalError = Math.max(...gradient.map((g, i) => Math.abs(g / (2 * rows) + model.ridge * model.coefficients[i])));
  assert(normalError < 1e-6, "Ridge gradient exceeds coefficient rounding tolerance");
  let sampledWeeks = 0, sampledPairs = 0, sampledSwitches = 0;
  const policy = makeReopenSwitchPolicy(model, weights);
  for (const [start, size] of [[model.trainStart, config.fitCount], [model.selectionStart, config.selectionCount]]) {
    for (const [j, family] of config.families.entries()) for (let i = 0; i < 128; i++) {
      const c = {seed:start + j * size + i, family, closure:{starts:config.starts, durations:config.durations}};
      const a = independentWeek(c, frozen), b = independentWeek(c, proposal), actual = independentWeek(c, policy);
      const row = pairedWeek(c);
      assert.equal(row.reopened, a.reopened);
      assert.equal(Boolean(row.p), a.am !== b.am);
      if (row.p) {
        assert.equal(row.p.defaultId, a.am); assert.equal(row.p.challengerId, b.am);
        assert.equal(row.net, b.ledger.net - a.ledger.net); assert.equal(row.service, b.ledger.served - a.ledger.served);
        assert.equal(actual.am, decideReopenSwitch(row.p, model));
        assert.deepEqual(actual.ledger, actual.am === b.am ? b.ledger : a.ledger);
        sampledPairs++;
      } else assert.deepEqual(actual.ledger, a.ledger);
      sampledSwitches += Number(actual.am !== a.am);
      sampledWeeks++;
    }
  }
  return {seed, weeks, trainingPairs:rows, normalError, sampledWeeks, sampledPairs, sampledSwitches};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(auditFit(seed));
}
