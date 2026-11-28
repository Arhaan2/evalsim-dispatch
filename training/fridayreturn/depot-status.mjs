// Exploratory split after primary scoring. No subgroup was used to choose a dispatcher.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadFridayReturnBank} from "../../docs/lib/fridayreturn-study.js";
import {artifact,hash} from "../fleetweek/score-helpers.mjs";

const mode=process.argv[2];
if (!["--write","--check"].includes(mode)) throw Error("Use --write or --check.");
const data=new URL("../../docs/data/fridayreturn/",import.meta.url);
const release=JSON.parse(await readFile(new URL("results.json",data)));
const bankHash=release.banks.test;
const {cases}=await loadFridayReturnBank("test",async (file,digest)=>{
  const bytes=await readFile(new URL(file,data));
  assert.equal(hash(bytes),digest);
  return JSON.parse(bytes);
},bankHash);
const groups=Object.fromEntries(["closed","reopened"].map(status=>[status,
  {weeks:0,changed:0,saved:0,missed:0,deliveries:0,netCredits:0}]));
for (const {fridayStatus,rl,previous} of cases) {
  const group=groups[fridayStatus];
  assert(group);
  group.weeks++;
  group.changed+=Number(rl.actions[8]!==previous.actions[8]);
  group.netCredits+=rl.ledger.net-previous.ledger.net;
  group.deliveries+=rl.ledger.served-previous.ledger.served;
  for (const t of [8,9]) {
    const delivery=p=>p.actions[t].split("|").includes("C");
    const r=delivery(rl),p=delivery(previous);
    group.saved+=Number(r&&!p);
    group.missed+=Number(p&&!r);
  }
}
const sum=key=>Object.values(groups).reduce((total,g)=>total+g[key],0);
for (const g of Object.values(groups)) assert.equal(g.deliveries,g.saved-g.missed);
const official=release.splits.test.summary.all;
assert.equal(sum("weeks"),official.weeks);
assert.equal(sum("saved"),official.friday.comparisons.previous.saved);
assert.equal(sum("missed"),official.friday.comparisons.previous.lost);
assert.equal(sum("netCredits"),official.weeklyTotals.previous.netCredits);
assert.equal(sum("changed"),release.splits.test.fits[0].decisions.changedFridayActions);
await artifact(data,mode,"depot-status.json",{suite:release.suite,bankHash,primarySeed:release.primarySeed,
  comparison:"previous",analysis:"exploratory after scoring",groups});
