import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {fleetWeekBoardScenarios} from "../../docs/lib/fleetweek.js";
import {closureActions, createClosureWeek} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {makeVetoKeepPolicy} from "../../docs/lib/vetokeep-policy.js";
import {makeVetoSavePolicy, vetoSaveProposal} from "../../docs/lib/vetosave-policy.js";
import {collect, config, saveExamples, weights} from "./fit.mjs";

const take = makeFridayReturnPolicy(weights.return73, weights);
const parent = makeAggregateFridayPolicy(weights.parent211, weights);
const guard = makeVetoKeepPolicy(weights.keep73, weights);

// Differentiate the unprojected weighted objective directly. This does not
// call the trainer's sufficient-statistics, factorization or prediction code.
function checkGradient(model) {
  const train = collect(model.trainStart, config.fitCount, config.families, true);
  assert.deepEqual(train.summary, model.training);
  const heads = [model.full, ...model.folds], rows = [0, 0, 0], weight = [0, 0, 0];
  const gradients = heads.map(head => head.map(() => 0));
  for (const row of train.rows) {
    const {prior, x} = row.p.saveWorld;
    for (const i of [0, 1 + row.fold]) {
      const mass = prior.map((v, h) => x[h].reduce((s, f, j) => s + f * heads[i][j], v));
      rows[i]++;
      for (const [key, scale] of [["net", 34], ["service", 1], ["restore", 1], ["erase", 1], ["exactErase", 1]]) {
        const w = (row.natural ? 4 : 1) * (key === "erase" ? 4 : 1);
        const values = row.p.cancelOutcomes.map(o => o[key]);
        const error = (values.reduce((s, v, h) => s + v * mass[h], 0) - row.label[key]) / scale ** 2;
        for (let h = 0; h < 3; h++) for (let j = 0; j < x[h].length; j++)
          gradients[i][j] += w * error * values[h] * x[h][j];
        weight[i] += w;
      }
    }
  }
  assert.deepEqual(rows.slice(1), model.foldRows);
  assert.equal(rows[0], model.training.natural.reversals + model.training.extra.reversals);
  const errors = gradients.map((g, i) => Math.max(...g.map((v, j) => Math.abs(v / weight[i] + model.ridge * heads[i][j]))));
  assert(errors.every(e => e < 1e-7), "ridge gradient exceeds coefficient rounding tolerance");
  return errors;
}

function rollout(c, policy) {
  const world = createClosureWeek(c);
  let observation, menu, chosen, am, pm;
  while (!world.done) {
    const obs = world.observe(), legal = world.legalActions(), id = policy(obs, legal);
    const action = legal.find(a => a.id === id);
    assert(action);
    if (obs.epoch === 8) { observation = obs; menu = legal; chosen = id; am = action.served; }
    if (obs.epoch === 9) pm = action.served;
    world.step(id);
  }
  return {chosen, ledger:world.ledger, am, pm, observation, menu};
}

// Enumerate ordered terminal menus with an independent tie-break implementation.
function terminal(board, positions) {
  const legal = closureActions({orders:board.orders, positions, incident:{status:"reopened"}});
  return legal.toSorted((a, b) => b.net - a.net || b.served - a.served || a.emptyMiles - b.emptyMiles)[0];
}

export function checkConditionalOutcomes(p, menu) {
  const keep = menu.find(a => a.id === p.alwaysId), restore = menu.find(a => a.id === p.parent211Id);
  const profiles = Array.from({length:3}, () => ({net:0, service:0, restore:0, erase:0, exactErase:0, creditSign:0}));
  let safe = true;
  for (const board of fleetWeekBoardScenarios(9)) {
    const a = terminal(board, keep.positions), b = terminal(board, restore.positions);
    const net = restore.net + b.net - keep.net - a.net;
    const service = restore.served + b.served - keep.served - a.served;
    const target = profiles[board.hub], w = board.weight;
    target.net += w * net; target.service += w * service;
    target.restore += w * Number(service > 0); target.erase += w * Number(service < 0);
    target.exactErase += w * Number(keep.served > restore.served || a.served > b.served);
    target.creditSign += w * Math.sign(net);
    safe &&= service >= 0;
  }
  for (const [h, values] of profiles.entries()) for (const k of Object.keys(values))
    assert(Math.abs(values[k] - p.cancelOutcomes[h][k]) < 1e-9, "incorrect conditional target: " + k);
  assert.equal(p.zeroCatch, safe);
}

function checkRollouts(model) {
  const policies = [{}, {priorOnly:true}, {active:true}, {active:true, priorOnly:true}].map(opts => makeVetoSavePolicy(model, weights, opts));
  const changed = [0, 0, 0, 0], restored = [...changed], erased = [...changed];
  let weeks = 0, reversals = 0;
  for (const [start, families] of [[model.screenStart, config.screen], [model.confirmStart, config.confirm]]) {
    for (const [j, family] of families.entries()) for (let i = 0; i < 512; i++) {
      const c = {family, seed:start + j * config.selectCount + i, closure:{starts:config.starts, durations:config.durations}};
      // All policies share the incumbent prefix. Run it once to find the rare
      // opportunity, then independently replay the full week for every arm.
      const g = rollout(c, guard), p = vetoSaveProposal(closureFrame(g.observation), g.menu, weights);
      assert.equal(g.chosen, p.keep73Id); weeks++;
      if (!p.reversal) {
        for (const policy of policies) assert.equal(policy(g.observation, g.menu), g.chosen);
        continue;
      }
      reversals++;
      const a = rollout(c, take), b = rollout(c, parent);
      assert.equal(a.chosen, g.chosen); assert.notEqual(b.chosen, g.chosen); assert.deepEqual(g.ledger, a.ledger);
      const {rows:[row]} = saveExamples(c, false);
      const delta = b.ledger.served - a.ledger.served;
      assert.deepEqual(row.actual, {net:b.ledger.net - a.ledger.net, service:delta,
        restore:Number(delta > 0), erase:Number(delta < 0), exactErase:Number(a.am > b.am || a.pm > b.pm)});
      checkConditionalOutcomes(p, g.menu);
      for (const [k, policy] of policies.entries()) {
        const r = rollout(c, policy), cancel = r.chosen === b.chosen;
        assert.equal(r.chosen, cancel ? b.chosen : a.chosen);
        assert.deepEqual(r.ledger, (cancel ? b : a).ledger);
        changed[k] += Number(cancel); restored[k] += Number(cancel && delta > 0); erased[k] += Number(cancel && delta < 0);
      }
    }
  }
  assert(reversals > 0);
  return {weeks, reversals, changed, restored, erased};
}

export function auditFit(seed) {
  const file = new URL("../../docs/data/vetosave/fit-" + seed + ".json", import.meta.url);
  const model = JSON.parse(readFileSync(file));
  assert.equal(seed, model.seed);
  return {seed, normalErrors:checkGradient(model), ...checkRollouts(model)};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(JSON.stringify(auditFit(seed)));
}
