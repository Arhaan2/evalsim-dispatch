import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {FLEET_PAIRS} from "../../docs/lib/fleetweek.js";
import {bestFleetAction} from "../../docs/lib/fleetweek-planner.js";
import {closureActions, closureFrames} from "../../docs/lib/closure-world.js";
import {closureFrame} from "../../docs/lib/closure-planner.js";
import {makePrepositionPolicy} from "../../docs/lib/preposition-policy.js";
import {contextNames} from "../../docs/lib/reopenswitch-policy.js";
import {chooseVetoGuard, mixVetoEstimates, vetoGuardOdds, vetoGuardProposal, vetoTargets} from "../../docs/lib/vetoguard-policy.js";
import {solveFleetRidge} from "../fleetweek/fit.mjs";
import {lowerMean} from "../fridayreturn/fit.mjs";
import {config as previous, historicalHashes as ancestryHashes, stratum, visit, weights as ancestry} from "../fridayservice/fit.mjs";
export {visit, stratum};

export const historicalHashes = {...ancestryHashes, parent211:"818004ead417b2ea852c8af92607a77df51df02a8d7064a3f2f59a0890237492"};
const bytes = readFileSync(new URL("../../docs/data/fridayservice/aggregate-fit-211.json", import.meta.url));
assert.equal(createHash("sha256").update(bytes).digest("hex"), historicalHashes.parent211);
export const weights = {...ancestry, parent211:JSON.parse(bytes)};
export const config = {seeds:[73, 101, 211], base:1900000000, stride:5000000, selectionOffset:1000000, fitCount:16384, selectionCount:8192,
  families:previous.families, starts:previous.starts, durations:previous.durations, ridge:.005, naturalWeight:4,
  shares:[.5, 1], riskFloors:[.05, .2, .4], serviceCredits:[17, 34, 68, 136, 272], hurdles:[0, 5]};
const frozen = makePrepositionPolicy(weights.preposition101, weights);
const ordered = Array.from({length:9}, (_, i) => [Math.floor(i / 3), i % 3]);
const placement = pos => 3 * pos[0] + pos[1];
function morningPositions(tape) {
  let positions = [0, 1];
  for (let t = 0; t < 8; t++) {
    const obs = {...tape[t], positions}, menu = closureActions(obs), id = frozen(obs, menu);
    positions = menu.find(a => a.id === id).positions;
  }
  return positions;
}
function branch(am, afternoon) {
  const menu = closureActions({...afternoon, positions:am.positions});
  const id = bestFleetAction(menu, null), pm = menu.find(a => a.id === id);
  return {net:am.net + pm.net, service:am.served + pm.served, am:am.served, pm:pm.served};
}
export function vetoExamples(c, enrich) {
  const tape = closureFrames(c), am = tape[8], afternoon = tape[9];
  if (am.incident.status !== "reopened") return {reopened:false, rows:[]};
  const frame = closureFrame(am), candidates = new Map();
  function at(positions) {
    const obs = {...am, positions}, menu = closureActions(obs);
    const p = vetoGuardProposal({...frame, obs}, menu, weights);
    if (p.parentVeto) candidates.set(placement(positions), {p, menu});
  }
  let natural;
  if (enrich) {
    // Screen all nine ordered placements so a genuine on-path veto cannot
    // be skipped. Only the canonical six and actual ordered path enter the fit.
    for (const pos of ordered) at(pos);
    if (!candidates.size) return {reopened:true, rows:[]};
    natural = placement(morningPositions(tape));
  } else {
    const pos = morningPositions(tape); natural = placement(pos); at(pos);
  }
  const indices = enrich ? [...new Set([natural, ...FLEET_PAIRS.map(placement)])] : [natural];
  const rows = [];
  for (const i of indices) {
    if (!candidates.has(i)) continue;
    const {p, menu} = candidates.get(i);
    const accepted = branch(menu.find(a => a.id === p.alwaysId), afternoon);
    const vetoed = branch(menu.find(a => a.id === p.parent211Id), afternoon);
    const service = accepted.service - vetoed.service;
    const actual = {net:accepted.net - vetoed.net, service, risk:Number(service > 0),
      anyRisk:Number(accepted.am > vetoed.am || accepted.pm > vetoed.pm)};
    rows.push({p, actual, label:p.outcomes[p.rank.indexOf(afternoon.hub)], natural:i === natural,
      weight:i === natural ? config.naturalWeight : 1, group:stratum(c.family)});
  }
  return {reopened:true, rows};
}
function counts() {return {vetoes:0, lowerTotal:0, lostExact:0, swappedContracts:0};}
function note(summary, actual) {
  summary.vetoes++; summary.lowerTotal += actual.risk; summary.lostExact += actual.anyRisk;
  summary.swappedContracts += Number(actual.service === 0 && actual.anyRisk === 1);
}
export function collect(start, count, enrich) {
  const rows = [], summary = {weeks:0, reopened:0, natural:counts(), extraPlacements:counts(), totalWeight:0};
  visit(start, count, c => {
    const week = vetoExamples(c, enrich);
    summary.weeks++; summary.reopened += Number(week.reopened);
    for (const row of week.rows) {
      note(row.natural ? summary.natural : summary.extraPlacements, row.actual);
      summary.totalWeight += row.weight; rows.push(row);
    }
  });
  return {rows, summary};
}
export function fitCorrection(rows) {
  const n = contextNames.length, d = 2 * n;
  const gram = Array.from({length:d}, () => new Float64Array(d)), rhs = new Float64Array(d);
  let totalWeight = 0;
  for (const {p, label, weight} of rows) for (const name of vetoTargets) {
    const scale = name === "net" ? 34 : 1;
    const values = p.outcomes.map(o => o[name] / scale);
    const prior = p.prior.reduce((s, prob, k) => s + prob * values[k], 0);
    const x = [0, 1].flatMap(k => p.x.slice(0, n).map(v => v * (values[k] - values[2])));
    const y = label[name] / scale - prior;
    for (let i = 0; i < d; i++) {
      rhs[i] += weight * x[i] * y;
      for (let j = 0; j <= i; j++) gram[i][j] += weight * x[i] * x[j];
    }
    totalWeight += weight;
  }
  assert(totalWeight > 0);
  gram[0][0] += config.ridge * totalWeight;
  return solveFleetRidge(gram, [rhs], totalWeight, config.ridge)[0];
}
export function riskUpperQuartile(rows, model) {
  const risks = rows.filter(r => r.natural).map(({p}) => mixVetoEstimates(p, vetoGuardOdds(p, model), 1).risk).sort((a, b) => a - b);
  assert(risks.length > 0);
  return risks[Math.ceil(.75 * risks.length) - 1];
}
export function settingsGrid() {
  return config.shares.flatMap(share => config.riskFloors.flatMap(riskFloor => config.serviceCredits.flatMap(serviceCredit =>
    config.hurdles.map(hurdle => ({share, riskFloor, serviceCredit, hurdle})))));
}
const groupTotals = () => ({suppressed:0, kept:0, net:0, service:0});
const candidate = settings => ({settings, ...groupTotals(), netSquares:0, serviceSquares:0, serviceVsParent:0,
  netVsParent:0, groups:{established:groupTotals(), unchanged:groupTotals(), turning:groupTotals()}});
function record(c, row, suppressed) {
  const g = c.groups[row.group], {net, service} = row.actual;
  if (suppressed) {
    c.suppressed++; g.suppressed++; c.serviceVsParent += service; c.netVsParent += net;
  } else {
    c.kept++; g.kept++; c.net -= net; c.service -= service;
    g.net -= net; g.service -= service;
    c.netSquares += net ** 2; c.serviceSquares += service ** 2;
  }
}
function best(candidates, score) {
  return candidates.reduce((a, b) => {
    const l = score(a), r = score(b);
    for (let i = 0; i < l.length; i++) if (l[i] !== r[i]) return r[i] > l[i] ? b : a;
    return a;
  });
}
export function selectCandidate(candidates, emergency) {
  const supported = candidates.filter(c => c.suppressed >= 24 && c.kept >= 24 && Object.values(c.groups).every(g => g.suppressed >= 3));
  const economic = supported.filter(c => c.netLower > 0);
  const joint = economic.filter(c => c.serviceLower >= 0 && c.serviceVsParent > 0 &&
    [c.groups.unchanged, c.groups.turning].every(g => g.net >= 0 && g.service >= 0));
  let mode = "training-risk-quartile", winner = emergency;
  const first = c => [c.serviceLower, c.netLower];
  if (joint.length) {mode = "joint"; winner = best(joint, first);}
  else if (economic.length) {mode = "earnings-first"; winner = best(economic, first);}
  else if (supported.length) {
    mode = "closest-active"; winner = best(supported, c => [Math.min(c.netLower / 34, c.serviceLower), c.serviceLower, c.netLower]);
  }
  return {settings:winner.settings, mode, supported:supported.length, earningsSafe:economic.length, feasible:joint.length};
}
function select(data, model) {
  const candidates = settingsGrid().map(candidate);
  const byShare = config.shares.map(share => candidates.filter(c => c.settings.share === share));
  const emergency = candidate({riskOnly:true, share:1, riskFloor:model.riskQuartile});
  const scores = {prior:{risk:0, anyRisk:0}, fitted:{risk:0, anyRisk:0}};
  for (const row of data.rows) {
    const {p} = row, odds = vetoGuardOdds(p, model);
    const raw = mixVetoEstimates(p, p.prior, 0), trained = mixVetoEstimates(p, odds, 1);
    for (const key of ["risk", "anyRisk"]) {
      scores.prior[key] += (raw[key] - row.actual[key]) ** 2;
      scores.fitted[key] += (trained[key] - row.actual[key]) ** 2;
    }
    record(emergency, row, chooseVetoGuard(p, trained, emergency.settings) === p.alwaysId);
    for (const [i, share] of config.shares.entries()) {
      const estimate = share === 1 ? trained : mixVetoEstimates(p, odds, share);
      for (const c of byShare[i]) record(c, row, chooseVetoGuard(p, estimate, c.settings) === p.alwaysId);
    }
  }
  for (const c of [...candidates, emergency]) {
    c.netLower = lowerMean(c.net, c.netSquares, data.summary.weeks);
    c.serviceLower = lowerMean(c.service, c.serviceSquares, data.summary.weeks);
  }
  for (const s of Object.values(scores)) for (const key of Object.keys(s)) s[key] /= data.rows.length;
  const {settings, ...decision} = selectCandidate(candidates, emergency);
  return {settings, selection:{...data.summary, ...decision, riskBrier:scores, candidates, emergency}};
}
export function fit(seed) {
  const i = config.seeds.indexOf(seed); assert(i >= 0);
  const trainStart = config.base + i * config.stride, selectionStart = trainStart + config.selectionOffset;
  const train = collect(trainStart, config.fitCount, true), coefficients = fitCorrection(train.rows);
  const riskQuartile = riskUpperQuartile(train.rows, {coefficients});
  const result = select(collect(selectionStart, config.selectionCount, false), {coefficients, riskQuartile});
  return {format:"fleet-vetoguard-v1", seed, trainStart, selectionStart, historicalHashes, contextNames, ridge:config.ridge,
    naturalWeight:config.naturalWeight, training:train.summary, coefficients, riskQuartile, ...result};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, id] = process.argv.slice(2); assert(["--write", "--check"].includes(mode));
  const dir = new URL("../../docs/data/vetoguard/", import.meta.url);
  if (mode === "--write") mkdirSync(dir, {recursive:true});
  for (const seed of id === undefined ? config.seeds : [Number(id)]) {
    const model = fit(seed), bytes = JSON.stringify(model) + "\n", file = new URL("fit-" + seed + ".json", dir);
    if (mode === "--write") writeFileSync(file, bytes);
    else assert.equal(bytes, readFileSync(file, "utf8"), "Veto-risk checkpoint differs");
    console.log(mode, seed, model.training, model.selection.mode, model.selection.feasible, model.settings,
      model.selection.candidates.find(c => JSON.stringify(c.settings) === JSON.stringify(model.settings)) ?? model.selection.emergency);
  }
}
