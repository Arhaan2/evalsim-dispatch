import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {FLEET_PAIRS} from "../../docs/lib/fleetweek.js";
import {bestFleetAction} from "../../docs/lib/fleetweek-planner.js";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {VETOSAVE_SCREEN_PATTERNS, VETOSAVE_CONFIRM_PATTERNS} from "../../docs/lib/vetosave-training-markets.js";
import {saveFeatures, saveTargets, targetWeights, vetoSaveProposal} from "../../docs/lib/vetosave-policy.js";
import {solveFleetRidge} from "../fleetweek/fit.mjs";
import {config as previous, historicalHashes as ancestryHashes, visit, weights as ancestry} from "../vetokeep/fit.mjs";
import {assess, confirm, nominate, saveGrid} from "./selection.mjs";
export {visit};
export const historicalHashes = {...ancestryHashes, keep73:"596e2556903cbeac36d198d2d5adda7d844bf16582554e2e5a25a8dfb4df76df"};
const bytes = readFileSync(new URL("../../docs/data/vetokeep/fit-73.json", import.meta.url));
assert.equal(createHash("sha256").update(bytes).digest("hex"), historicalHashes.keep73);
export const weights = {...ancestry, keep73:JSON.parse(bytes)};
export const config = {seeds:[73, 101, 211], base:2100000000, stride:12000000, screenOffset:3000000, confirmOffset:6000000,
  fitCount:16384, selectCount:32768, families:previous.families, screen:Object.keys(VETOSAVE_SCREEN_PATTERNS),
  confirm:Object.keys(VETOSAVE_CONFIRM_PATTERNS), starts:previous.starts, durations:previous.durations, ridge:.05, naturalWeight:4};
const frozen = makePrepositionPolicy(weights.preposition101, weights);
const ordered = Array.from({length:9}, (_, i) => [Math.floor(i / 3), i % 3]);
const posIndex = p => 3 * p[0] + p[1];
const canonical = FLEET_PAIRS.map(posIndex);
function reach(tape) {
  let pos = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions:pos}, menu = closureActions(obs), id = frozen(obs, menu);
    pos = menu.find(a => a.id === id).positions;
  }
  return pos;
}
function branch(am, pmObs) {
  const menu = closureActions({...pmObs, positions:am.positions}), id = bestFleetAction(menu, null), pm = menu.find(a => a.id === id);
  return {net:am.net + pm.net, service:am.served + pm.served, am:am.served, pm:pm.served};
}
export function saveExamples(c, enrich) {
  const tape = closureFrames(c), am = tape[8], pm = tape[9];
  if (am.incident.status !== "reopened") return {reopened:false, rows:[]};
  const frame = closureFrame(am), map = new Map();
  function at(pos) {
    const obs = {...am, positions:pos}, menu = closureActions(obs), p = vetoSaveProposal({...frame, obs}, menu, weights);
    if (enrich ? p.reversal : p.parentVeto) map.set(posIndex(pos), {p, menu});
  }
  let natural;
  if (enrich) {
    for (const pos of ordered) at(pos);
    if (!map.size) return {reopened:true, rows:[]};
    natural = posIndex(reach(tape));
  } else {
    const pos = reach(tape); natural = posIndex(pos); at(pos);
  }
  const ids = enrich ? [...new Set([natural, ...canonical])] : [natural], rows = [];
  for (const i of ids) {
    if (!map.has(i)) continue;
    const {p, menu} = map.get(i);
    const accept = branch(menu.find(a => a.id === p.alwaysId), pm);
    const veto = branch(menu.find(a => a.id === p.parent211Id), pm);
    const service = veto.service - accept.service;
    const actual = {net:veto.net - accept.net, service, restore:Number(service > 0), erase:Number(service < 0),
      exactErase:Number(accept.am > veto.am || accept.pm > veto.pm)};
    rows.push({p, actual, label:p.reversal ? p.cancelOutcomes[pm.hub] : null, natural:i === natural, weight:i === natural ? 4 : 1});
  }
  return {reopened:true, rows};
}
const counts = () => ({reversals:0, exactZero:0, helpfulRestorations:0, catchLosses:0, exactCatchLosses:0});
function note(c, r) {
  c.reversals++; c.exactZero += Number(r.p.zeroCatch); c.helpfulRestorations += r.actual.restore;
  c.catchLosses += r.actual.erase; c.exactCatchLosses += r.actual.exactErase;
}
export function collect(start, count, families, enrich) {
  const summary = {weeks:0, families:families.length, reopened:0, natural:counts(), extra:counts()}, rows = [];
  visit(start, count, families, (c, j) => {
    const sample = saveExamples(c, enrich); summary.weeks++; summary.reopened += Number(sample.reopened);
    for (const row of sample.rows) {
      if (row.p.reversal) note(row.natural ? summary.natural : summary.extra, row);
      rows.push({...row, fold:Math.floor(j / 2) % 2, ending:j % 2 ? "turning" : "unchanged"});
    }
  });
  return {summary, rows};
}
const d = saveFeatures.length;
const stats = () => ({gram:Array.from({length:d}, () => new Float64Array(d)), rhs:new Float64Array(d), weight:0, rows:0});
function add(data, row) {
  const {p, label} = row, {prior, x:features} = p.saveWorld;
  data.rows++;
  for (const k of saveTargets) {
    const scale = k === "net" ? 34 : 1, values = p.cancelOutcomes.map(o => o[k] / scale);
    const y = label[k] / scale - values.reduce((s, v, i) => s + prior[i] * v, 0);
    const x = features[0].map((_, j) => values.reduce((s, v, h) => s + v * features[h][j], 0));
    const w = row.weight * targetWeights[k];
    for (let a = 0; a < d; a++) {
      data.rhs[a] += w * x[a] * y;
      for (let b = 0; b <= a; b++) data.gram[a][b] += w * x[a] * x[b];
    }
    data.weight += w;
  }
}
function solve(parts) {
  const s = stats();
  for (const part of parts) {
    s.weight += part.weight;
    for (let a = 0; a < d; a++) {
      s.rhs[a] += part.rhs[a];
      for (let b = 0; b <= a; b++) s.gram[a][b] += part.gram[a][b];
    }
  }
  assert(s.weight > 0);
  s.gram[0][0] += s.weight * config.ridge;
  return solveFleetRidge(s.gram, [s.rhs], s.weight, config.ridge)[0];
}
export function fitHeads(rows) {
  const folds = [stats(), stats()];
  for (const row of rows) add(folds[row.fold], row);
  return {full:solve(folds), folds:folds.map(s => solve([s])), foldRows:folds.map(s => s.rows)};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0);
  const trainStart = config.base + i * config.stride, screenStart = trainStart + config.screenOffset, confirmStart = trainStart + config.confirmOffset;
  const train = collect(trainStart, config.fitCount, config.families, true), heads = fitHeads(train.rows);
  const screen = collect(screenStart, config.selectCount, config.screen, false);
  const candidates = assess(screen, heads, saveGrid()), nomination = nominate(candidates);
  const validation = collect(confirmStart, config.selectCount, config.confirm, false);
  const {settings, mode, results} = confirm(nomination, validation, heads);
  return {format:"fleet-vetosave-v1", seed, trainStart, screenStart, confirmStart, historicalHashes, saveFeatures,
    targetWeights, ridge:config.ridge, ...heads, training:train.summary, screening:{...screen.summary, nomination, candidates},
    confirmation:{...validation.summary, mode, results}, settings, activeSettings:nomination.activeSettings};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2); assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/vetosave/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), file = new URL("fit-" + seed + ".json", dir), bytes = JSON.stringify(model) + "\n";
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "VetoSave checkpoint mismatch");
    console.log(mode, seed, model.training.natural, model.training.extra, model.screening.nomination, model.confirmation.mode, model.settings);
  }
}
