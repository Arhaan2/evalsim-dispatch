import assert from "node:assert/strict";
import test from "node:test";
import {fridayServiceFeatures} from "../docs/lib/fridayservice-policy.js";
import {aggregateAdvantages, chooseAggregateFriday, decideAggregateFriday} from "../docs/lib/fridayservice-aggregate-policy.js";
import {aggregateGrid, fitAggregateHeads, selectAggregateCandidate} from "../training/fridayservice/aggregate-fit.mjs";

const p = {x:fridayServiceFeatures.map(() => 0), priorCredit:1, alwaysId:"take", defaultId:"veto", disagreement:true};
const partial = {share:1, deliveryCredit:10, hurdle:1, minService:-.25};
test("activity uses the aggregate objective and service floor without applying the individual-board screen", () => {
  assert.equal(chooseAggregateFriday(p, {credit:3, service:-.2}, partial), "take");
  assert.equal(chooseAggregateFriday(p, {credit:4, service:-.2}, partial), "veto");
  assert.equal(chooseAggregateFriday(p, {credit:99, service:-.3}, partial), "take");
  assert.equal(chooseAggregateFriday(p, {credit:-6, service:1}, partial), "veto");
  assert.equal(chooseAggregateFriday(p, {credit:4, service:-.2}, {...partial, minService:0}), "take");
});
test("two distinct heads alter predicted advantages; matched ablation keeps the same service floor, hurdle and utility", () => {
  const model = {settings:partial, credit:{bias:2, trees:[]}, service:{bias:.1, trees:[]}};
  assert.deepEqual(aggregateAdvantages(p, {credit:2, service:.1}, .5), {credit:2, service:.05});
  assert.equal(decideAggregateFriday(p, model), "veto");
  assert.equal(decideAggregateFriday(p, model, {priorOnly:true}), "take");
  assert.equal(decideAggregateFriday(p, {settings:{alwaysVeto:true}}, {priorOnly:true}), "veto");
  assert.equal(decideAggregateFriday(p, {settings:{alwaysVeto:true}}, {alwaysAccept:true}), "take");
});
test("both targets learn residuals in their native units from paired action outcomes", () => {
  const rows = Array.from({length:192}, (_, i) => ({p:{...p, x:[i, ...p.x.slice(1)]},
    net:i < 96 ? 10 : -10, service:i < 96 ? -1 : 1}));
  const model = {...fitAggregateHeads(rows), settings:{share:1, hurdle:0, minService:null, deliveryCredit:0}};
  assert.equal(decideAggregateFriday(rows[2].p, model), "veto");
  assert.equal(decideAggregateFriday(rows[182].p, model), "take");
  const prioritizeDeliveries = {...model, settings:{...model.settings, deliveryCredit:100}};
  assert.equal(decideAggregateFriday(rows[2].p, prioritizeDeliveries), "take");
  assert.equal(decideAggregateFriday(rows[182].p, prioritizeDeliveries), "veto");
});
test("selection enforces minimum support and the registered joint, service-first, closest and emergency tiers", () => {
  assert.equal(aggregateGrid().length, 144);
  const group = () => ({vetoed:40, service:1, net:1});
  const c = (id, netLower, serviceLower, vetoed = 120) =>
    ({settings:{id}, vetoed, netLower, serviceLower, groups:{established:group(), unchanged:group(), turning:group()}});
  const emergency = {settings:{alwaysVeto:true}};
  assert.equal(selectAggregateCandidate([c(0, 1, 1, 119)], emergency).mode, "always-veto-emergency");
  const options = [c(0, 34, -.2), c(1, -3.4, .4), c(2, -1.7, -.5)];
  assert.equal(selectAggregateCandidate(options, emergency).mode, "service-first");
  options[1].groups.turning.service = -1;
  assert.equal(selectAggregateCandidate(options, emergency).mode, "closest-active");
  assert.equal(selectAggregateCandidate(options, emergency).settings.id, 1);
  options.push(c(3, 2, 0)); options.push(c(4, 1, .6));
  assert.equal(selectAggregateCandidate(options, emergency).settings.id, 3);
});
