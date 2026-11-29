import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {VETOKEEP_SELECTION_PATTERNS, VETOKEEP_TRAIN_PATTERNS} from "../../docs/lib/vetokeep-training-markets.js";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {chooseVetoKeep, forecastKeepHub, hubFeatureNames, keepAdvantages, keepEvidence, keepForecasts,
  keepHubInputs, vetoKeepProposal} from "../../docs/lib/vetokeep-policy.js";
import {solveFleetRidge} from "../fleetweek/fit.mjs";
import {lowerMean} from "../fridayreturn/fit.mjs";
import {config as previous, historicalHashes as ancestryHashes, weights as ancestry} from "../vetoguard/fit.mjs";

export const historicalHashes = {...ancestryHashes, guard73:"0ee0608b27504beae3ce8552537c4a7ada6dcf9b090cb713524fb55593e5bca8"};
const source = readFileSync(new URL("../../docs/data/vetoguard/fit-73.json", import.meta.url));
assert.equal(createHash("sha256").update(source).digest("hex"), historicalHashes.guard73);
export const weights = {...ancestry, guard73:JSON.parse(source)};
export const config = {seeds:[73, 101, 211], base:2000000000, stride:5000000, selectionOffset:1000000, calibrationOffset:2000000,
  fitCount:8192, selectionCount:32768, calibrationCount:2048,
  families:[...previous.families, ...Object.keys(VETOKEEP_TRAIN_PATTERNS)], heldFamilies:Object.keys(VETOKEEP_SELECTION_PATTERNS),
  starts:previous.starts, durations:previous.durations, ridge:.002, shares:[.5, 1], minNets:[-6, 0, 3], margins:[0, .1], deliveryCredits:[0, 34, 136]};
export function visit(start, count, families, consume) {
  for (const [j, family] of families.entries()) for (let i = 0; i < count; i++) {
    consume({family, seed:start + j * count + i, closure:{starts:config.starts, durations:config.durations}}, j);
  }
}
const d = hubFeatureNames.length;
function sufficientStats() {return {n:0, gram:Array.from({length:d}, () => new Float64Array(d)), rhs:new Float64Array(d)};}
function tally(stats, input, label) {
  for (let h = 0; h < 3; h++) {
    const x = input.x[h], y = Number(label === h) - input.prior[h];
    for (let j = 0; j < d; j++) {
      stats.rhs[j] += x[j] * y;
      for (let k = 0; k <= j; k++) stats.gram[j][k] += x[j] * x[k];
    }
  }
  stats.n += 3;
}
function solve(list) {
  const sum = sufficientStats();
  for (const stats of list) {
    sum.n += stats.n;
    for (let j = 0; j < d; j++) {
      sum.rhs[j] += stats.rhs[j];
      for (let k = 0; k <= j; k++) sum.gram[j][k] += stats.gram[j][k];
    }
  }
  assert(sum.n > 0);
  sum.gram[0][0] += sum.n * config.ridge;
  return solveFleetRidge(sum.gram, [sum.rhs], sum.n, config.ridge)[0];
}
function train(start) {
  const folds = [sufficientStats(), sufficientStats()];
  visit(start, config.fitCount, config.families, (c, j) => {
    const obs = closureFrames(c);
    if (obs[8].incident.status === "reopened") tally(folds[Math.floor(j / 2) % 2], keepHubInputs(obs[8]), obs[9].hub);
  });
  return {full:solve(folds), folds:folds.map(f => solve([f])),
    training:{weeks:config.fitCount * config.families.length, reopened:folds.reduce((s, f) => s + f.n / 3, 0),
      foldWeeks:folds.map(f => f.n / 3), families:config.families.length}};
}
const frozen = makePrepositionPolicy(weights.preposition101, weights);
function finish(am, pmObs) {
  const obs = {...pmObs, positions:am.positions}, menu = closureActions(obs);
  const id = frozen(obs, menu), pm = menu.find(a => a.id === id);
  return {net:am.net + pm.net, am:am.served, pm:pm.served};
}
export function naturalWeek(c) {
  const tape = closureFrames(c);
  if (tape[8].incident.status !== "reopened") return null;
  let positions = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions}, menu = closureActions(obs), id = frozen(obs, menu);
    positions = menu.find(a => a.id === id).positions;
  }
  const am = {...tape[8], positions}, menu = closureActions(am);
  const p = vetoKeepProposal(closureFrame(am), menu, weights), label = tape[9].hub;
  if (!p.parentVeto) return {input:keepHubInputs(am), label};
  const accept = finish(menu.find(a => a.id === p.alwaysId), tape[9]);
  const veto = finish(menu.find(a => a.id === p.parent211Id), tape[9]);
  const service = accept.am + accept.pm - veto.am - veto.pm;
  return {input:p.world, label, p, net:accept.net - veto.net, service, harm:Number(service > 0), protect:Number(service < 0),
    guardUndid:p.guard73Id === p.alwaysId};
}
function calibrate(start, model) {
  const scores = [];
  visit(start, config.calibrationCount, config.families, c => {
    const row = naturalWeek(c);
    if (row?.p) scores.push(keepEvidence(keepAdvantages(row.p, keepForecasts(row.p, model), 1)));
  });
  assert(scores.length > 0); scores.sort((a, b) => a - b);
  return {weeks:config.calibrationCount * config.families.length, vetoes:scores.length, threshold:scores[Math.ceil(.8 * scores.length) - 1]};
}
export function settingsGrid() {
  return [false, true].flatMap(conservative => config.shares.flatMap(share => config.minNets.flatMap(minNet =>
    config.margins.flatMap(margin => config.deliveryCredits.map(deliveryCredit => ({conservative, share, minNet, margin, deliveryCredit}))))));
}
const groupTotals = () => ({undone:0, netParent:0, serviceParent:0});
const candidate = settings => ({settings, undone:0, kept:0, netParent:0, serviceParent:0, netAlways:0, serviceAlways:0,
  netParentSq:0, serviceParentSq:0, netAlwaysSq:0, serviceAlwaysSq:0, netGuard:0, serviceGuard:0,
  groups:{unchanged:groupTotals(), turning:groupTotals()}});
function record(c, row, undo, group) {
  const {net, service} = row, g = c.groups[group];
  if (undo) {
    c.undone++; g.undone++; c.netParent += net; c.serviceParent += service;
    g.netParent += net; g.serviceParent += service; c.netParentSq += net * net; c.serviceParentSq += service * service;
  } else {
    c.kept++; c.netAlways -= net; c.serviceAlways -= service;
    c.netAlwaysSq += net * net; c.serviceAlwaysSq += service * service;
  }
  const d = Number(undo) - Number(row.guardUndid); c.netGuard += d * net; c.serviceGuard += d * service;
}
function best(rows, score) {
  return rows.reduce((a, b) => {
    const l = score(a), r = score(b);
    for (let i = 0; i < l.length; i++) if (r[i] !== l[i]) return r[i] > l[i] ? b : a;
    return a;
  });
}
export function selectCandidate(candidates, emergency) {
  const supported = candidates.filter(c => c.undone >= 24 && c.kept >= 24 && Object.values(c.groups).every(g => g.undone >= 5));
  const preserved = supported.filter(c => c.netAlwaysLower > 0 && c.serviceParentLower >= 0);
  const joint = preserved.filter(c => c.netParentLower > 0 && c.serviceAlwaysLower > 0 &&
    Object.values(c.groups).every(g => g.netParent >= 0 && g.serviceParent >= 0));
  let selected = emergency, mode = "calibrated-evidence";
  const parent = c => [c.netParentLower, c.serviceParentLower];
  if (joint.length) {selected = best(joint, parent); mode = "joint";}
  else if (preserved.length) {selected = best(preserved, parent); mode = "retention-first";}
  else if (supported.length) {mode = "closest-active"; selected = best(supported, c =>
    [Math.min(c.netParentLower / 34, c.serviceParentLower, c.netAlwaysLower / 34, c.serviceAlwaysLower), ...parent(c)]);}
  return {settings:selected.settings, mode, feasible:joint.length, retained:preserved.length, supported:supported.length};
}
const forecastNames = ["prior", "full", "fold0", "fold1", "selectedBlend"];
const emptyScores = () => ({n:0, ...Object.fromEntries(forecastNames.map(k => [k, 0])), halfBlend:0});
const brier = (mass, actual) => mass.reduce((s, p, h) => s + (p - Number(h === actual)) ** 2, 0);
function scoreForecast(s, prior, forecasts, label) {
  s.n++; s.prior += brier(prior, label); s.full += brier(forecasts[0], label);
  s.fold0 += brier(forecasts[1], label); s.fold1 += brier(forecasts[2], label);
  s.halfBlend += brier(prior.map((p, h) => .5 * (p + forecasts[0][h])), label);
}
function finalize(s, share) {
  assert(s.n > 0);
  s.selectedBlend = share === .5 ? s.halfBlend : s.full;
  for (const k of [...forecastNames, "halfBlend"]) s[k] /= s.n;
}
function select(start, model, calibration) {
  const candidates = settingsGrid().map(candidate), emergency = candidate({evidenceOnly:true, share:1, threshold:calibration.threshold});
  const byShare = config.shares.map(share => candidates.filter(c => c.settings.share === share));
  const scores = {reopened:emptyScores(), parentVeto:emptyScores()}, weeks = config.heldFamilies.length * config.selectionCount;
  visit(start, config.selectionCount, config.heldFamilies, (c, j) => {
    const row = naturalWeek(c);
    if (!row) return;
    const forecasts = [model.full, ...model.folds].map(head => forecastKeepHub(row.input, head));
    scoreForecast(scores.reopened, row.input.prior, forecasts, row.label);
    if (!row.p) return;
    const group = j % 2 === 0 ? "unchanged" : "turning";
    scoreForecast(scores.parentVeto, row.input.prior, forecasts, row.label);
    for (const [i, share] of config.shares.entries()) {
      const values = keepAdvantages(row.p, forecasts, share);
      for (const r of byShare[i]) record(r, row, chooseVetoKeep(row.p, values, r.settings) === row.p.alwaysId, group);
      if (share === 1) record(emergency, row, chooseVetoKeep(row.p, values, emergency.settings) === row.p.alwaysId, group);
    }
  });
  for (const c of [...candidates, emergency]) for (const k of ["netParent", "serviceParent", "netAlways", "serviceAlways"]) {
    c[k + "Lower"] = lowerMean(c[k], c[k + "Sq"], weeks);
  }
  const {settings, ...decision} = selectCandidate(candidates, emergency);
  for (const s of Object.values(scores)) finalize(s, settings.share);
  return {settings, selection:{weeks, families:config.heldFamilies.length, ...decision, scores, candidates, emergency}};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0);
  const trainStart = config.base + i * config.stride, calibrationStart = trainStart + config.calibrationOffset;
  const selectionStart = trainStart + config.selectionOffset, model = train(trainStart);
  const calibration = calibrate(calibrationStart, model);
  return {format:"fleet-vetokeep-v1", seed, trainStart, calibrationStart, selectionStart, historicalHashes, hubFeatureNames,
    ridge:config.ridge, ...model, calibration, ...select(selectionStart, model, calibration)};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2); assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/vetokeep/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), file = new URL("fit-" + seed + ".json", dir), bytes = JSON.stringify(model) + "\n";
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "VetoKeep checkpoint mismatch");
    console.log(mode, seed, model.training, model.selection.mode, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)) ?? model.selection.emergency);
  }
}
