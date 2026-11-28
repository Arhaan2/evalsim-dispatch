import {fleetWeekBoardScenarios} from "./fleetweek.js";
import {bestFleetAction, fleetWeekHubProjection} from "./fleetweek-planner.js";
import {closureActions, closureProbabilities} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {decisionFromProposal, prepositionProposal} from "./preposition-policy.js";

export const shrinkCount = 128;
export const isReturnDecision = obs => obs.epoch === 8 && ["closed", "reopened"].includes(obs.incident?.status);
const leader = row => row.indexOf(Math.max(...row));
const placement = pair => pair[0] * 3 + pair[1];

export function beliefKeys(obs) {
  const pm = obs.forecast[9], rank = [0, 1, 2].sort((a, b) => pm[b] - pm[a]);
  const ordinal = h => rank.indexOf(h);
  const short = [pm[rank[0]], ordinal(obs.hub)];
  const medium = [...short, ordinal(leader(obs.forecast[8])), ordinal(obs.history[7].hub)];
  const recent = [obs.history[6].hub, obs.history[7].hub, obs.hub];
  const detailed = [...medium, ordinal(leader(obs.forecast[7])), ordinal(obs.history[6].hub),
    recent.filter(h => h === rank[0]).length];
  const {status, start, update} = obs.incident;
  return {rank, hubs:[short, medium, detailed].map(parts => parts.join("/")),
    repair:[status, start, update ?? "none"].join("/")};
}

export function publicReturnInputs(obs) {
  const projected = fleetWeekHubProjection(obs)[9];
  return {...beliefKeys(obs), hubPrior:projected.map((p, h) => .68 * p + .21 * Number(h === obs.hub) + .11 / 3),
    closedPrior:closureProbabilities(obs)[9], depot:obs.incident.depot};
}

export function learnedBeliefs(inputs, model) {
  const {rank, hubs, repair, hubPrior, closedPrior} = inputs;
  let ranks = rank.map(h => hubPrior[h]);
  for (const [i, key] of hubs.entries()) {
    const counts = model.hubCounts[i][key];
    if (counts) {
      const denominator = counts.reduce((s, n) => s + n, shrinkCount);
      ranks = ranks.map((prior, k) => (counts[k] + shrinkCount * prior) / denominator);
    }
  }
  const hub = [0, 0, 0];
  for (const [k, h] of rank.entries()) hub[h] = ranks[k];
  const c = model.repairCounts[repair];
  const closed = c ? (c[1] + shrinkCount * closedPrior) / (c[0] + c[1] + shrinkCount) : closedPrior;
  return {hub, closed};
}

// Integrate the fare and layout distribution after observing the final board,
// independently for each ordered truck placement and each possible PM status.
// With no remaining rounds, the frozen dispatcher maximizes immediate net and
// breaks equal rewards by signed service, then empty miles, then menu order.
const terminalCache = new Map();
export function terminalByHub(depot = null) {
  if (terminalCache.has(depot)) return terminalCache.get(depot);
  const table = Array.from({length:9}, (_, k) => {
    const positions = [Math.floor(k / 3), k % 3];
    const values = Array.from({length:3}, () => ({net:0, service:0}));
    for (const board of fleetWeekBoardScenarios(9)) {
      const incident = depot === null ? {status:"reopened"} : {status:"closed", depot};
      const menu = closureActions({positions, orders:board.orders, incident});
      const id = bestFleetAction(menu, null), chosen = menu.find(a => a.id === id);
      values[board.hub].net += board.weight * chosen.net;
      values[board.hub].service += board.weight * chosen.served;
    }
    return values;
  });
  terminalCache.set(depot, table);
  return table;
}

export function fridayReturnProposal(frame, menu, weights) {
  const p = prepositionProposal(frame, menu, weights), fit101Id = decisionFromProposal(p, weights.preposition101).chosenId;
  return {eligible:isReturnDecision(frame.obs), warning:p.warning, defaultId:fit101Id, fit101Id,
    fit211Id:decisionFromProposal(p, weights.preposition211).chosenId, parentId:p.parentId, plannerId:p.plannerId,
    shortId:p.shortId, constantId:p.constantId, menu,
    inputs:isReturnDecision(frame.obs) ? publicReturnInputs(frame.obs) : null};
}
export function returnActionValues(p, learned, blend) {
  const {hubPrior, closedPrior, depot} = p.inputs;
  const hub = hubPrior.map((prior, h) => prior + blend * (learned.hub[h] - prior));
  const closed = closedPrior + blend * (learned.closed - closedPrior);
  const openValues = terminalByHub(), shutValues = terminalByHub(depot);
  const tails = openValues.map((byHub, i) => {
    let net = 0, service = 0;
    for (const [h, open] of byHub.entries()) {
      const shut = shutValues[i][h];
      net += hub[h] * (open.net + closed * (shut.net - open.net));
      service += hub[h] * (open.service + closed * (shut.service - open.service));
    }
    return {net, service};
  });
  return p.menu.map(action => {
    const tail = tails[placement(action.positions)];
    return {id:action.id, net:action.net + tail.net, service:action.served + tail.service};
  });
}
export function chooseFridayReturn(defaultId, values, settings) {
  if (settings.alwaysDefault) return defaultId;
  const primary = values.find(a => a.id === defaultId);
  let best = defaultId, gain = 0;
  for (const action of values) {
    const netGain = action.net - primary.net;
    if (netGain < settings.hurdle) continue;
    const utility = netGain + settings.serviceCredit * (action.service - primary.service);
    if (utility > gain) {best = action.id; gain = utility;}
  }
  return best;
}
export function decideFridayReturn(p, model, options = {}) {
  if (!p.eligible || options.alwaysDefault || model.settings.alwaysDefault) return p.defaultId;
  const blend = options.plannerBeliefs ? 0 : model.settings.blend;
  const learned = blend === 0 ? {hub:p.inputs.hubPrior, closed:p.inputs.closedPrior} : learnedBeliefs(p.inputs, model);
  return chooseFridayReturn(p.defaultId, returnActionValues(p, learned, blend), model.settings);
}
export function makeFridayReturnPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideFridayReturn(fridayReturnProposal(closureFrame(obs), menu, weights), model, options);
}
