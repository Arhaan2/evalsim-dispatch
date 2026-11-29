import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {FLEET_PAIRS} from "../../docs/lib/fleetweek.js";
import {bestFleetAction} from "../../docs/lib/fleetweek-planner.js";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {projectOdds} from "../../docs/lib/reopenswitch-policy.js";
import {contextDepths, forecastComponents, forecastContexts, forecastDefaultProposal, returnKeys} from "../../docs/lib/forecastdefault-policy.js";
import {FORECASTDEFAULT_SCREEN_PATTERNS, FORECASTDEFAULT_CONFIRM_PATTERNS} from "../../docs/lib/forecastdefault-training-markets.js";
import {config as old, historicalHashes as ancestryHashes, visit, weights as ancestry} from "../vetosave/fit.mjs";
import {assess, confirm, grid, nominate} from "./selection.mjs";

export const historicalHashes = {...ancestryHashes, save73:"3c8ddc4fd987a6d1f5cfa88f94f7228ad1ab10061c5f1742f170a03c4dbdbd79"};
const source = readFileSync(new URL("../../docs/data/vetosave/fit-73.json", import.meta.url));
assert.equal(createHash("sha256").update(source).digest("hex"), historicalHashes.save73);
export const weights = {...ancestry, save73:JSON.parse(source)};
export const config = {seeds:[73, 101, 211], base:2350000000, stride:15000000, worldCount:8192, returnCount:16384, selectCount:32768,
  returnOffset:2000000, screenOffset:5000000, confirmOffset:7000000, starts:old.starts, durations:old.durations,
  families:old.families, screen:Object.keys(FORECASTDEFAULT_SCREEN_PATTERNS), confirm:Object.keys(FORECASTDEFAULT_CONFIRM_PATTERNS), ridge:.002};
const prefix = makePrepositionPolicy(weights.preposition101, weights);
const ordered = Array.from({length:9}, (_, i) => [Math.floor(i / 3), i % 3]);
const posIndex = p => 3 * p[0] + p[1];
const canonical = FLEET_PAIRS.map(posIndex);

export function fitWorld(start) {
  const tables = contextDepths.map(() => ({})); let reopened = 0;
  visit(start, config.worldCount, config.families, c => {
    const tape = closureFrames(c), obs = tape[8];
    if (obs.incident.status !== "reopened") return;
    const keys = forecastContexts(obs), label = tape[9].hub; reopened++;
    for (const [h, levels] of keys.entries()) for (const [depth, key] of levels.entries()) {
      const cell = tables[depth][key] ??= [0, 0];
      cell[0]++; cell[1] += Number(h === label);
    }
  });
  return {weeks:config.worldCount * config.families.length, reopened, tables};
}
function reach(tape) {
  let positions = [0, 1];
  for (let epoch = 0; epoch < 8; epoch++) {
    const obs = {...tape[epoch], positions}, actions = closureActions(obs), id = prefix(obs, actions);
    positions = actions.find(a => a.id === id).positions;
  }
  return positions;
}
function finish(am, pmObs) {
  const menu = closureActions({...pmObs, positions:am.positions}), id = bestFleetAction(menu, null), action = menu.find(a => a.id === id);
  return {net:am.net + action.net, service:am.served + action.served};
}
export function examples(c, enrich) {
  const tape = closureFrames(c), am = tape[8];
  if (am.incident.status !== "reopened") return {reopened:false, rows:[]};
  const frame = closureFrame(am), map = new Map();
  function at(positions) {
    const obs = {...am, positions}, menu = closureActions(obs), proposal = forecastDefaultProposal({...frame, obs}, menu, weights);
    if (!proposal.eligible) return;
    const {otherId, forecastId, fromVeto, overrideOutcomes, forecastPrior, contexts} = proposal;
    const p = {eligible:true, otherId, forecastId, fromVeto, overrideOutcomes, forecastPrior, contexts};
    map.set(posIndex(positions), {p, menu});
  }
  let natural;
  if (enrich) {
    for (const pos of ordered) at(pos);
    if (!map.size) return {reopened:true, rows:[]};
    natural = posIndex(reach(tape));
  } else {const pos = reach(tape); natural = posIndex(pos); at(pos);}
  const rows = [];
  for (const i of enrich ? new Set([natural, ...canonical]) : [natural]) {
    if (!map.has(i)) continue;
    const {p, menu} = map.get(i);
    const b = finish(menu.find(a => a.id === p.forecastId), tape[9]), a = finish(menu.find(a => a.id === p.otherId), tape[9]);
    const net = a.net - b.net, service = a.service - b.service;
    rows.push({p, natural:i === natural, actual:{net, service, gain:Number(service > 0), loss:Number(service < 0)}});
  }
  return {reopened:true, rows};
}
const counts = () => ({eligible:0, fromVeto:0, fromTake:0, creditGains:0, serviceGains:0, serviceLosses:0, incumbentCatches:0});
export function collect(start, count, families, enrich) {
  const rows = [], summary = {weeks:0, reopened:0, natural:counts(), additional:counts()};
  visit(start, count, families, (c, j) => {
    const sample = examples(c, enrich); summary.weeks++; summary.reopened += Number(sample.reopened);
    for (const row of sample.rows) {
      const v = row.natural ? summary.natural : summary.additional;
      v.eligible++; v[row.p.fromVeto ? "fromVeto" : "fromTake"]++; v.creditGains += Number(row.actual.net > 0);
      v.serviceGains += row.actual.gain; v.serviceLosses += row.actual.loss; v.incumbentCatches += Number(!row.p.fromVeto && row.actual.loss);
      rows.push({...row, fold:Math.floor(j / 2) % 2, ending:j % 2});
    }
  });
  return {rows, summary};
}
const stats = () => ({gram:Array.from({length:5}, () => Array(5).fill(0)), rhs:Array(5).fill(0), weight:0, rows:0});
export function fitMixtures(rows, table) {
  const folds = Array.from({length:2}, () => ({fromVeto:stats(), fromTake:stats()}));
  for (const row of rows) {
    const s = folds[row.fold][row.p.fromVeto ? "fromVeto" : "fromTake"], components = forecastComponents(row.p, table);
    s.rows++;
    for (const key of returnKeys) {
      const weight = (row.natural ? 4 : 1) * (key === "loss" ? 2 : 1), scale = key === "net" ? 34 : 1;
      const x = components.map(v => v[key] / scale), y = row.actual[key] / scale;
      s.weight += weight;
      for (let a = 0; a < 5; a++) {
        s.rhs[a] += weight * x[a] * y;
        for (let b = 0; b < 5; b++) s.gram[a][b] += weight * x[a] * x[b];
      }
    }
  }
  const solve = parts => {
    const weight = parts.reduce((s, p) => s + p.weight, 0); assert(weight > 0);
    const rhs = Array.from({length:5}, (_, i) => parts.reduce((s, p) => s + p.rhs[i], 0) / weight);
    const gram = rhs.map((_, i) => rhs.map((__, j) => parts.reduce((s, p) => s + p.gram[i][j], 0) / weight));
    const step = 1 / (gram.reduce((s, r, i) => s + r[i], config.ridge));
    let mix = Array(5).fill(.2);
    for (let i = 0; i < 512; i++) {
      const gradient = gram.map((row, j) => row.reduce((s, x, k) => s + x * mix[k], -rhs[j]) + config.ridge * (mix[j] - .2));
      mix = projectOdds(mix.map((v, j) => v - step * gradient[j]));
    }
    // Allocate integer rounding units to keep the serialized vector on the simplex.
    const units = mix.map(v => Math.round(v * 1e8));
    units[mix.indexOf(Math.max(...mix))] += 1e8 - units.reduce((a, b) => a + b, 0);
    return units.map(v => v / 1e8);
  };
  const head = ss => ({fromVeto:solve(ss.map(s => s.fromVeto)), fromTake:solve(ss.map(s => s.fromTake))});
  return {full:head(folds), folds:folds.map(s => head([s])), foldRows:folds.map(s => [s.fromVeto.rows, s.fromTake.rows])};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0);
  const worldStart = config.base + i * config.stride, returnStart = worldStart + config.returnOffset;
  const screenStart = worldStart + config.screenOffset, confirmStart = worldStart + config.confirmOffset;
  const world = fitWorld(worldStart), train = collect(returnStart, config.returnCount, config.families, true);
  const model = {world, ...fitMixtures(train.rows, world.tables)};
  const screen = collect(screenStart, config.selectCount, config.screen, false), candidates = assess(screen, model, grid());
  const nomination = nominate(candidates), validation = collect(confirmStart, config.selectCount, config.confirm, false);
  const {results, settings, mode} = confirm(nomination, validation, model);
  return {format:"fleet-forecastdefault-v1", seed, historicalHashes, worldStart, returnStart, screenStart, confirmStart, ...model,
    training:train.summary, screening:{...screen.summary, candidates, nomination}, confirmation:{...validation.summary, results, mode},
    settings, diagnosticSettings:nomination.diagnosticSettings};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2); assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/forecastdefault/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const m = fit(seed), file = new URL("fit-" + seed + ".json", dir), bytes = JSON.stringify(m) + "\n";
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "forecast default checkpoint mismatch");
    console.log(mode, seed, m.confirmation.mode, m.screening.nomination, m.settings);
  }
}
