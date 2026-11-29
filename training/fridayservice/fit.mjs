import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseFridayService, creditResidual, fridayServiceFeatures, fridayServiceProposal, screens} from "../../docs/lib/fridayservice-policy.js";
import {lowerMean} from "../fridayreturn/fit.mjs";
import {config as previous, historicalHashes as ancestryHashes, stratum, visit, weights as ancestry} from "../reopenswitch/fit.mjs";
import {fitCredit, treeSettings} from "./credit.mjs";
export {stratum, visit};

export const historicalHashes = {...ancestryHashes, reopen73:"eb393015e84917770ea1e7e4e47135ed6a4ce8f7763f67e7fd5949ea0f7efe7c"};
const source = readFileSync(new URL("../../docs/data/reopenswitch/fit-73.json", import.meta.url));
assert.equal(createHash("sha256").update(source).digest("hex"), historicalHashes.reopen73);
export const weights = {...ancestry, reopen73:JSON.parse(source)};
export const config = {seeds:[73, 101, 211], base:1800000000, stride:5000000, selectionOffset:1000000,
  fitCount:8192, selectionCount:4096, families:previous.families, starts:previous.starts, durations:previous.durations,
  hurdles:[0, 2, 5, 10], shares:[.5, 1]};
const frozen = makePrepositionPolicy(weights.preposition101, weights);

export function pairedWeek(c) {
  const tape = closureFrames(c);
  if (tape[8].incident.status !== "reopened") return {reopened:false};
  let positions = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions}, menu = closureActions(obs), id = frozen(obs, menu);
    positions = menu.find(a => a.id === id).positions;
  }
  const obs = {...tape[8], positions}, menu = closureActions(obs), p = fridayServiceProposal(closureFrame(obs), menu, weights);
  if (!p.disagreement) return {reopened:true};
  function outcome(id) {
    const am = menu.find(a => a.id === id);
    const pmObs = {...tape[9], positions:am.positions}, pmMenu = closureActions(pmObs);
    const pmId = frozen(pmObs, pmMenu), pm = pmMenu.find(a => a.id === pmId);
    return {net:am.net + pm.net, service:am.served + pm.served};
  }
  const veto = outcome(p.defaultId), accept = outcome(p.alwaysId);
  return {reopened:true, p, net:veto.net - accept.net, service:veto.service - accept.service};
}
export function collect(start, count) {
  const rows = [], summary = {weeks:0, reopened:0, disagreements:0,
    admissible:Object.fromEntries(screens.map(s => [s, 0]))};
  visit(start, count, c => {
    const week = pairedWeek(c);
    summary.weeks++; summary.reopened += Number(week.reopened);
    if (!week.p) return;
    rows.push({...week, group:stratum(c.family)}); summary.disagreements++;
    for (const screen of screens) summary.admissible[screen] += Number(week.p.screens[screen]);
  });
  return {rows, summary};
}
export function settingsGrid() {
  return screens.flatMap(screen => config.hurdles.flatMap(hurdle => config.shares.map(share => ({screen, hurdle, share}))));
}
const totals = () => ({vetoed:0, net:0, service:0});
export function selectCandidate(candidates) {
  const feasible = candidates.filter(c => c.vetoed > 0 && c.netLower > 0 && c.serviceLower >= 0 &&
    ["unchanged", "turning"].every(g => c.groups[g].net >= 0 && c.groups[g].service >= 0));
  if (!feasible.length) return {mode:"always-accept", feasible:0, settings:{alwaysAccept:true, screen:"equal", hurdle:0, share:0}};
  const chosen = feasible.reduce((a, b) => b.netLower > a.netLower ||
    (b.netLower === a.netLower && b.serviceLower > a.serviceLower) ? b : a);
  return {mode:"selected", feasible:feasible.length, settings:chosen.settings};
}
function select(data, model) {
  const candidates = settingsGrid().map(settings => ({settings, ...totals(), netSquares:0, serviceSquares:0,
    groups:{established:totals(), unchanged:totals(), turning:totals()}}));
  for (const {p, net, service, group} of data.rows) {
    const residual = creditResidual(p.x, model);
    for (const c of candidates) {
      if (chooseFridayService(p, residual, c.settings) === p.alwaysId) continue;
      c.vetoed++; c.net += net; c.service += service; c.netSquares += net ** 2; c.serviceSquares += service ** 2;
      const g = c.groups[group]; g.vetoed++; g.net += net; g.service += service;
    }
  }
  for (const c of candidates) {
    c.netLower = lowerMean(c.net, c.netSquares, data.summary.weeks);
    c.serviceLower = lowerMean(c.service, c.serviceSquares, data.summary.weeks);
  }
  const {settings, ...decision} = selectCandidate(candidates);
  return {settings, selection:{...data.summary, ...decision, candidates}};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0, "Unknown Friday service fit");
  const trainStart = config.base + i * config.stride, selectionStart = trainStart + config.selectionOffset;
  const training = collect(trainStart, config.fitCount), credit = fitCredit(training.rows);
  const selection = collect(selectionStart, config.selectionCount);
  return {format:"fleet-fridayservice-v1", seed, historicalHashes, trainStart, selectionStart, treeSettings,
    features:fridayServiceFeatures, training:training.summary, credit, ...select(selection, {credit})};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2);
  assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/fridayservice/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), file = new URL("fit-" + seed + ".json", dir), bytes = JSON.stringify(model) + "\n";
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "Checkpoint differs");
    console.log(mode, seed, model.training, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)));
  }
}
