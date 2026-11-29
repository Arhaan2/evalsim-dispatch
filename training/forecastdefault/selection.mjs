import {chooseForecastDefault, forecastDefaultEstimates} from "../../docs/lib/forecastdefault-policy.js";
import {lowerMean} from "../fridayreturn/fit.mjs";

export function grid() {
  return [false, true].flatMap(vetoOnly => [false, true].flatMap(consensus => [.1, .25, .5, 1].flatMap(lossCap =>
    [0, 3, 8].flatMap(creditFloor => [0, .05].map(serviceFloor => ({vetoOnly, consensus, lossCap, creditFloor, serviceFloor}))))));
}
export function assess(data, model, settings) {
  const rows = settings.map(s => ({settings:s, overrides:0, unchanged:0, byEnding:[0, 0], fromVeto:0, fromTake:0,
    catchesLost:0, serviceLosses:0, serviceGains:0, net:0, service:0, netSq:0, serviceSq:0}));
  for (const sample of data.rows) {
    const estimates = forecastDefaultEstimates(sample.p, model);
    for (const r of rows) {
      const p = sample.p;
      if (chooseForecastDefault(p, estimates, r.settings) === p.forecastId) {r.unchanged++; continue;}
      const a = sample.actual;
      r.overrides++; r.byEnding[sample.ending]++; r[p.fromVeto ? "fromVeto" : "fromTake"]++;
      r.catchesLost += Number(!p.fromVeto && a.service < 0); r.serviceLosses += a.loss; r.serviceGains += a.gain;
      r.net += a.net; r.service += a.service; r.netSq += a.net ** 2; r.serviceSq += a.service ** 2;
    }
  }
  for (const r of rows) {r.netLower = lowerMean(r.net, r.netSq, data.summary.weeks); r.serviceLower = lowerMean(r.service, r.serviceSq, data.summary.weeks);}
  return rows;
}
export const supported = r => r.overrides >= 12 && r.unchanged >= 12 && r.byEnding.every(n => n >= 2);
export const qualifies = r => !!r && supported(r) && r.catchesLost === 0 && r.net > 0 && r.service > 0;
function best(rows, value) {
  return rows.reduce((a, b) => {
    if (!a) return b;
    const x = value(a), y = value(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b;
    return a;
  }, null);
}
const inherit = {inherit:true};
export function nominate(rows) {
  const eligible = rows.filter(qualifies), ordinary = rows.filter(supported), active = rows.filter(r => r.overrides);
  const rank = r => [r.netLower, r.serviceLower];
  const diagnostic = best(ordinary.length ? ordinary : active, r => [-r.catchesLost, Math.min(r.net / 34, r.service), r.net]);
  return {qualified:eligible.length, supported:ordinary.length, nominee:best(eligible, rank)?.settings ?? null,
    backup:best(eligible.filter(r => r.settings.vetoOnly), rank)?.settings ?? null, diagnosticSettings:diagnostic?.settings ?? inherit,
    diagnosticTier:ordinary.length ? "supported" : diagnostic ? "limited-support" : "inherit"};
}
export function confirm(nomination, data, model) {
  const ss = [nomination.nominee, nomination.backup, nomination.diagnosticSettings, inherit].filter(Boolean);
  const results = assess(data, model, [...new Map(ss.map(s => [JSON.stringify(s), s])).values()]);
  const lookup = s => results.find(r => JSON.stringify(r.settings) === JSON.stringify(s));
  const a = lookup(nomination.nominee), b = lookup(nomination.backup);
  const r = qualifies(a) ? a : qualifies(b) ? b : null;
  return {results, settings:r?.settings ?? inherit, mode:r ? r === a ? "confirmed-nominee" : "confirmed-veto-only-backup" : "inherit"};
}
