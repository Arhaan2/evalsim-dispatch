import assert from "node:assert/strict";
import {treeValue} from "../../docs/lib/longmove-policy.js";

export const treeSettings = {rounds:32, depth:2, rate:.1, bins:16, minLeaf:48, l2:12};
const round = x => Number(x.toFixed(12));
function columns(rows, count) {
  return rows[0].p.x.map((_, j) => {
    const values = rows.map(r => r.p.x[j]).sort((a, b) => a - b), cuts = new Set();
    for (let k = 1; k < count; k++) {
      const cut = values[Math.max(0, Math.floor(rows.length * k / count) - 1)];
      if (cut < values.at(-1)) cuts.add(cut);
    }
    const thresholds = [...cuts];
    const bins = Uint8Array.from(rows, row => {
      let b = 0;
      while (b < thresholds.length && row.p.x[j] > thresholds[b]) b++;
      return b;
    });
    return {thresholds, bins};
  });
}
function grow(ids, depth, residual, features, cfg) {
  let sum = 0;
  for (const i of ids) sum += residual[i];
  const n = ids.length, value = round(sum / (n + cfg.l2));
  if (depth === 0 || n < 2 * cfg.minLeaf) return {value};
  let bestGain = 1e-10, split;
  for (const [feature, {thresholds, bins}] of features.entries()) {
    if (!thresholds.length) continue;
    const counts = new Uint32Array(thresholds.length + 1), sums = new Float64Array(thresholds.length + 1);
    for (const i of ids) {counts[bins[i]]++; sums[bins[i]] += residual[i];}
    let leftN = 0, leftSum = 0;
    for (let k = 0; k < thresholds.length; k++) {
      leftN += counts[k]; leftSum += sums[k];
      if (leftN < cfg.minLeaf || n - leftN < cfg.minLeaf) continue;
      const gain = leftSum ** 2 / (leftN + cfg.l2) + (sum - leftSum) ** 2 / (n - leftN + cfg.l2) - sum ** 2 / (n + cfg.l2);
      // Visit features and cut values in ascending order. Ties stay at the first split.
      if (gain > bestGain + 1e-10) {bestGain = gain; split = {feature, bin:k};}
    }
  }
  if (!split) return {value};
  const {bins, thresholds} = features[split.feature], left = [], right = [];
  for (const i of ids) (bins[i] <= split.bin ? left : right).push(i);
  return {feature:split.feature, cut:thresholds[split.bin], left:grow(left, depth - 1, residual, features, cfg),
    right:grow(right, depth - 1, residual, features, cfg)};
}
export function fitCredit(rows, cfg = treeSettings) {
  assert(rows.length >= cfg.minLeaf, "Insufficient reopening disagreements");
  const target = rows.map(row => row.net - row.p.priorCredit);
  const bias = round(target.reduce((s, y) => s + y, 0) / target.length);
  const residual = target.map(y => y - bias), ids = target.map((_, i) => i), features = columns(rows, cfg.bins), trees = [];
  for (let r = 0; r < cfg.rounds; r++) {
    const tree = grow(ids, cfg.depth, residual, features, cfg);
    trees.push(tree);
    for (const i of ids) residual[i] -= cfg.rate * treeValue(tree, rows[i].p.x);
  }
  return {bias, rate:cfg.rate, trees};
}
