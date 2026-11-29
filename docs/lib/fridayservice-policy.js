import {fleetWeekBoardScenarios} from "./fleetweek.js";
import {bestFleetAction} from "./fleetweek-planner.js";
import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {treeValue} from "./longmove-policy.js";
import {contextNames, decideReopenSwitch, fittedOdds, reopenSwitchProposal, switchEstimates} from "./reopenswitch-policy.js";

export const screens = ["equal", "pointwise", "eachHub", "eachHubProtectAM"];
export const fridayServiceFeatures = [...contextNames, "frozen-credit-estimate", "frozen-service-estimate",
  "immediate-credit-change", "immediate-service-change",
  ...["first", "second", "third"].flatMap(rank => [rank + "-hub-credit-change", rank + "-hub-service-change"]),
  "worst-board-credits", "best-board-credits", "worst-board-service", "best-board-service",
  "probability-of-credit-loss", "probability-of-service-loss", "probability-of-service-gain"];
const positionIndex = pair => pair[0] * 3 + pair[1];
const terminal = [];
function terminalContracts(pair) {
  const index = positionIndex(pair);
  if (!terminal[index]) {
    terminal[index] = fleetWeekBoardScenarios(9).map(board => {
      const menu = closureActions({positions:pair, orders:board.orders, incident:{status:"reopened"}});
      const id = bestFleetAction(menu, null), action = menu.find(a => a.id === id);
      return {hub:board.hub, weight:board.weight, credits:action.net, service:action.served};
    });
  }
  return terminal[index];
}

export function serviceProfile(accept, veto) {
  const first = terminalContracts(accept.positions), second = terminalContracts(veto.positions);
  const immediateNet = veto.net - accept.net, immediateService = veto.served - accept.served;
  const conditional = [0, 1, 2].map(() => ({net:0, service:0, loss:0, missed:0, saved:0}));
  let minNet = Infinity, maxNet = -Infinity, minService = Infinity, maxService = -Infinity;
  for (const [j, a] of first.entries()) {
    const b = second[j], net = immediateNet + b.credits - a.credits, service = immediateService + b.service - a.service;
    minNet = Math.min(minNet, net); maxNet = Math.max(maxNet, net);
    minService = Math.min(minService, service); maxService = Math.max(maxService, service);
    const h = conditional[a.hub];
    h.net += a.weight * net; h.service += a.weight * service;
    h.loss += a.weight * Number(net < 0); h.missed += a.weight * Number(service < 0); h.saved += a.weight * Number(service > 0);
  }
  // Every board weight is a multiple of 1/400. Tiny cancellation error must
  // preserve exactly zero expected service when the positive/negative masses tie.
  const eachHub = conditional.every(h => Math.round(400 * h.service) >= 0);
  return {immediateNet, immediateService, conditional, minNet, maxNet, minService, maxService,
    screens:{equal:minService === 0 && maxService === 0, pointwise:minService >= 0,
      eachHub, eachHubProtectAM:eachHub && immediateService >= 0}};
}
export function attachServiceProfile(p, profile, model) {
  const odds = fittedOdds(p, model), blend = model.settings.blend;
  const mass = odds.map((v, i) => p.prior[i] + blend * (v - p.prior[i]));
  const baseline = switchEstimates(p, odds, blend);
  const conditional = p.rank.map(h => profile.conditional[h]);
  const weight = key => conditional.reduce((s, h, i) => s + mass[i] * h[key], 0);
  const x = [...p.x, -baseline.net / 34, -baseline.service, profile.immediateNet / 34, profile.immediateService,
    ...conditional.flatMap(h => [h.net / 34, h.service]), profile.minNet / 34, profile.maxNet / 34,
    profile.minService, profile.maxService, weight("loss"), weight("missed"), weight("saved")];
  return {priorCredit:-baseline.net, screens:profile.screens, x};
}
export function fridayServiceProposal(frame, menu, weights) {
  const p = reopenSwitchProposal(frame, menu, weights), alwaysId = p.challengerId;
  const reopen73Id = decideReopenSwitch(p, weights.reopen73);
  const base = {...p, alwaysId, reopen73Id};
  if (!p.disagreement) return {...base, screens:null, priorCredit:null, x:null};
  const veto = menu.find(a => a.id === p.defaultId), accept = menu.find(a => a.id === alwaysId);
  return {...base, ...attachServiceProfile(p, serviceProfile(accept, veto), weights.reopen73)};
}
export function creditResidual(x, model) {
  let residual = model.credit.bias;
  for (const tree of model.credit.trees) residual += model.credit.rate * treeValue(tree, x);
  return residual;
}
export function chooseFridayService(p, residual, settings, options = {}) {
  if (!p.disagreement || settings.alwaysAccept || options.alwaysAccept || !p.screens[settings.screen]) return p.alwaysId;
  if (options.structureOnly) return p.defaultId;
  const estimate = p.priorCredit + (options.priorOnly ? 0 : settings.share * residual);
  return estimate > settings.hurdle ? p.defaultId : p.alwaysId;
}
export function decideFridayService(p, model, options = {}) {
  if (!p.disagreement || options.alwaysAccept || model.settings.alwaysAccept) return p.alwaysId;
  const residual = options.priorOnly || options.structureOnly ? 0 : creditResidual(p.x, model);
  return chooseFridayService(p, residual, model.settings, options);
}
export function makeFridayServicePolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideFridayService(fridayServiceProposal(closureFrame(obs), menu, weights), model, options);
}
