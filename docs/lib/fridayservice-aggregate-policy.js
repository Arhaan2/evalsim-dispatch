import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {treeValue} from "./longmove-policy.js";
import {fridayServiceFeatures, fridayServiceProposal} from "./fridayservice-policy.js";

const priorServiceIndex = fridayServiceFeatures.indexOf("frozen-service-estimate");
export const priorFridayService = p => p.x[priorServiceIndex];

export function aggregateCorrections(p, model) {
  function prediction(head) {
    let value = head.bias;
    for (const tree of head.trees) value += head.rate * treeValue(tree, p.x);
    return value;
  }
  return {credit:prediction(model.credit), service:prediction(model.service)};
}
export function aggregateAdvantages(p, corrections, share) {
  return {credit:p.priorCredit + share * corrections.credit, service:priorFridayService(p) + share * corrections.service};
}
export function chooseAggregateFriday(p, advantage, settings) {
  if (!p.disagreement) return p.alwaysId;
  if (settings.alwaysVeto) return p.defaultId;
  if (settings.minService !== null && advantage.service < settings.minService) return p.alwaysId;
  return advantage.credit + settings.deliveryCredit * advantage.service > settings.hurdle ? p.defaultId : p.alwaysId;
}
export function decideAggregateFriday(p, model, options = {}) {
  if (!p.disagreement || options.alwaysAccept) return p.alwaysId;
  if (model.settings.alwaysVeto) return p.defaultId;
  const corrections = options.priorOnly ? {credit:0, service:0} : aggregateCorrections(p, model);
  return chooseAggregateFriday(p, aggregateAdvantages(p, corrections, model.settings.share), model.settings);
}
export function makeAggregateFridayPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideAggregateFriday(fridayServiceProposal(closureFrame(obs), menu, weights), model, options);
}
