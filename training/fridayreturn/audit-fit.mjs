// Reconstruct all learned frequency cells using the public simulator. Then
// compare the trainer's action returns with complete, uncached policy runs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createClosureWeek} from "../../docs/lib/closure-world.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {decideFridayReturn, makeFridayReturnPolicy} from "../../docs/lib/fridayreturn-policy.js";
import {config, selectionWeek, weights} from "./fit.mjs";

const incumbent = makePrepositionPolicy(weights.preposition101, weights);
function verifyCounts(model) {
  const hubCounts = [{}, {}, {}], repairCounts = {};
  let total = 0;
  for (const [j, family] of config.families.entries()) for (let i = 0; i < config.fitCount; i++) {
    const world = createClosureWeek({family, seed:model.trainStart + j * config.fitCount + i,
      closure:{starts:config.starts, durations:config.durations}});
    while (world.observe().epoch !== 8) world.step("W|W");
    const obs = world.observe();
    const top = t => obs.forecast[t].indexOf(Math.max(...obs.forecast[t]));
    const bulletin = obs.forecast[9], order = [0, 1, 2].sort((a, b) => bulletin[b] - bulletin[a]);
    const rank = h => order.indexOf(h);
    const evidence = [bulletin[order[0]], rank(obs.hub), rank(top(8)), rank(obs.history[7].hub), rank(top(7)),
      rank(obs.history[6].hub), [obs.hub, obs.history[6].hub, obs.history[7].hub].filter(h => h === order[0]).length];
    world.step("W|W");
    const pm = world.observe();
    for (const [k, width] of [2, 4, 7].entries()) {
      const key = evidence.slice(0, width).join("/");
      const counts = hubCounts[k][key] ??= [0, 0, 0];
      counts[rank(pm.hub)]++;
    }
    const incident = obs.incident;
    const key = [incident.status, incident.start, incident.update ?? "none"].join("/");
    const counts = repairCounts[key] ??= [0, 0];
    counts[Number(pm.incident.status === "closed")]++;
    total++;
  }
  assert.deepEqual(hubCounts, model.hubCounts);
  assert.deepEqual(repairCounts, model.repairCounts);
  return total;
}
function fullWeek(c, policy, forcedAction) {
  const world = createClosureWeek(c);
  let fridayNet = 0, fridayService = 0, morningId;
  while (!world.done) {
    const obs = world.observe();
    const id = obs.epoch === 8 && forcedAction !== undefined ? forcedAction : policy(obs, world.legalActions());
    const {action} = world.step(id);
    if (obs.epoch === 8) morningId = id;
    if (obs.epoch >= 8) {fridayNet += action.net; fridayService += action.served;}
  }
  return {morningId, fridayNet, fridayService, ledger:world.ledger};
}
export function auditFit(seed) {
  const model = JSON.parse(readFileSync(new URL("../../docs/data/fridayreturn/fit-" + seed + ".json", import.meta.url)));
  assert.equal(model.seed, seed);
  const trainingWeeks = verifyCounts(model);
  const runtime = makeFridayReturnPolicy(model, weights);
  let legalBranches = 0, overrides = 0, selectionWeeks = 0;
  for (const [j, family] of config.families.entries()) for (let i = 0; i < 64; i++) {
    const c = {family, seed:model.selectionStart + j * config.selectionCount + i,
      closure:{starts:config.starts, durations:config.durations}};
    const {proposal, returns} = selectionWeek(c);
    const base = fullWeek(c, incumbent), current = fullWeek(c, runtime);
    assert.equal(proposal.defaultId, base.morningId);
    assert.equal(decideFridayReturn(proposal, model), current.morningId);
    assert.equal(current.ledger.net - base.ledger.net, current.fridayNet - base.fridayNet);
    assert.equal(current.ledger.served - base.ledger.served, current.fridayService - base.fridayService);
    for (const [id, expected] of returns) {
      const run = fullWeek(c, incumbent, id);
      assert.deepEqual({net:run.fridayNet, service:run.fridayService}, expected);
      legalBranches++;
    }
    overrides += Number(current.morningId !== base.morningId);
    selectionWeeks++;
  }
  return {seed, trainingWeeks, selectionWeeks, legalBranches, overrides};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  for (const seed of id === undefined ? config.seeds : [Number(id)]) console.log(auditFit(seed));
}
