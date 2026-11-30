import test from "node:test";
import assert from "node:assert/strict";
import { travelBetween } from "../docs/lib/truck-view.js";

test("replay crosses the recorded leg in both directions, with its recorded load", () => {
  const wait = {id:"truck-1", from:"Harbor", to:"Harbor", loaded:false};
  const job = {id:"truck-1", from:"Harbor", to:"Inland", loaded:true};
  const arrived = {id:"truck-1", from:"Inland", to:"Inland", loaded:false};
  const edge = {from:"Harbor", to:"Inland", loaded:true};
  assert.deepEqual(travelBetween(wait, job, 1), {...edge, start:0, end:1});
  assert.deepEqual(travelBetween(job, wait, -1), {...edge, start:1, end:0});
  assert.equal(travelBetween(job, arrived, 1), undefined);
  assert.equal(travelBetween(arrived, job, -1), undefined);
});

test("truck switches, new paths, and disconnected movements never create a drive", () => {
  const previous = {id:"truck-1", from:"Harbor", to:"Inland"};
  const next = {id:"truck-1", from:"Inland", to:"Junction"};
  assert.equal(travelBetween(undefined, next, 1), undefined);
  assert.equal(travelBetween(previous, next, 0), undefined);
  assert.equal(travelBetween(previous, {...next, id:"truck-2"}, 1), undefined);
  assert.equal(travelBetween(previous, {...next, from:"Harbor"}, 1), undefined);
});
