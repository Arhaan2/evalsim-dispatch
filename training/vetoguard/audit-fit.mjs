import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {contextNames} from "../../docs/lib/reopenswitch-policy.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {makeVetoGuardPolicy, vetoTargets} from "../../docs/lib/vetoguard-policy.js";
import {collect, config, vetoExamples, weights} from "./fit.mjs";

const incumbent = makePrepositionPolicy(weights.preposition101, weights);
const offer = makeFridayReturnPolicy(weights.return73, weights);
const old = makeAggregateFridayPolicy(weights.parent211, weights);
function fullWeek(c, friday) {
  const sim = createClosureWeek(c), contracts = [];
  let am;
  while (!sim.done) {
    const obs = sim.observe(), active = obs.epoch === 8 && obs.incident.status === "reopened";
    const id = (active ? friday : incumbent)(obs, sim.legalActions());
    const {action} = sim.step(id);
    if (obs.epoch >= 8) contracts.push(action.served);
    if (obs.epoch === 8) am = id;
  }
  return {am, contracts, ledger:sim.ledger};
}
function normalError(rows, model) {
  const n = contextNames.length, derivative = model.coefficients.map(() => 0);
  let weight = 0;
  for (const {p, label, weight:w, natural} of rows) {
    assert.equal(w, natural ? 4 : 1);
    const mass = [...p.prior];
    for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) {
      const correction = p.x[j] * model.coefficients[k * n + j];
      mass[k] += correction; mass[2] -= correction;
    }
    for (const key of vetoTargets) {
      const scale = key === "net" ? 34 : 1;
      const err = (mass.reduce((s, value, i) => s + value * p.outcomes[i][key], 0) - label[key]) / (scale * scale);
      for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) {
        derivative[k * n + j] += w * err * p.x[j] * (p.outcomes[k][key] - p.outcomes[2][key]);
      }
      weight += w;
    }
  }
  const max = Math.max(...derivative.map((v, i) => Math.abs(v / weight + model.ridge * model.coefficients[i])));
  assert(max < 1e-6, "Weighted ridge optimum exceeds stored coefficient precision");
  return max;
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/vetoguard/fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  const fit = collect(model.trainStart, config.fitCount, true);
  assert.deepEqual(fit.summary, model.training);
  const error = normalError(fit.rows, model), policy = makeVetoGuardPolicy(model, weights);
  let weeks = 0, vetoes = 0, suppressed = 0;
  for (const [start, count] of [[model.trainStart, config.fitCount], [model.selectionStart, config.selectionCount]]) {
    for (const [j, family] of config.families.entries()) for (let i = 0; i < 512; i++) {
      const c = {family, seed:start + j * count + i, closure:{starts:config.starts, durations:config.durations}};
      const parent = fullWeek(c, old), accept = fullWeek(c, offer), current = fullWeek(c, policy);
      const [row] = vetoExamples(c, false).rows;
      assert.equal(Boolean(row), parent.am !== accept.am);
      if (row) {
        const service = accept.ledger.served - parent.ledger.served;
        assert.deepEqual(row.actual, {net:accept.ledger.net - parent.ledger.net, service, risk:Number(service > 0),
          anyRisk:Number(accept.contracts.some((s, t) => s > parent.contracts[t]))});
        assert.equal(row.p.parent211Id, parent.am); assert.equal(row.p.alwaysId, accept.am); vetoes++;
      }
      const chosen = current.am === parent.am ? parent : accept;
      assert.equal(current.am, chosen.am); assert.deepEqual(current.ledger, chosen.ledger);
      suppressed += Number(current.am !== parent.am); weeks++;
    }
  }
  return {seed, trainingRows:fit.rows.length, normalError:error, sampledWeeks:weeks, naturalVetoes:vetoes, suppressed};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(auditFit(seed));
}
