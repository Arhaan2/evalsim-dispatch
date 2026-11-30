import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {createFleetWeek} from "../docs/lib/fleetweek.js";
import {fleetEvidence, FLEET_ROUTE_NETWORK} from "../docs/lib/fleet-replay.js";
import {traceClosure} from "../docs/lib/closure-view.js";

test("truck identity follows the actual round through a crossing, a wait and a loaded haul", () => {
  const week = createFleetWeek({family:"slow-handoff", seed:20261125});
  function dispatch(id) {
    const observation = week.observe();
    const frame = fleetEvidence({observation, ...week.step(id)});
    assert.equal(frame.route.network, FLEET_ROUTE_NETWORK);
    return frame.route.trucks.map(({id, from, to, miles, loaded}) => [id, from, to, miles, loaded]);
  }
  assert.deepEqual(dispatch("C|E0"), [
    ["truck-1", "Harbor", "Inland", 20, true],
    ["truck-2", "Inland", "Harbor", 20, false]
  ]);
  assert.deepEqual(dispatch("W|C"), [
    ["truck-1", "Inland", "Inland", 0, false],
    ["truck-2", "Harbor", "Junction", 32, true]
  ]);
  assert.deepEqual(dispatch("S1|C"), [
    ["truck-1", "Inland", "Junction", 26, true],
    ["truck-2", "Junction", "Harbor", 32, true]
  ]);
});

test("the two recorded closure paths retain their own routes and reconcile empty mileage", () => {
  const release = JSON.parse(readFileSync(new URL("../docs/data/closure/results.json", import.meta.url), "utf8"));
  const row = release.splits.test.examples[0];
  function legs(path) {
    const frames = traceClosure(row, path.actions).trace.map(fleetEvidence);
    assert.ok(frames.every(frame => frame.ok));
    const rounds = frames.map(frame => frame.route.trucks);
    const emptyMiles = rounds.flat().reduce((sum, truck) => sum + (truck.loaded ? 0 : truck.miles), 0);
    assert.equal(emptyMiles, path.ledger.emptyMiles);
    for (let t = 1; t < rounds.length; t++) {
      rounds[t].forEach((truck, i) => {
        assert.equal(truck.id, rounds[t - 1][i].id);
        assert.equal(truck.from, rounds[t - 1][i].to);
      });
    }
    return rounds;
  }
  const chosen = legs(row.chosen), alternative = legs(row.alternative);
  assert.deepEqual(chosen.slice(0, row.epoch), alternative.slice(0, row.epoch));
  assert.notDeepEqual(chosen[row.epoch], alternative[row.epoch]);
});
