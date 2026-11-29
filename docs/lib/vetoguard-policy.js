import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {contextNames, projectOdds} from "./reopenswitch-policy.js";
import {fridayServiceProposal, serviceProfile} from "./fridayservice-policy.js";
import {decideAggregateFriday} from "./fridayservice-aggregate-policy.js";

export const vetoTargets = ["net", "service", "risk", "anyRisk"];
export function vetoOutcomes(accept, veto, rank) {
  const paired = serviceProfile(accept, veto).conditional;
  // A missed AM pickup is already observable. Otherwise a lost individual
  // contract means the accepted move serves the PM order and the veto does not.
  const pm = accept.served > veto.served ? null :
    serviceProfile({...accept, served:0}, {...veto, served:0}).conditional;
  return rank.map(h => ({net:-paired[h].net, service:-paired[h].service,
    risk:paired[h].missed, anyRisk:pm ? pm[h].missed : 1}));
}
export function vetoGuardProposal(frame, menu, weights) {
  const current = fridayServiceProposal(frame, menu, weights);
  const parent211Id = decideAggregateFriday(current, weights.parent211);
  const parentVeto = current.disagreement && parent211Id === current.defaultId;
  const p = {...current, parent211Id, parentVeto, outcomes:null};
  if (!parentVeto) return p;
  const accept = menu.find(a => a.id === p.alwaysId), veto = menu.find(a => a.id === parent211Id);
  p.outcomes = vetoOutcomes(accept, veto, p.rank);
  return p;
}
export function vetoGuardOdds(p, model) {
  const n = contextNames.length, raw = [...p.prior];
  for (let k = 0; k < 2; k++) {
    let change = 0;
    for (let j = 0; j < n; j++) change += p.x[j] * model.coefficients[k * n + j];
    raw[k] += change; raw[2] -= change;
  }
  return projectOdds(raw);
}
export function mixVetoEstimates(p, odds, share) {
  const mass = p.prior.map((prior, i) => prior + share * (odds[i] - prior));
  return Object.fromEntries(vetoTargets.map(k => [k, p.outcomes.reduce((s, row, i) => s + mass[i] * row[k], 0)]));
}
export function vetoGuardEstimates(p, model, options = {}) {
  if (!p.parentVeto) return null;
  const odds = options.priorOnly ? p.prior : vetoGuardOdds(p, model);
  return mixVetoEstimates(p, odds, model.settings.share);
}
export function chooseVetoGuard(p, estimate, settings) {
  if (!p.parentVeto) return p.parent211Id;
  if (settings.riskOnly) return estimate.risk >= settings.riskFloor ? p.alwaysId : p.parent211Id;
  const utility = estimate.net + settings.serviceCredit * estimate.service;
  return estimate.risk >= settings.riskFloor && estimate.service >= 0 && utility > settings.hurdle ? p.alwaysId : p.parent211Id;
}
export function decideVetoGuard(p, model, options = {}) {
  if (!p.parentVeto || options.keepParent) return p.parent211Id;
  return chooseVetoGuard(p, vetoGuardEstimates(p, model, options), model.settings);
}
export function makeVetoGuardPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideVetoGuard(vetoGuardProposal(closureFrame(obs), menu, weights), model, options);
}
