import {chooseVetoSave, saveEstimates} from "../../docs/lib/vetosave-policy.js";
import {lowerMean} from "../fridayreturn/fit.mjs";

export function saveGrid() {
  return ["exact", .10, .25, .50, 1].flatMap(cap => [false, true].flatMap(conservative => [-6, 0].flatMap(minNet =>
    [0, .20].flatMap(minRestore => [1, 2].map(lossPenalty => ({cap, conservative, minNet, minRestore, lossPenalty}))))));
}
const inherit = {inherit:true};
export function ledger(settings) {
  return {settings, cancelled:0, retained:0, restored:0, erased:0, byEnding:{unchanged:0, turning:0},
    netGuard:0, serviceGuard:0, netParent:0, serviceParent:0, netAlways:0, serviceAlways:0,
    netGuardSq:0, serviceGuardSq:0, netParentSq:0, serviceParentSq:0, netAlwaysSq:0, serviceAlwaysSq:0};
}
export function record(c, row, cancel) {
  // Differences in row.actual are parent-veto minus always-take.
  const tookParent = !row.p.reversal || cancel;
  if (row.p.reversal) {
    if (cancel) {
      c.cancelled++; c.byEnding[row.ending]++; c.restored += Number(row.actual.service > 0); c.erased += Number(row.actual.service < 0);
    } else c.retained++;
  }
  for (const name of ["net", "service"]) {
    const raw = row.actual[name];
    const differences = [cancel ? raw : 0, tookParent ? 0 : -raw, tookParent ? raw : 0];
    for (const [i, ref] of ["Guard", "Parent", "Always"].entries()) {
      const k = name + ref, value = differences[i];
      c[k] += value; c[k + "Sq"] += value ** 2;
    }
  }
}
export function assess(data, model, settings) {
  const candidates = settings.map(ledger);
  for (const row of data.rows) {
    const estimates = row.p.reversal ? saveEstimates(row.p, model) : null;
    for (const c of candidates) {
      const cancel = row.p.reversal && chooseVetoSave(row.p, estimates, c.settings) === row.p.parent211Id;
      record(c, row, cancel);
    }
  }
  for (const c of candidates) for (const name of ["net", "service"]) for (const ref of ["Guard", "Parent", "Always"]) {
    const k = name + ref;
    c[k + "Lower"] = lowerMean(c[k], c[k + "Sq"], data.summary.weeks);
  }
  return candidates;
}
export function supported(c, relaxed = false) {
  return c.cancelled >= (relaxed ? 4 : 12) && c.retained >= 12 &&
    Object.values(c.byEnding).every(v => v >= (relaxed ? 1 : 2));
}
export function qualifies(c) {
  return !!c && supported(c, c.settings.cap === "exact") && c.erased === 0 && c.restored >= 1 && c.netGuard >= 0;
}
function best(rows, values) {
  if (!rows.length) return null;
  return rows.reduce((a, b) => {
    const x = values(a), y = values(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] > x[i] ? b : a;
    return a;
  });
}
const safetyRank = c => [
  Number(c.netParentLower > 0) + Number(c.serviceParentLower >= 0) + Number(c.netAlwaysLower > 0) + Number(c.serviceAlwaysLower > 0),
  c.restored, c.netGuard,
];
const activeRank = c => [c.restored - 3 * c.erased, c.netGuard, c.restored];
export function nominate(candidates) {
  const safe = candidates.filter(qualifies), supportedRules = candidates.filter(c => supported(c));
  const preferredActive = supportedRules.filter(c => c.restored >= 1 && c.netGuard >= 0);
  const pool = preferredActive.length ? preferredActive : supportedRules.length ? supportedRules : candidates.filter(c => c.cancelled > 0);
  const nominee = best(safe, safetyRank), backup = best(safe.filter(c => c.settings.cap === "exact"), safetyRank);
  const challenger = best(pool, activeRank);
  return {qualified:safe.length, supported:supportedRules.length, nominee:nominee?.settings ?? null,
    backup:backup?.settings ?? null, activeSettings:challenger?.settings ?? inherit,
    activeTier:preferredActive.length ? "supported-benefit" : supportedRules.length ? "supported" : challenger ? "limited-support" : "inherit"};
}
export function confirm(nomination, data, model) {
  // These are the only policies run on confirmation. It cannot choose a new
  // threshold or promote the descriptive active comparator after the fact.
  const frozen = [nomination.nominee, nomination.backup, nomination.activeSettings, inherit].filter(Boolean);
  const distinct = [...new Map(frozen.map(s => [JSON.stringify(s), s])).values()];
  const results = assess(data, model, distinct);
  const lookup = s => s ? results.find(r => JSON.stringify(r.settings) === JSON.stringify(s)) : null;
  const first = lookup(nomination.nominee), backup = lookup(nomination.backup);
  const chosen = qualifies(first) ? first : qualifies(backup) ? backup : null;
  return {settings:chosen?.settings ?? inherit, mode:chosen ? chosen === first ? "confirmed-nominee" : "confirmed-exact-backup" : "inherit",
    results};
}
