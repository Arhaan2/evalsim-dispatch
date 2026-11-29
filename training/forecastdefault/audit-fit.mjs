import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makeVetoSavePolicy} from "../../docs/lib/vetosave-policy.js";
import {forecastComponents, forecastDefaultProposal, makeForecastDefaultPolicy} from "../../docs/lib/forecastdefault-policy.js";
import {collect, config, examples, weights} from "./fit.mjs";
import {visit} from "../vetosave/fit.mjs";
const forecast = makeVetoSavePolicy(weights.save73, weights, {active:true, priorOnly:true});

function checkWorld(model) {
  const tables = [{}, {}, {}, {}]; let reopened = 0, weeks = 0;
  visit(model.worldStart, config.worldCount, config.families, c => {
    weeks++;
    const sim = createClosureWeek(c);
    for (let t = 0; t < 8; t++) sim.step("W|W");
    const am = sim.observe();
    if (am.incident.status !== "reopened") return;
    reopened++;
    const hubs = am.history.map(x => x.hub).concat(am.hub), calls = am.forecast.map(x => x.indexOf(Math.max(...x)));
    sim.step("W|W");
    const outcome = sim.observe().hub;
    let accuracy = 0, changes = 0;
    for (let t = 0; t < 8; t++) accuracy += Number(calls[t] === hubs[t]);
    for (let t = 5; t <= 8; t++) changes += Number(hubs[t] !== hubs[t-1]);
    for (let h = 0; h < 3; h++) {
      const bits = [...[calls[9],hubs[8],calls[8],hubs[7],calls[7],hubs[6],calls[6]].map(v => Number(v === h)),
        ...[hubs[7] === hubs[8], calls[9] === calls[8], calls[7] === calls[9], accuracy >= 5, changes >= 2, Math.max(...am.forecast[9]) > .6].map(Number)];
      for (const [i, size] of [4, 7, 10, 13].entries()) {
        const key = parseInt(bits.slice(0,size).reverse().join(""), 2);
        const cell = tables[i][key] ??= [0, 0]; cell[0]++; cell[1] += Number(h === outcome);
      }
    }
  });
  assert.deepEqual({weeks, reopened, tables}, model.world);
}
const freshStats = () => ({n:0, matrix:Array.from({length:5}, () => Array(5).fill(0)), linear:Array(5).fill(0)});
function project(v) {
  let low = Math.min(...v) - 1, high = Math.max(...v);
  for (let k = 0; k < 60; k++) {
    const centre = (low + high) / 2, total = v.reduce((s, x) => s + Math.max(0, x - centre), 0);
    if (total > 1) low = centre; else high = centre;
  }
  return v.map(x => Math.max(0, x - (low + high) / 2));
}
function checkCalibration(model) {
  const train = collect(model.returnStart, config.returnCount, config.families, true);
  assert.deepEqual(train.summary, model.training);
  const banks = [0, 1, 2].map(() => ({fromVeto:freshStats(), fromTake:freshStats()}));
  for (const r of train.rows) {
    const v = forecastComponents(r.p, model.world.tables);
    for (const index of [0, 1 + r.fold]) {
      const s = banks[index][r.p.fromVeto ? "fromVeto" : "fromTake"];
      for (const [target, divisor, penalty] of [["service", 1, 1],["loss", 1, 2],["net", 34, 1],["gain", 1, 1]]) {
        const w = penalty * (r.natural ? 4 : 1), response = r.actual[target] / divisor; s.n += w;
        const xs = v.map(x => x[target] / divisor);
        for (let i = 0; i < 5; i++) {
          s.linear[i] += w * xs[i] * response;
          for (let j = 0; j < 5; j++) s.matrix[i][j] += w * xs[i] * xs[j];
        }
      }
    }
  }
  const heads = [model.full, ...model.folds]; let maxError = 0;
  for (const [i, bank] of banks.entries()) for (const name of ["fromVeto","fromTake"]) {
    const {matrix, linear, n} = bank[name], rate = n / (matrix.reduce((s, r, j) => s + r[j], 0) + n * .002);
    let mix = Array(5).fill(.2);
    for (let t = 0; t < 512; t++) {
      const g = matrix.map((row, j) => (row.reduce((s, a, k) => s + a * mix[k], 0) - linear[j]) / n + .002 * (mix[j] - .2));
      mix = project(mix.map((v, j) => v - rate * g[j]));
    }
    maxError = Math.max(maxError, ...mix.map((v,j) => Math.abs(v - heads[i][name][j])));
  }
  assert(maxError < 3e-8, "mixture differs from independent constrained optimization");
  return maxError;
}
function play(c, policy) {
  const sim = createClosureWeek(c); let am, menu, id;
  while (!sim.done) {
    const obs = sim.observe(), actions = sim.legalActions(), actionId = policy(obs, actions);
    if (obs.epoch === 8) {am = obs; menu = actions; id = actionId;}
    sim.step(actionId);
  }
  return {am, menu, id, ledger:sim.ledger};
}
function checkPolicies(model) {
  const arms = [{}, {priorOnly:true}, {diagnostic:true}, {diagnostic:true,priorOnly:true}, {alwaysChallenge:true}].map(opts => makeForecastDefaultPolicy(model, weights, opts));
  let weeks = 0, opportunities = 0;
  const changes = arms.map(() => 0);
  for (const [base, names] of [[model.screenStart, config.screen], [model.confirmStart, config.confirm]]) {
    for (const [j, family] of names.entries()) for (let i = 0; i < 512; i++) {
      const c = {family, seed:base + j * config.selectCount + i, closure:{starts:config.starts, durations:config.durations}};
      const b = play(c, forecast), p = forecastDefaultProposal(closureFrame(b.am), b.menu, weights);
      assert.equal(p.forecastId, b.id); weeks++;
      if (!p.eligible) {
        for (const arm of arms) assert.equal(arm(b.am,b.menu), b.id);
        continue;
      }
      opportunities++;
      const challenger = play(c, arms[4]); assert.equal(challenger.id, p.otherId);
      const {rows:[r]} = examples(c, false), service = challenger.ledger.served - b.ledger.served, net = challenger.ledger.net - b.ledger.net;
      assert.deepEqual(r.actual, {service, net, gain:Number(service>0), loss:Number(service<0)});
      for (const [k, arm] of arms.entries()) {
        const out = k === 4 ? challenger : play(c,arm), flip = out.id !== b.id;
        assert.equal(out.id, flip ? challenger.id : b.id);
        assert.deepEqual(out.ledger, flip ? challenger.ledger : b.ledger); changes[k] += Number(flip);
      }
    }
  }
  assert(opportunities > 0); assert.equal(changes[4], opportunities);
  return {weeks, opportunities, changes};
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/forecastdefault/fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  checkWorld(model);
  return {seed, auditedWorldWeeks:model.world.weeks, calibrationError:checkCalibration(model), ...checkPolicies(model)};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  for (const s of arg === undefined ? config.seeds : [Number(arg)]) console.log(JSON.stringify(auditFit(s)));
}
