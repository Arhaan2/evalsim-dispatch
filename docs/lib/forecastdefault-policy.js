import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {forecastKeepHub} from "./vetokeep-policy.js";
import {decideVetoSave, vetoSaveProposal} from "./vetosave-policy.js";

export const contextDepths = [4, 7, 10, 13];
export const returnKeys = ["net", "service", "gain", "loss"];
export const hubBackoff = 64;
const top = probabilities => probabilities.indexOf(Math.max(...probabilities));

// A key describes one candidate depot. All depots share the same tables.
export function forecastContexts(obs) {
  const calls = obs.forecast.map(top), seen = [...obs.history.map(x => x.hub), obs.hub];
  const accurate = seen.slice(0, 8).filter((h, i) => h === calls[i]).length >= 5;
  const volatile = seen.slice(5).filter((h, i) => h !== seen[4 + i]).length >= 2;
  return [0, 1, 2].map(h => {
    const bits = [calls[9] === h, seen[8] === h, calls[8] === h, seen[7] === h, calls[7] === h, seen[6] === h,
      calls[6] === h, seen[8] === seen[7], calls[8] === calls[9], calls[9] === calls[7], accurate, volatile,
      obs.forecast[9][calls[9]] > .6];
    const code = bits.reduce((v, bit, i) => v + Number(bit) * 2 ** i, 0);
    return contextDepths.map(depth => code % 2 ** depth);
  });
}
export function worldForecasts(contexts, tables) {
  const masses = [1/3, 1/3, 1/3], forecasts = [];
  for (let depth = 0; depth < tables.length; depth++) {
    for (let h = 0; h < 3; h++) {
      const cell = tables[depth][contexts[h][depth]];
      if (cell) masses[h] = (cell[1] + hubBackoff * masses[h]) / (cell[0] + hubBackoff);
    }
    const sum = masses.reduce((a, b) => a + b, 0);
    forecasts.push(masses.map(v => v / sum));
  }
  return forecasts;
}
export function forecastDefaultProposal(frame, menu, weights) {
  const p = vetoSaveProposal(frame, menu, weights);
  const forecastId = decideVetoSave(p, weights.save73, {active:true, priorOnly:true});
  if (!p.parentVeto) return {...p, eligible:false, forecastId, otherId:forecastId, fromVeto:false};
  const fromVeto = forecastId === p.parent211Id, direction = fromVeto ? 1 : -1;
  const prior = p.saveWorld?.prior ?? forecastKeepHub(p.world, weights.keep73.full);
  const overrideOutcomes = p.paired.map(o => ({net:direction * o.net, service:direction * o.service,
    gain:fromVeto ? o.harm : o.protect, loss:fromVeto ? o.protect : o.harm}));
  return {...p, eligible:true, forecastId, otherId:fromVeto ? p.alwaysId : p.parent211Id,
    fromVeto, forecastPrior:prior, contexts:forecastContexts(frame.obs), overrideOutcomes};
}
export function forecastAdvantages(p, mass) {
  return Object.fromEntries(returnKeys.map(k => [k, mass.reduce((s, v, h) => s + v * p.overrideOutcomes[h][k], 0)]));
}
export function forecastComponents(p, table) {
  return [p.forecastPrior, ...worldForecasts(p.contexts, table)].map(mass => forecastAdvantages(p, mass));
}
export function forecastDefaultEstimates(p, model, options = {}) {
  if (!p.eligible) return null;
  if (options.priorOnly) return Array(3).fill(forecastAdvantages(p, p.forecastPrior));
  const values = forecastComponents(p, model.world.tables);
  return [model.full, ...model.folds].map(head => {
    const mix = p.fromVeto ? head.fromVeto : head.fromTake;
    return Object.fromEntries(returnKeys.map(k => [k, mix.reduce((s, w, i) => s + w * values[i][k], 0)]));
  });
}
export function chooseForecastDefault(p, estimates, settings) {
  if (!p.eligible || settings.inherit || (settings.vetoOnly && !p.fromVeto)) return p.forecastId;
  const heads = settings.consensus ? estimates : [estimates[0]];
  const flip = heads.every(e => e.net > settings.creditFloor && e.service > settings.serviceFloor && e.loss <= settings.lossCap);
  return flip ? p.otherId : p.forecastId;
}
export function decideForecastDefault(p, model, options = {}) {
  if (!p.eligible || options.noOverride) return p.forecastId;
  if (options.alwaysChallenge) return p.otherId;
  const settings = options.diagnostic || options.active ? model.diagnosticSettings : model.settings;
  if (settings.inherit) return p.forecastId;
  return chooseForecastDefault(p, forecastDefaultEstimates(p, model, options), settings);
}
export function makeForecastDefaultPolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideForecastDefault(forecastDefaultProposal(closureFrame(obs), menu, weights), model, options);
}
