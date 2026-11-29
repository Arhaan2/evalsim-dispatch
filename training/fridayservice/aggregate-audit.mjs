// Cross-check the units, sign and arithmetic of both co-trained return heads.
// All simulator checks use original learning/selection seeds.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {fridayServiceFeatures} from "../../docs/lib/fridayservice-policy.js";
import {makeAggregateFridayPolicy} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {collect, config as strict, pairedWeek, weights} from "./fit.mjs";
import {config} from "./aggregate-fit.mjs";
const original = makePrepositionPolicy(weights.preposition101, weights);
const offer = makeFridayReturnPolicy(weights.return73, weights);
const index = fridayServiceFeatures.indexOf("frozen-service-estimate");

function checkHead(rows, model, name) {
  const residual = rows.map(r => name === "credit" ? r.net - r.p.priorCredit : r.service - r.p.x[index]);
  const head = model[name], cfg = model.treeSettings;
  let maxError = Math.abs(residual.reduce((sum, y) => sum + y, 0) / rows.length - head.bias), leaves = 0;
  for (let i = 0; i < rows.length; i++) residual[i] -= head.bias;
  assert.equal(head.trees.length, cfg.rounds); assert.equal(head.rate, cfg.rate);
  const ids = rows.map((_, i) => i);
  for (const tree of head.trees) {
    function check(node, group, depth) {
      if (node.value === undefined) {
        assert(depth < cfg.depth);
        const left = [], right = [];
        for (const i of group) (rows[i].p.x[node.feature] <= node.cut ? left : right).push(i);
        check(node.left, left, depth + 1); check(node.right, right, depth + 1);
      } else {
        assert(group.length >= cfg.minLeaf);
        const sum = group.reduce((s, i) => s + residual[i], 0);
        maxError = Math.max(maxError, Math.abs(sum / (group.length + cfg.l2) - node.value));
        for (const i of group) residual[i] -= cfg.rate * node.value;
        leaves++;
      }
    }
    check(tree, ids, 0);
  }
  assert(maxError < 1e-9, name + " head differs from paired residuals");
  return {leaves, maxError};
}
function week(c, policy) {
  const sim = createClosureWeek(c);
  let choice;
  while (!sim.done) {
    const obs = sim.observe(), eligible = obs.epoch === 8 && obs.incident.status === "reopened";
    const id = (eligible ? policy : original)(obs, sim.legalActions());
    if (obs.epoch === 8) choice = id;
    sim.step(id);
  }
  return {choice, ledger:sim.ledger};
}
export function auditAggregateFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/fridayservice/aggregate-fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  const data = collect(model.trainStart, config.fitCount);
  assert.deepEqual(data.summary, model.training);
  const heads = Object.fromEntries(["credit", "service"].map(name => [name, checkHead(data.rows, model, name)]));
  const policy = makeAggregateFridayPolicy(model, weights), noLearning = makeAggregateFridayPolicy(model, weights, {priorOnly:true});
  let sampledWeeks = 0, disagreements = 0, vetoed = 0;
  for (const [start, count] of [[model.trainStart, config.fitCount], [model.selectionStart, config.selectionCount]]) {
    for (const [j, family] of strict.families.entries()) for (let i = 0; i < 128; i++) {
      const c = {seed:start + j * count + i, family, closure:{starts:strict.starts, durations:strict.durations}};
      const keep = week(c, offer), revert = week(c, original), actual = week(c, policy), control = week(c, noLearning);
      const paired = pairedWeek(c);
      assert.equal(Boolean(paired.p), keep.choice !== revert.choice);
      if (paired.p) {
        assert.equal(paired.net, revert.ledger.net - keep.ledger.net); assert.equal(paired.service, revert.ledger.served - keep.ledger.served);
        disagreements++;
      }
      for (const result of [actual, control]) {
        const chosen = result.choice === keep.choice ? keep : revert;
        assert.equal(result.choice, chosen.choice); assert.deepEqual(result.ledger, chosen.ledger);
      }
      vetoed += Number(actual.choice !== keep.choice);
      sampledWeeks++;
    }
  }
  return {seed, trainingPairs:data.rows.length, heads, sampledWeeks, disagreements, vetoed};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(JSON.stringify(auditAggregateFit(seed)));
}
