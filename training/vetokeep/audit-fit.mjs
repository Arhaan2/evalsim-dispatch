import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {keepHubInputs, makeVetoKeepPolicy} from "../../docs/lib/vetokeep-policy.js";
import {config, naturalWeek, visit, weights} from "./fit.mjs";
const incumbent = makePrepositionPolicy(weights.preposition101, weights);
const accept = makeFridayReturnPolicy(weights.return73, weights);
const parent = makeAggregateFridayPolicy(weights.parent211, weights);

function verifyGradients(model) {
  const heads = [model.full, ...model.folds], n = [0, 0, 0], derivative = heads.map(head => head.map(() => 0));
  visit(model.trainStart, config.fitCount, config.families, (c, familyIndex) => {
    const sim = createClosureWeek(c);
    for (let t = 0; t < 8; t++) sim.step("W|W");
    const am = sim.observe();
    if (am.incident.status !== "reopened") return;
    const input = keepHubInputs(am);
    sim.step("W|W");
    const actual = sim.observe().hub;
    for (const i of [0, 1 + Math.floor(familyIndex / 2) % 2]) {
      for (let h = 0; h < 3; h++) {
        const x = input.x[h], coefficients = heads[i];
        // The objective is the unprojected linear residual fit. Only the
        // deployable forecast is clipped to the unit simplex.
        const residual = x.reduce((s, v, j) => s + v * coefficients[j], input.prior[h]) - Number(actual === h);
        for (let j = 0; j < x.length; j++) derivative[i][j] += residual * x[j];
        n[i]++;
      }
    }
  });
  assert.deepEqual(n.map(v => v / 3), [model.training.reopened, ...model.training.foldWeeks]);
  const errors = derivative.map((g, i) => Math.max(...g.map((v, j) => Math.abs(v / n[i] + model.ridge * heads[i][j]))));
  assert(errors.every(err => err < 1e-7), "Hub ridge gradient exceeds coefficient rounding tolerance");
  return errors;
}
function full(c, policy) {
  const sim = createClosureWeek(c); let am;
  while (!sim.done) {
    const obs = sim.observe(), active = obs.epoch === 8 && obs.incident.status === "reopened";
    const id = (active ? policy : incumbent)(obs, sim.legalActions());
    if (obs.epoch === 8) am = id;
    sim.step(id);
  }
  return {am, ledger:sim.ledger};
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/vetokeep/fit-" + seed + ".json", import.meta.url)));
  assert.equal(seed, model.seed);
  const normalErrors = verifyGradients(model);
  const current = makeVetoKeepPolicy(model, weights), prior = makeVetoKeepPolicy(model, weights, {priorOnly:true});
  let weeks = 0, parentVetoes = 0, changed = 0, priorChanged = 0;
  for (const [start, count, families, sample] of [[model.calibrationStart, config.calibrationCount, config.families, 256],
    [model.selectionStart, config.selectionCount, config.heldFamilies, 512]]) {
    for (const [j, family] of families.entries()) for (let i = 0; i < sample; i++) {
      const c = {family, seed:start + j * count + i, closure:{starts:config.starts, durations:config.durations}};
      const b = full(c, accept), a = full(c, parent), policy = full(c, current), matched = full(c, prior), row = naturalWeek(c);
      const opportunity = a.am !== b.am;
      assert.equal(Boolean(row?.p), opportunity);
      if (opportunity) {
        assert.equal(row.net, b.ledger.net - a.ledger.net); assert.equal(row.service, b.ledger.served - a.ledger.served);
        assert.equal(row.harm, Number(row.service > 0)); assert.equal(row.protect, Number(row.service < 0));
        parentVetoes++;
      }
      for (const result of [policy, matched]) {
        const baseline = result.am === a.am ? a : b;
        assert.equal(result.am, baseline.am); assert.deepEqual(result.ledger, baseline.ledger);
      }
      changed += Number(policy.am !== a.am); priorChanged += Number(matched.am !== a.am); weeks++;
    }
  }
  return {seed, reopened:model.training.reopened, normalErrors, weeks, parentVetoes, changed, priorChanged};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(JSON.stringify(auditFit(seed)));
}
