import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fridayMask, summarizeFriday} from '../../docs/lib/fridayguard-study.js';
import {pairedFleetComparison} from '../../docs/lib/fleetweek-study.js';
import {loadReopenSwitchBank} from '../../docs/lib/reopenswitch-study.js';
import {artifact, hash} from '../fleetweek/score-helpers.mjs';

const mode = process.argv[2];
assert(['--write', '--check'].includes(mode), 'Use --write or --check.');
const dir = new URL('../../docs/data/reopenswitch/', import.meta.url);
const study = JSON.parse(await readFile(new URL('results.json', dir)));
const bank = await loadReopenSwitchBank('test', async (file, digest) => {
  const bytes = await readFile(new URL(file, dir));
  assert.equal(hash(bytes), digest, file);
  return JSON.parse(bytes);
}, study.banks.test);

// If a policy randomly accepts k of m proposals without regard to their features,
// every proposal has probability k/m of being selected. Use the exact expectation
// independently in each schedule so traffic mix and switch frequency both match.
function describeGroup(cases) {
  let proposed = 0, taken = 0, proposedNet = 0, proposedService = 0, selectedNet = 0, selectedService = 0;
  for (const {rl, previous, always} of cases) {
    const offered = always.actions[8] !== previous.actions[8];
    const switched = rl.actions[8] !== previous.actions[8];
    assert.deepEqual(rl, switched ? always : previous);
    if (!offered) continue;
    const net = always.ledger.net - previous.ledger.net;
    const service = always.ledger.served - previous.ledger.served;
    proposed++;
    proposedNet += net;
    proposedService += service;
    if (switched) {
      taken++;
      selectedNet += net;
      selectedService += service;
    }
  }
  const rate = proposed ? taken / proposed : 0;
  return {proposed, taken, proposedNet, proposedService, selectedNet, selectedService,
    randomExpectedNet:rate * proposedNet, randomExpectedService:rate * proposedService};
}
const groups = Object.fromEntries(Array.from(Map.groupBy(bank.cases, c => c.family), ([family, cases]) => [family, describeGroup(cases)]));
const pooled = Object.fromEntries(Object.keys(Object.values(groups)[0]).map(key =>
  [key, Object.values(groups).reduce((sum, group) => sum + group[key], 0)]));
const rows = bank.cases.map(({family, previous, planner, fit211}) => ({family,
  agent:previous.ledger, planner:planner.ledger, masks:{agent:fridayMask(previous.actions), fit211:fridayMask(fit211.actions)}}));
const planner = pairedFleetComparison(rows, 'planner');
const friday = summarizeFriday(rows, ['fit211']).comparisons.fit211;
const base = {vsPlannerCredits:Math.round(planner.net * rows.length), vsPlannerPerWeek95:planner.net95,
  vsFit211Friday:friday};
assert.equal(pooled.selectedNet, study.splits.test.fits[0].weeklyTotals.previous.netCredits);
assert.equal(pooled.selectedService, study.splits.test.fits[0].weeklyTotals.previous.netDeliveries);
await artifact(dir, mode, 'selectivity.json', {suite:study.suite, bankHash:study.banks.test, weeks:rows.length, groups, pooled, incumbent:base});
console.log('Matched switch-frequency comparison', pooled, base);
