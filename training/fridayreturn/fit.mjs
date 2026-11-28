import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {bestFleetAction} from "../../docs/lib/fleetweek-planner.js";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {beliefKeys, chooseFridayReturn, fridayReturnProposal, learnedBeliefs, returnActionValues, shrinkCount}
  from "../../docs/lib/fridayreturn-policy.js";
import {config as predecessor, historicalHashes, weights} from "../fridayguard/fit.mjs";
export {weights};

export const config = {seeds:[73, 101, 211], base:1500000000, stride:5000000, selectionOffset:1000000,
  fitCount:16384, selectionCount:8192, families:predecessor.families, starts:[3, 5, 7], durations:[1, 2, 3, 4, 4, 5, 5],
  blends:[.25, .5, .75, 1], serviceCredits:[0, 2, 5, 10, 20], hurdles:[0, .5, 2], z:1.645};
export function visit(start, perFamily, consume) {
  for (const [i, family] of config.families.entries()) for (let j = 0; j < perFamily; j++) {
    consume({family, seed:start + i * perFamily + j, closure:{starts:config.starts, durations:config.durations}});
  }
}
export function emptyBeliefs() {
  return {hubCounts:[{}, {}, {}], repairCounts:{}};
}
export function learnTransition(model, obs, pm) {
  const {rank, hubs, repair} = beliefKeys(obs), result = rank.indexOf(pm.hub);
  for (const [i, key] of hubs.entries()) {
    const counts = model.hubCounts[i][key] ??= [0, 0, 0];
    counts[result]++;
  }
  const repairCounts = model.repairCounts[repair] ??= [0, 0];
  repairCounts[Number(pm.incident.status === "closed")]++;
}
function train(start) {
  const model = emptyBeliefs();
  let closedMornings = 0, closedAfternoons = 0;
  // Demand and repairs are exogenous in DISPATCH. The Friday transition is
  // identical regardless of which trucks serviced Monday through Thursday.
  visit(start, config.fitCount, c => {
    const obs = closureFrames(c);
    assert(["closed", "reopened"].includes(obs[8].incident.status));
    learnTransition(model, obs[8], obs[9]);
    closedMornings += Number(obs[8].incident.status === "closed");
    closedAfternoons += Number(obs[9].incident.status === "closed");
  });
  return {...model, training:{weeks:config.families.length * config.fitCount, closedMornings, closedAfternoons,
    hubCells:model.hubCounts.map(c => Object.keys(c).length), repairCells:Object.keys(model.repairCounts).length}};
}

const frozen = makePrepositionPolicy(weights.preposition101, weights);
export function selectionWeek(c) {
  const tape = closureFrames(c);
  let positions = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions}, menu = closureActions(obs), id = frozen(obs, menu);
    positions = menu.find(a => a.id === id).positions;
  }
  const am = {...tape[8], positions}, menu = closureActions(am), p = fridayReturnProposal(closureFrame(am), menu, weights);
  assert(p.eligible);
  const pmByPlacement = [];
  const returns = new Map(menu.map(a => {
    const i = 3 * a.positions[0] + a.positions[1];
    if (!pmByPlacement[i]) {
      const pm = closureActions({...tape[9], positions:a.positions}), id = bestFleetAction(pm, null);
      pmByPlacement[i] = pm.find(action => action.id === id);
    }
    const pm = pmByPlacement[i];
    return [a.id, {net:a.net + pm.net, service:a.served + pm.served}];
  }));
  return {proposal:p, returns};
}

export function settingsGrid() {
  return config.blends.flatMap(blend => config.serviceCredits.flatMap(serviceCredit =>
    config.hurdles.map(hurdle => ({blend, serviceCredit, hurdle}))));
}
export function lowerMean(total, squares, weeks) {
  const variance = Math.max(0, (squares - total * total / weeks) / (weeks - 1));
  return total / weeks - config.z * Math.sqrt(variance / weeks);
}
export function selectCandidate(candidates) {
  const eligible = candidates.filter(c => c.changed > 0 && c.service > 0 && c.serviceLower >= 0 && c.netLower >= 0);
  if (!eligible.length) return {feasible:0, mode:"always-default", settings:{alwaysDefault:true, blend:0, serviceCredit:0, hurdle:0}};
  const winner = eligible.reduce((a, b) => b.serviceLower > a.serviceLower ||
    (a.serviceLower === b.serviceLower && b.netLower > a.netLower) ? b : a);
  return {feasible:eligible.length, mode:"selected", settings:winner.settings};
}
function select(model, start) {
  const candidates = settingsGrid().map(settings => ({settings, changed:0, net:0, service:0, netSquares:0, serviceSquares:0}));
  const groups = config.blends.map(blend => candidates.filter(c => c.settings.blend === blend));
  let weeks = 0;
  visit(start, config.selectionCount, c => {
    const {proposal:p, returns} = selectionWeek(c), incumbent = returns.get(p.defaultId);
    const beliefs = learnedBeliefs(p.inputs, model);
    for (const [i, blend] of config.blends.entries()) {
      const values = returnActionValues(p, beliefs, blend);
      for (const row of groups[i]) {
        const id = chooseFridayReturn(p.defaultId, values, row.settings);
        if (id === p.defaultId) continue;
        const a = returns.get(id), net = a.net - incumbent.net, service = a.service - incumbent.service;
        row.changed++; row.net += net; row.service += service;
        row.netSquares += net * net; row.serviceSquares += service * service;
      }
    }
    weeks++;
  });
  for (const row of candidates) {
    row.netLower = lowerMean(row.net, row.netSquares, weeks);
    row.serviceLower = lowerMean(row.service, row.serviceSquares, weeks);
  }
  const {settings, ...decision} = selectCandidate(candidates);
  return {settings, selection:{weeks, ...decision, candidates}};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed);
  assert(i >= 0, "Unknown fit ID");
  const trainStart = config.base + i * config.stride, selectionStart = trainStart + config.selectionOffset;
  const model = train(trainStart);
  return {format:"fleet-fridayreturn-v1", seed, historicalHashes, trainStart, selectionStart,
    shrinkCount, ...model, ...select(model, selectionStart)};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2);
  assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/fridayreturn/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), bytes = JSON.stringify(model) + "\n", file = new URL("fit-" + seed + ".json", dir);
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "Checkpoint differs");
    console.log(mode, seed, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)));
  }
}
