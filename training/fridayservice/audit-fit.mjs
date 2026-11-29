// Reconstruct every fitted tree leaf from paired residuals, and independently
// check the labeled decisions using complete, uncached public simulator runs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {makeFridayServicePolicy} from "../../docs/lib/fridayservice-policy.js";
import {collect, config, pairedWeek, weights} from "./fit.mjs";
const frozen = makePrepositionPolicy(weights.preposition101, weights);
const old = makeFridayReturnPolicy(weights.return73, weights);
function replay(c, onReopening) {
  const world = createClosureWeek(c);
  let am;
  while (!world.done) {
    const obs = world.observe(), active = obs.epoch === 8 && obs.incident.status === "reopened";
    const id = (active ? onReopening : frozen)(obs, world.legalActions());
    if (obs.epoch === 8) am = id;
    world.step(id);
  }
  return {am, ledger:world.ledger};
}
function auditLeaves(model, rows) {
  const credit = model.credit, cfg = model.treeSettings;
  assert.equal(credit.trees.length, cfg.rounds); assert.equal(credit.rate, cfg.rate);
  const raw = rows.map(r => r.net - r.p.priorCredit);
  let maxError = Math.abs(raw.reduce((s, y) => s + y, 0) / rows.length - credit.bias), leafCount = 0;
  const residual = raw.map(y => y - credit.bias);
  for (const tree of credit.trees) {
    const leaves = new Map(), routing = [];
    for (const [i, row] of rows.entries()) {
      let node = tree, depth = 0;
      while (node.value === undefined) {
        node = row.p.x[node.feature] <= node.cut ? node.left : node.right;
        depth++;
      }
      assert(depth <= cfg.depth);
      if (!leaves.has(node)) leaves.set(node, {n:0, sum:0});
      const entry = leaves.get(node); entry.n++; entry.sum += residual[i];
      routing.push(node);
    }
    for (const [node, {n, sum}] of leaves) {
      assert(n >= cfg.minLeaf);
      maxError = Math.max(maxError, Math.abs(node.value - sum / (n + cfg.l2)));
      leafCount++;
    }
    for (let i = 0; i < rows.length; i++) residual[i] -= credit.rate * routing[i].value;
  }
  assert(maxError < 1e-9, "Leaf differs from original paired-error optimum");
  return {leafCount, maxError};
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/fridayservice/fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  const data = collect(model.trainStart, config.fitCount);
  assert.deepEqual(model.training, data.summary);
  const leaves = auditLeaves(model, data.rows), policy = makeFridayServicePolicy(model, weights);
  let weeks = 0, disagreements = 0, vetoes = 0;
  for (const [start, count] of [[model.trainStart, config.fitCount], [model.selectionStart, config.selectionCount]]) {
    for (const [j, family] of config.families.entries()) for (let i = 0; i < 128; i++) {
      const c = {seed:start + j * count + i, family, closure:{starts:config.starts, durations:config.durations}};
      const keep = replay(c, old), revert = replay(c, frozen), selected = replay(c, policy);
      const week = pairedWeek(c);
      assert.equal(week.p !== undefined, keep.am !== revert.am);
      if (week.p) {
        disagreements++;
        assert.equal(week.p.alwaysId, keep.am); assert.equal(week.p.defaultId, revert.am);
        assert.equal(week.net, revert.ledger.net - keep.ledger.net);
        assert.equal(week.service, revert.ledger.served - keep.ledger.served);
        if (week.p.screens.equal) assert.equal(week.service, 0);
        if (week.p.screens.pointwise) assert(week.service >= 0);
        assert([keep.am, revert.am].includes(selected.am));
      }
      assert.deepEqual(selected.ledger, selected.am === keep.am ? keep.ledger : revert.ledger);
      vetoes += Number(selected.am !== keep.am); weeks++;
    }
  }
  return {seed, trainingWeeks:data.summary.weeks, trainingPairs:data.rows.length, ...leaves,
    sampledWeeks:weeks, sampledPairs:disagreements, sampledVetoes:vetoes};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(auditFit(seed));
}
