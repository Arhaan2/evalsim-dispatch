import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {decideFridayReturn, fridayReturnProposal, terminalByHub} from "./fridayreturn-policy.js";

export const contextNames = ["constant","strong-pm-bulletin","am-hub-first","am-hub-second",
  "am-call-first","am-call-second","thursday-pm-hub-first","thursday-pm-hub-second",
  "thursday-pm-call-first","thursday-pm-call-second","planner-first","planner-second"];
const leader = row => row.indexOf(Math.max(...row));
const positionIndex = p => 3 * p[0] + p[1];

export function reopenSwitchProposal(frame, menu, weights) {
  const p = fridayReturnProposal(frame, menu, weights);
  const eligible = frame.obs.epoch === 8 && frame.obs.incident?.status === "reopened";
  const return73Id = decideFridayReturn(p, weights.return73), challengerId = eligible ? return73Id : p.defaultId;
  const metadata = {eligible, disagreement:challengerId !== p.defaultId, defaultId:p.defaultId, challengerId, return73Id,
    fit101Id:p.fit101Id, fit211Id:p.fit211Id, parentId:p.parentId, plannerId:p.plannerId, shortId:p.shortId, constantId:p.constantId};
  if (!metadata.disagreement) return {...metadata, x:null};
  const obs = frame.obs, {rank, hubPrior} = p.inputs;
  const prior = rank.map(h => hubPrior[h]);
  const x = [1, Number(obs.forecast[9][rank[0]] > .6)];
  for (const h of [obs.hub, leader(obs.forecast[8]), obs.history[7].hub, leader(obs.forecast[7])]) {
    x.push(Number(h === rank[0]), Number(h === rank[1]));
  }
  x.push(prior[0], prior[1]);
  const before = menu.find(a => a.id === p.defaultId), after = menu.find(a => a.id === challengerId);
  const terminal = terminalByHub();
  const oldPM = terminal[positionIndex(before.positions)], newPM = terminal[positionIndex(after.positions)];
  const difference = key => rank.map(h => newPM[h][key] - oldPM[h][key]);
  return {...metadata, x, prior, rank, immediate:{net:after.net - before.net, service:after.served - before.served},
    terminal:{net:difference("net"), service:difference("service")}};
}

// Euclidean projection onto nonnegative probabilities summing to one. The
// unconstrained ridge corrections may otherwise assign negative mass.
export function projectOdds(values) {
  const sorted = [...values].sort((a, b) => b - a);
  let sum = 0, threshold = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i];
    const gap = (sum - 1) / (i + 1);
    if (sorted[i] > gap) threshold = gap;
  }
  return values.map(v => Math.max(0, v - threshold));
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export function fittedOdds(p, model) {
  const n = p.x.length, coefs = model.coefficients;
  let first = 0, second = 0;
  for (let j = 0; j < n; j++) {first += p.x[j] * coefs[j]; second += p.x[j] * coefs[n + j];}
  return projectOdds([p.prior[0] + first, p.prior[1] + second, p.prior[2] - first - second]);
}
export function switchEstimates(p, odds, blend) {
  const mass = p.prior.map((v, i) => v + blend * (odds[i] - v));
  return {net:p.immediate.net + dot(p.terminal.net, mass), service:p.immediate.service + dot(p.terminal.service, mass)};
}
export function chooseReopenSwitch(p, estimate, settings) {
  if (settings.alwaysDefault || (settings.protectAM && p.immediate.service < 0)) return p.defaultId;
  return estimate.net > settings.netHurdle && estimate.service >= settings.minService ? p.challengerId : p.defaultId;
}
export function decideReopenSwitch(p, model, options = {}) {
  if (!p.disagreement || options.alwaysDefault) return p.defaultId;
  if (options.alwaysAccept) return p.challengerId;
  if (model.settings.alwaysDefault) return p.defaultId;
  const odds = options.plannerBeliefs ? p.prior : fittedOdds(p, model);
  return chooseReopenSwitch(p, switchEstimates(p, odds, model.settings.blend), model.settings);
}
export function makeReopenSwitchPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideReopenSwitch(reopenSwitchProposal(closureFrame(obs), menu, weights), model, options);
}
