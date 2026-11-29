import {fleetWeekHubProjection} from "./fleetweek-planner.js";
import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {projectOdds} from "./reopenswitch-policy.js";
import {serviceProfile} from "./fridayservice-policy.js";
import {decideVetoGuard, vetoGuardProposal, vetoOutcomes} from "./vetoguard-policy.js";

export const hubFeatureNames = [
  "rolling-planner-hub-mass", "pm-call", "am-call", "thu-pm-call", "thu-am-call", "am-hub", "thu-pm-hub", "thu-am-hub",
  "early-hub-frequency", "early-bulletin-frequency", "morning-hub-frequency", "afternoon-hub-frequency",
  "pm-call-with-strong-bulletin", "planner-mass-with-strong-bulletin",
  "pm-agrees-with-am-call", "pm-agrees-with-am-hub", "pm-agrees-with-thu-pm-call",
  "am-call-agrees-with-am-hub", "am-hub-persists", "pm-call-times-past-accuracy", "am-hub-times-past-accuracy",
  "pm-call-times-hub-turnover", "am-hub-times-hub-turnover", "am-call-times-hub-turnover",
  "pm-call-times-bulletin-turnover", "am-hub-times-bulletin-turnover", "am-call-times-bulletin-turnover",
];
const top = row => row.indexOf(Math.max(...row));
const count = (list, h) => list.reduce((n, x) => n + Number(x === h), 0) / list.length;
const turnover = xs => xs.slice(1).reduce((s, x, i) => s + Number(x !== xs[i]), 0) / (xs.length - 1);

// All hubs are treated by the same coefficients. Centering per feature across
// the three depots preserves unit total mass before the simplex projection.
export function keepHubInputs(obs, providedPrior) {
  const prior = providedPrior ?? fleetWeekHubProjection(obs)[9].map((v, h) => .68 * v + .21 * Number(h === obs.hub) + .11 / 3);
  const calls = obs.forecast.map(top), hubs = [...obs.history.map(row => row.hub), obs.hub];
  const earlyHub = hubs.slice(0, 6), earlyCall = calls.slice(0, 6);
  const ams = hubs.filter((_, i) => i % 2 === 0), pms = hubs.filter((_, i) => i % 2 !== 0);
  const accuracy = hubs.slice(0, 8).reduce((s, h, t) => s + Number(h === calls[t]), 0) / 8;
  const hubTurns = turnover(hubs.slice(4, 9)), callTurns = turnover(calls.slice(4, 9));
  const strong = Number(obs.forecast[9][calls[9]] > .6);
  const x = [0, 1, 2].map(h => {
    const called = Number(h === calls[9]), amCall = Number(h === calls[8]), current = Number(h === obs.hub);
    return [prior[h], called, amCall, Number(h === calls[7]), Number(h === calls[6]), current, Number(h === hubs[7]), Number(h === hubs[6]),
      count(earlyHub, h), count(earlyCall, h), count(ams, h), count(pms, h), called * strong, prior[h] * strong,
      called * Number(calls[9] === calls[8]), called * Number(calls[9] === obs.hub), called * Number(calls[9] === calls[7]),
      current * Number(calls[8] === obs.hub), current * Number(obs.hub === hubs[7]), called * accuracy, current * accuracy,
      called * hubTurns, current * hubTurns, amCall * hubTurns, called * callTurns, current * callTurns, amCall * callTurns];
  });
  for (let j = 0; j < hubFeatureNames.length; j++) {
    const mean = (x[0][j] + x[1][j] + x[2][j]) / 3;
    for (let h = 0; h < 3; h++) x[h][j] -= mean;
  }
  return {x, prior};
}
export function forecastKeepHub(input, coefficients) {
  const raw = input.x.map((row, i) => row.reduce((s, v, j) => s + v * coefficients[j], input.prior[i]));
  return projectOdds(raw);
}
export function vetoKeepProposal(frame, menu, weights) {
  const p = vetoGuardProposal(frame, menu, weights);
  const guard73Id = decideVetoGuard(p, weights.guard73);
  if (!p.parentVeto) return {...p, guard73Id, world:null, paired:null};
  const accept = menu.find(a => a.id === p.alwaysId), veto = menu.find(a => a.id === p.parent211Id);
  const gain = serviceProfile(accept, veto), reverse = serviceProfile(veto, accept);
  const protectedContracts = vetoOutcomes(veto, accept, p.rank);
  const prior = Array(3);
  for (const [k, h] of p.rank.entries()) prior[h] = p.prior[k];
  const paired = [0, 1, 2].map(h => {
    const k = p.rank.indexOf(h), o = p.outcomes[k];
    return {net:o.net, service:o.service, harm:o.risk, protect:gain.conditional[h].saved,
      creditWin:gain.conditional[h].loss, creditLoss:reverse.conditional[h].loss,
      exactHarm:o.anyRisk, exactProtect:protectedContracts[k].anyRisk};
  });
  return {...p, guard73Id, world:keepHubInputs(frame.obs, prior), paired};
}
export function keepForecasts(p, model, options = {}) {
  return options.priorOnly ? [p.world.prior, p.world.prior, p.world.prior] :
    [model.full, ...model.folds].map(head => forecastKeepHub(p.world, head));
}
export function keepAdvantages(p, forecasts, share) {
  return forecasts.map(hub => {
    const mass = hub.map((v, h) => p.world.prior[h] + share * (v - p.world.prior[h]));
    return Object.fromEntries(Object.keys(p.paired[0]).map(k => [k, p.paired.reduce((s, o, h) => s + mass[h] * o[k], 0)]));
  });
}
export function keepEvidence(heads) {
  return Math.min(...heads.map(h => h.net / 34 + h.service + h.harm - h.protect));
}
export function chooseVetoKeep(p, heads, settings) {
  if (!p.parentVeto) return p.parent211Id;
  if (settings.evidenceOnly) return keepEvidence(heads) >= settings.threshold ? p.alwaysId : p.parent211Id;
  const considered = settings.conservative ? heads : [heads[0]];
  const undo = considered.every(r => r.net >= settings.minNet && r.service >= 0 && r.harm - r.protect >= settings.margin &&
    r.net + settings.deliveryCredit * r.service > 0);
  return undo ? p.alwaysId : p.parent211Id;
}
export function decideVetoKeep(p, model, options = {}) {
  if (!p.parentVeto || options.keepParent) return p.parent211Id;
  return chooseVetoKeep(p, keepAdvantages(p, keepForecasts(p, model, options), model.settings.share), model.settings);
}
export function makeVetoKeepPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideVetoKeep(vetoKeepProposal(closureFrame(obs), menu, weights), model, options);
}
