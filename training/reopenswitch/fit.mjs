import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseReopenSwitch, contextNames, fittedOdds, reopenSwitchProposal, switchEstimates} from "../../docs/lib/reopenswitch-policy.js";
import {REOPENSWITCH_TRAIN_PATTERNS} from "../../docs/lib/reopenswitch-training-markets.js";
import {solveFleetRidge} from "../fleetweek/fit.mjs";
import {config as previous, lowerMean, weights as ancestry} from "../fridayreturn/fit.mjs";
import {historicalHashes as earlierHashes} from "../fridayguard/fit.mjs";

const raw = readFileSync(new URL("../../docs/data/fridayreturn/fit-73.json", import.meta.url));
export const historicalHashes = {...earlierHashes, return73:"2deb7689544704bf3f16782e14c7535d2008faa37572b958144b8b61eb170682"};
assert.equal(createHash("sha256").update(raw).digest("hex"), historicalHashes.return73);
export const weights = {...ancestry, return73:JSON.parse(raw)};
const synthetic = Object.keys(REOPENSWITCH_TRAIN_PATTERNS);
export const config = {seeds:[73, 101, 211], base:1600000000, stride:5000000, selectionOffset:1000000,
  fitCount:8192, selectionCount:4096, families:[...previous.families, ...synthetic],
  starts:[3, 5, 7], durations:[1, 2, 3, 4, 4, 5, 5], ridge:.005,
  blends:[.5, 1], netHurdles:[0, 1, 3, 6], minService:[0, .025, .1], protectAM:[false, true]};
export function visit(start, count, consume) {
  for (const [i, family] of config.families.entries()) for (let j = 0; j < count; j++) {
    consume({seed:start + i * count + j, family, closure:{starts:config.starts, durations:config.durations}});
  }
}
export function stratum(family) {
  const sequence = REOPENSWITCH_TRAIN_PATTERNS[family];
  return !sequence ? "established" : sequence[8] === sequence[9] ? "unchanged" : "turning";
}
const incumbent = makePrepositionPolicy(weights.preposition101, weights);

export function pairedWeek(c) {
  const tape = closureFrames(c);
  if (tape[8].incident.status !== "reopened") return {reopened:false};
  let positions = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions}, menu = closureActions(obs);
    const id = incumbent(obs, menu); positions = menu.find(a => a.id === id).positions;
  }
  const obs = {...tape[8], positions}, menu = closureActions(obs), p = reopenSwitchProposal(closureFrame(obs), menu, weights);
  if (!p.disagreement) return {reopened:true};
  function outcome(id) {
    const am = menu.find(action => action.id === id), pmObs = {...tape[9], positions:am.positions};
    const pmMenu = closureActions(pmObs), pmId = incumbent(pmObs, pmMenu);
    const pm = pmMenu.find(action => action.id === pmId);
    return {net:am.net + pm.net, service:am.served + pm.served};
  }
  const a = outcome(p.challengerId), b = outcome(p.defaultId);
  return {reopened:true, p, net:a.net - b.net, service:a.service - b.service};
}
function collect(start, count) {
  const rows = [], summary = {weeks:0, reopened:0, disagreements:0};
  visit(start, count, c => {
    const week = pairedWeek(c);
    summary.weeks++; summary.reopened += Number(week.reopened);
    if (week.p) {rows.push({...week, group:stratum(c.family)}); summary.disagreements++;}
  });
  return {rows, summary};
}

// Increasing probability for either ranked hub takes mass from rank three.
// Paired action returns directly supervise that redistribution through the
// difference in conditional freight values for the affected placements.
export function regressionRow(row, name) {
  const {p} = row, unit = name === "net" ? 34 : 1, values = p.terminal[name];
  const initial = values.reduce((s, v, k) => s + v * p.prior[k], p.immediate[name]);
  const x = [0, 1].flatMap(k => p.x.map(v => v * (values[k] - values[2]) / unit));
  return {x, y:(row[name] - initial) / unit};
}
export function fitCoefficients(rows) {
  assert(rows.length > 0, "No reopened Friday action disagreements");
  const dimension = 2 * contextNames.length, gram = Array.from({length:dimension}, () => new Float64Array(dimension));
  const rhs = new Float64Array(dimension);
  for (const row of rows) for (const outcome of ["net", "service"]) {
    const {x, y} = regressionRow(row, outcome);
    for (let i = 0; i < dimension; i++) {
      rhs[i] += x[i] * y;
      for (let j = 0; j <= i; j++) gram[i][j] += x[i] * x[j];
    }
  }
  const n = 2 * rows.length;
  // The lab solver exempts column zero as an intercept. Here every parameter
  // is a coefficient of return differences, including the first one.
  gram[0][0] += config.ridge * n;
  return solveFleetRidge(gram, [rhs], n, config.ridge)[0];
}
export function settingsGrid() {
  return config.blends.flatMap(blend => config.netHurdles.flatMap(netHurdle =>
    config.minService.flatMap(minService => config.protectAM.map(protectAM => ({blend, netHurdle, minService, protectAM})))));
}
const emptyGroup = () => ({changed:0, net:0, service:0});
export function selectCandidate(candidates) {
  const feasible = candidates.filter(c => c.changed > 0 && c.service > 0 && c.netLower >= 0 && c.serviceLower >= 0 &&
    ["unchanged", "turning"].every(k => c.groups[k].net >= 0 && c.groups[k].service >= 0));
  if (!feasible.length) return {mode:"always-default", feasible:0,
    settings:{alwaysDefault:true, blend:0, netHurdle:0, minService:0, protectAM:false}};
  const chosen = feasible.reduce((a, b) => b.netLower > a.netLower ||
    (b.netLower === a.netLower && b.serviceLower > a.serviceLower) ? b : a);
  return {mode:"selected", feasible:feasible.length, settings:chosen.settings};
}
function select(data, model) {
  const candidates = settingsGrid().map(settings => ({settings, changed:0, net:0, service:0, netSquares:0, serviceSquares:0,
    groups:{established:emptyGroup(), unchanged:emptyGroup(), turning:emptyGroup()}}));
  const byBlend = config.blends.map(blend => candidates.filter(c => c.settings.blend === blend));
  for (const {p, net, service, group} of data.rows) {
    const odds = fittedOdds(p, model);
    for (const [i, blend] of config.blends.entries()) {
      const estimate = switchEstimates(p, odds, blend);
      for (const row of byBlend[i]) {
        if (chooseReopenSwitch(p, estimate, row.settings) === p.defaultId) continue;
        row.changed++; row.net += net; row.service += service;
        row.netSquares += net * net; row.serviceSquares += service * service;
        const stratum = row.groups[group];
        stratum.changed++; stratum.net += net; stratum.service += service;
      }
    }
  }
  for (const c of candidates) {
    c.netLower = lowerMean(c.net, c.netSquares, data.summary.weeks);
    c.serviceLower = lowerMean(c.service, c.serviceSquares, data.summary.weeks);
  }
  const {settings, ...result} = selectCandidate(candidates);
  return {settings, selection:{...data.summary, ...result, candidates}};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0, "Unknown fit ID");
  const trainStart = config.base + i * config.stride, selectionStart = trainStart + config.selectionOffset;
  const training = collect(trainStart, config.fitCount), coefficients = fitCoefficients(training.rows);
  const selection = collect(selectionStart, config.selectionCount);
  return {format:"fleet-reopenswitch-v1", seed, historicalHashes, trainStart, selectionStart, contextNames,
    ridge:config.ridge, coefficients, training:training.summary, ...select(selection, {coefficients})};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2);
  assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/reopenswitch/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), bytes = JSON.stringify(model) + "\n", file = new URL("fit-" + seed + ".json", dir);
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "Checkpoint differs");
    console.log(mode, seed, model.training, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)));
  }
}
