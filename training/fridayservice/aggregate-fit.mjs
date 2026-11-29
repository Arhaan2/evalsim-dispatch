import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {fridayServiceFeatures} from "../../docs/lib/fridayservice-policy.js";
import {aggregateAdvantages, aggregateCorrections, chooseAggregateFriday, priorFridayService} from "../../docs/lib/fridayservice-aggregate-policy.js";
import {lowerMean} from "../fridayreturn/fit.mjs";
import {collect, config as strict, historicalHashes} from "./fit.mjs";
import {fitCredit, treeSettings} from "./credit.mjs";

export const config = {seeds:strict.seeds, base:1820000000, stride:5000000, selectionOffset:1000000,
  fitCount:8192, selectionCount:4096, shares:[.5, 1], deliveryCredits:[0, 10, 34, 68, 136, 272],
  hurdles:[0, 2, 5, 10], minService:[null, -.25, 0], minVetoes:120, minGroup:15};
export function aggregateGrid() {
  return config.shares.flatMap(share => config.deliveryCredits.flatMap(deliveryCredit => config.hurdles.flatMap(hurdle =>
    config.minService.map(minService => ({share, deliveryCredit, hurdle, minService})))));
}
export function fitAggregateHeads(rows) {
  const credit = fitCredit(rows);
  // The booster takes a paired numerical outcome and its fixed estimate.
  // Express the second target in signed-contract units throughout the fit.
  const serviceRows = rows.map(r => ({p:{x:r.p.x, priorCredit:priorFridayService(r.p)}, net:r.service}));
  return {credit, service:fitCredit(serviceRows)};
}
const groupTotals = () => ({vetoed:0, net:0, service:0});
const candidate = settings => ({settings, ...groupTotals(), netSquares:0, serviceSquares:0,
  groups:{established:groupTotals(), unchanged:groupTotals(), turning:groupTotals()}});
function record(c, r) {
  c.vetoed++; c.net += r.net; c.service += r.service; c.netSquares += r.net ** 2; c.serviceSquares += r.service ** 2;
  const g = c.groups[r.group]; g.vetoed++; g.net += r.net; g.service += r.service;
}
function highest(candidates, score) {
  return candidates.reduce((a, b) => {
    const left = score(a), right = score(b);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return right[i] > left[i] ? b : a;
    return a;
  });
}
export function selectAggregateCandidate(candidates, emergency) {
  const supported = candidates.filter(c => c.vetoed >= config.minVetoes &&
    Object.values(c.groups).every(group => group.vetoed >= config.minGroup));
  const stable = c => [c.groups.unchanged, c.groups.turning];
  const safe = supported.filter(c => c.serviceLower >= 0 && stable(c).every(g => g.service >= 0));
  const joint = safe.filter(c => c.netLower > 0 && stable(c).every(g => g.net >= 0));
  const earningsFirst = c => [c.netLower, c.serviceLower];
  let selected = emergency, mode = "always-veto-emergency";
  if (joint.length) {selected = highest(joint, earningsFirst); mode = "joint";}
  else if (safe.length) {selected = highest(safe, earningsFirst); mode = "service-first";}
  else if (supported.length) {
    selected = highest(supported, c => [Math.min(c.netLower / 34, c.serviceLower), c.serviceLower, c.netLower]);
    mode = "closest-active";
  }
  return {settings:selected.settings, mode, supported:supported.length, serviceSafe:safe.length, feasible:joint.length};
}
export function selectAggregate(data, model) {
  const candidates = aggregateGrid().map(candidate), emergency = candidate({alwaysVeto:true});
  const byShare = config.shares.map(share => candidates.filter(c => c.settings.share === share));
  for (const row of data.rows) {
    const corrections = aggregateCorrections(row.p, model);
    record(emergency, row);
    for (const [i, share] of config.shares.entries()) {
      const advantage = aggregateAdvantages(row.p, corrections, share);
      for (const c of byShare[i]) {
        if (chooseAggregateFriday(row.p, advantage, c.settings) === row.p.defaultId) record(c, row);
      }
    }
  }
  for (const c of [...candidates, emergency]) {
    c.netLower = lowerMean(c.net, c.netSquares, data.summary.weeks);
    c.serviceLower = lowerMean(c.service, c.serviceSquares, data.summary.weeks);
  }
  const {settings, ...decision} = selectAggregateCandidate(candidates, emergency);
  return {settings, selection:{...data.summary, ...decision, candidates, emergency}};
}
export function fitAggregate(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0, "Unknown aggregate service fit");
  const trainStart = config.base + i * config.stride, selectionStart = trainStart + config.selectionOffset;
  const data = collect(trainStart, config.fitCount), heads = fitAggregateHeads(data.rows);
  const selection = selectAggregate(collect(selectionStart, config.selectionCount), heads);
  return {format:"fleet-fridayservice-aggregate-v1", seed, historicalHashes, trainStart, selectionStart,
    features:fridayServiceFeatures, treeSettings, training:data.summary, ...heads, ...selection};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2);
  assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/fridayservice/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fitAggregate(seed), bytes = JSON.stringify(model) + "\n", file = new URL("aggregate-fit-" + seed + ".json", dir);
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "Aggregate checkpoint differs");
    console.log(mode, seed, model.training.disagreements, model.selection.mode, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)) ?? model.selection.emergency);
  }
}
