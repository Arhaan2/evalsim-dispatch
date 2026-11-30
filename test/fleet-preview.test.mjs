import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fleetReplayLink, practiceWeek, replayCursor} from "../docs/lib/fleet-replay-link.js";
import {fleetEvidence, FLEET_ROUTE_NETWORK} from "../docs/lib/fleet-replay.js";
import {runFleetWeek} from "../docs/lib/fleetweek.js";
import {makeFleetPolicy} from "../docs/lib/fleetweek-policy.js";

const docs = new URL("../docs/", import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path, docs), "utf8"));

test("the short replay has the same three decisions, truck movements and checks as the full practice week", async () => {
  const html = await readFile(new URL("fleet-preview.html", docs), "utf8");
  const preview = JSON.parse(html.match(/id="fleet-preview-data">([^<]+)<\/script>/)[1]);
  const release = await json("data/fleetweek/results.json");
  const policy = makeFleetPolicy(await json("data/fleetweek/model-" + release.primarySeed + ".json"));
  const {trace} = runFleetWeek(practiceWeek, policy);
  assert.equal(preview.frames.length, 3);
  assert.deepEqual(preview.week, practiceWeek);
  assert.deepEqual(preview.network, FLEET_ROUTE_NETWORK);
  for (const [i, frame] of preview.frames.entries()) {
    const actual = trace[i], evidence = fleetEvidence(actual);
    assert.deepEqual(frame.trucks, evidence.route.trucks);
    assert.equal(frame.decision, evidence.decision);
    assert.equal(frame.when, evidence.when);
    assert.equal(frame.check, evidence.check);
    assert.ok(frame.ok && evidence.ok);
    assert.equal(frame.before, trace[i - 1]?.ledger.net ?? 0);
    assert.equal(frame.net, actual.ledger.net);
  }
});

test("handoff preserves the selected decision, run and truck on the deployed project subpath", () => {
  const base = "https://example.org/dispatch/fleet-preview.html";
  for (const step of [1, 2, 3, 10]) {
    for (const truck of [1, 2]) {
      const url = new URL(fleetReplayLink(practiceWeek, step, truck, base));
      assert.equal(url.pathname, "/dispatch/fleetweek.html");
      assert.equal(url.hash, "#truck-replay");
      assert.equal(url.searchParams.get("seed"), String(practiceWeek.seed));
      assert.equal(url.searchParams.get("family"), practiceWeek.family);
      assert.deepEqual(replayCursor(url.searchParams, 10), {step, truck});
    }
  }
  for (const invalid of ["", "11", "0", "-2", "1.5", "0x2"]) {
    assert.deepEqual(replayCursor(new URLSearchParams({step:invalid, truck:"99"}), 10), {step:1, truck:1});
  }
});
