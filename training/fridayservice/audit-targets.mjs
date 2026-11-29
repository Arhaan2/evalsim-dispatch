import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadFridayServiceBank, FRIDAYSERVICE_REFERENCES} from '../../docs/lib/fridayservice-study.js';
import {rankPolicies, minimumContracts} from '../../docs/lib/fridayservice-target.js';
import {hash} from '../fleetweek/score-helpers.mjs';

const data = new URL('../../docs/data/fridayservice/', import.meta.url);
const release = JSON.parse(await readFile(new URL('results.json', data)));
const fresh = release.splits.test;
const bank = await loadFridayServiceBank('test', async (file, digest) => {
  const bytes = await readFile(new URL(file, data));
  assert.equal(hash(bytes), digest, file);
  return JSON.parse(bytes);
}, release.banks.test);
const total = 2 * bank.cases.length;
assert.equal(total, 65536);

// Recount the two signed loads from their dispatch IDs and reconstruct earnings
// from the component costs before comparing with the target board summaries.
for (const reference of FRIDAYSERVICE_REFERENCES) {
  let netCredits = 0, fridayAM = 0, fridayPM = 0;
  for (const week of bank.cases) {
    const {actions, ledger} = week[reference];
    const net = ledger.gross - ledger.loadedCost - ledger.emptyCost - ledger.penalty;
    assert.equal(net, ledger.net);
    netCredits += net;
    fridayAM += Number(actions[8].split('|').includes('C'));
    fridayPM += Number(actions[9].split('|').includes('C'));
  }
  const score = fresh.summary.all.scoreboard[reference];
  assert.deepEqual([score.netCredits, score.fridayAM, score.fridayPM, score.fridayTotal],
    [netCredits, fridayAM, fridayPM, fridayAM + fridayPM], reference);
}
const challengers = JSON.parse(await readFile(new URL('challengers.json', data)));
assert.deepEqual(challengers.banks, release.banks);
const board = fresh.summary.all.scoreboard;
assert.deepEqual(board.agent, board.rl);
assert.deepEqual(board.rl, fresh.fits[0].absolute);
const entries = FRIDAYSERVICE_REFERENCES.filter(key => key !== 'rl').map(id => ({id, ...board[id]}));
for (const [prefix, fits] of [['fit', fresh.fits], ['challenger', challengers.splits.test.fits]]) {
  for (const fit of fits) {
    const base = board.always;
    assert.equal(fit.absolute.netCredits - base.netCredits, fit.weeklyTotals.always.netCredits);
    assert.equal(fit.absolute.fridayTotal - base.fridayTotal, fit.friday.comparisons.always.net);
    entries.push({id:prefix + '-' + fit.seed, ...fit.absolute});
  }
}
// Check every selectable count, including gaps, ties and the first unreachable target.
for (let target = 0; target <= total; target++) {
  const expected = entries.filter(row => row.fridayTotal >= target);
  const best = Math.max(...expected.map(row => row.netCredits));
  const ranked = rankPolicies(entries, target);
  const ids = list => list.map(row => row.id).sort();
  assert.deepEqual(ids(ranked.qualifying), ids(expected));
  assert.deepEqual(ids(ranked.leaders), ids(expected.filter(row => row.netCredits === best)));
  assert.equal(ranked.rows.length, entries.length);
}
// Check every hundredth of a percent, using the exact integer numerator.
for (let bp = 0; bp <= 10000; bp++) {
  const value = Math.trunc(bp / 100) + '.' + String(bp % 100).padStart(2, '0');
  assert.equal(minimumContracts(value, 'percent', total), Math.ceil(bp * total / 10000));
}
console.log(`Verified ${entries.length} frozen policies against all ${total + 1} service targets and 10,001 percentage inputs.`);
