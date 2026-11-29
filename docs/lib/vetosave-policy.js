import {closureActions} from "./closure-world.js";
import {closureFrame} from "./closure-planner.js";
import {projectOdds} from "./reopenswitch-policy.js";
import {decideVetoKeep, forecastKeepHub, hubFeatureNames, vetoKeepProposal} from "./vetokeep-policy.js";

export const saveFeatures = [...hubFeatureNames, "frozen-hub-mass", "cancel-credit/34", "cancel-service",
  "restore-helpful", "erase-catch", "erase-exact-catch", "cancel-credit-win-minus-loss"];
export const saveTargets = ["net", "service", "restore", "erase", "exactErase"];
export const targetWeights = {net:1, service:1, restore:1, erase:4, exactErase:1};
export function vetoSaveProposal(frame, menu, weights) {
  const p = vetoKeepProposal(frame, menu, weights), keep73Id = decideVetoKeep(p, weights.keep73);
  const reversal = p.parentVeto && keep73Id === p.alwaysId;
  if (!reversal) return {...p, keep73Id, reversal, zeroCatch:false, saveWorld:null, cancelOutcomes:null};
  const prior = forecastKeepHub(p.world, weights.keep73.full);
  const outcomes = p.paired.map(o => ({net:-o.net, service:-o.service, restore:o.protect, erase:o.harm,
    exactErase:o.exactHarm, creditSign:o.creditLoss - o.creditWin}));
  const extra = outcomes.map((o, h) => [prior[h], o.net / 34, o.service, o.restore, o.erase, o.exactErase, o.creditSign]);
  const means = extra[0].map((_, j) => (extra[0][j] + extra[1][j] + extra[2][j]) / 3);
  const x = p.world.x.map((row, h) => [...row, ...extra[h].map((v, j) => v - means[j])]);
  // Every one of the six layout/fare combinations per hub has positive mass.
  // Zero harm at all three hubs therefore certifies all eighteen joint boards.
  return {...p, keep73Id, reversal, zeroCatch:outcomes.every(o => o.erase === 0), saveWorld:{prior, x}, cancelOutcomes:outcomes};
}
export function saveOdds(p, coefficients) {
  return projectOdds(p.saveWorld.x.map((row, h) => row.reduce((s, v, j) => s + v * coefficients[j], p.saveWorld.prior[h])));
}
export function saveEstimates(p, model, options = {}) {
  if (!p.reversal) return null;
  const heads = options.priorOnly ? Array(3).fill(p.saveWorld.prior) : [model.full, ...model.folds].map(c => saveOdds(p, c));
  return heads.map(hub => Object.fromEntries(saveTargets.map(k => [k, p.cancelOutcomes.reduce((s, o, h) => s + hub[h] * o[k], 0)])));
}
export function chooseVetoSave(p, estimates, settings) {
  if (!p.reversal || settings.inherit || (settings.cap === "exact" && !p.zeroCatch)) return p.keep73Id;
  const considered = settings.conservative ? estimates : [estimates[0]];
  const cancel = considered.every(e => (settings.cap === "exact" || e.erase <= settings.cap) &&
    e.restore >= settings.minRestore && e.restore > settings.lossPenalty * e.erase &&
    e.service >= 0 && e.net >= settings.minNet && e.net + 34 * e.service > 0);
  return cancel ? p.parent211Id : p.keep73Id;
}
export function decideVetoSave(p, model, options = {}) {
  if (!p.reversal || options.keepGuard) return p.keep73Id;
  const settings = options.active ? model.activeSettings : model.settings;
  if (settings.inherit) return p.keep73Id;
  return chooseVetoSave(p, saveEstimates(p, model, options), settings);
}
export function makeVetoSavePolicy(model, weights, options = {}) {
  return (obs, menu = closureActions(obs)) => decideVetoSave(vetoSaveProposal(closureFrame(obs), menu, weights), model, options);
}
