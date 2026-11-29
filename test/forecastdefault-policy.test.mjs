import assert from "node:assert/strict";
import test from "node:test";
import {closureActions, closureFrames} from "../docs/lib/closure-world.js";
import {closureFrame} from "../docs/lib/closure-planner.js";
import {makeVetoSavePolicy} from "../docs/lib/vetosave-policy.js";
import {chooseForecastDefault, decideForecastDefault, forecastContexts, forecastDefaultEstimates,
  forecastDefaultProposal, worldForecasts} from "../docs/lib/forecastdefault-policy.js";
import {config, fitMixtures, weights} from "../training/forecastdefault/fit.mjs";
import {confirm, grid, nominate, qualifies} from "../training/forecastdefault/selection.mjs";

test("all real parent vetoes expose the exact frozen forecast and its opposite, including never-reversed vetoes", () => {
  const forecast = makeVetoSavePolicy(weights.save73, weights, {active:true, priorOnly:true});
  let eligible = 0, additional = 0;
  for (let seed = 391121; seed < 392121 && (!additional || eligible < 4); seed++) {
    const tape = closureFrames({seed, family:"eastbound", closure:{starts:[3], durations:[1]}});
    for (let i = 0; i < 9; i++) {
      const obs = {...tape[8], positions:[Math.floor(i / 3), i % 3]}, menu = closureActions(obs);
      const p = forecastDefaultProposal(closureFrame(obs), menu, weights);
      assert.equal(p.forecastId, forecast(obs, menu)); assert.equal(p.eligible, p.parentVeto);
      assert.equal(decideForecastDefault(p, null, {noOverride:true}), p.forecastId);
      assert.equal(decideForecastDefault(p, null, {alwaysChallenge:true}), p.eligible ? p.otherId : p.forecastId);
      if (!p.eligible) continue;
      assert.notEqual(p.forecastId, p.otherId); assert.equal(p.fromVeto, p.parent211Id === p.forecastId);
      assert(menu.some(a => a.id === p.otherId)); eligible++; additional += Number(!p.reversal);
    }
  }
  assert(eligible >= 4 && additional > 0);
});
test("depot forecasts transform equivariantly and empirical backoff preserves probability", () => {
  const obs = closureFrames({seed:41921, family:"eastbound", closure:{starts:[3], durations:[1]}})[8];
  const keys = forecastContexts(obs), perm = [1, 2, 0];
  const rotated = {...obs, hub:perm[obs.hub], history:obs.history.map(x => ({...x, hub:perm[x.hub]})),
    forecast:obs.forecast.map(row => [row[2], row[0], row[1]])};
  assert.deepEqual(forecastContexts(rotated), [keys[2], keys[0], keys[1]]);
  const tables = [{[keys[0][0]]:[200, 180]}, {}, {}, {}], forecasts = worldForecasts(keys, tables);
  for (const v of forecasts) {assert(v.every(x => x >= 0)); assert(Math.abs(v.reduce((a,b) => a+b,0) - 1) < 1e-12);}
  assert.deepEqual(forecasts[0], forecasts[3]);
});
const sample = {eligible:true, forecastId:"forecast", otherId:"flip", fromVeto:true, forecastPrior:[1,0,0],
  contexts:[[0,0,0,0],[1,1,1,1],[2,2,2,2]], overrideOutcomes:[
    {net:-4,service:-1,gain:0,loss:1},{net:20,service:1,gain:1,loss:0},{net:20,service:1,gain:1,loss:0}]};
const settings = {vetoOnly:true,consensus:false,lossCap:.5,creditFloor:0,serviceFloor:0};
test("action controls retain separate deployment, diagnostic and unchanged-forecast behavior", () => {
  const levels = Array.from({length:4}, () => ({0:[10000,0],1:[10000,10000],2:[10000,0]}));
  const head = {fromVeto:[0,0,0,0,1],fromTake:[0,0,0,0,1]};
  const model = {world:{tables:levels}, full:head, folds:[head,head], settings:{inherit:true}, diagnosticSettings:settings};
  assert.equal(decideForecastDefault(sample, model), "forecast");
  assert.equal(decideForecastDefault(sample, model, {diagnostic:true}), "flip");
  assert.equal(decideForecastDefault(sample, model, {active:true}), "flip");
  assert.equal(decideForecastDefault(sample, model, {diagnostic:true,priorOnly:true}), "forecast");
  const heads = forecastDefaultEstimates(sample, model);
  assert.equal(chooseForecastDefault({...sample,fromVeto:false}, heads, settings), "forecast");
  assert.equal(chooseForecastDefault(sample, [heads[0], {...heads[0], net:0}, heads[2]], {...settings,consensus:true}), "forecast");
});
test("paired outcome calibration learns a convex mixture for both directions", () => {
  const table = Array.from({length:4}, () => ({0:[10000,0],1:[10000,10000],2:[10000,0]}));
  const rows = [true,false].flatMap(fromVeto => [0,1].map(fold => ({p:{...sample,fromVeto}, natural:true, fold,
    actual:{net:20,service:1,gain:1,loss:0}})));
  const model = fitMixtures(rows, table);
  for (const h of [model.full, ...model.folds]) for (const mix of Object.values(h)) {
    assert(mix[0] < .2); assert(Math.abs(mix.reduce((a,b) => a+b,0) - 1) < 1e-8); assert(mix.every(v => v >= 0));
  }
});
test("safety confirmation never promotes the descriptive diagnostic", () => {
  assert.equal(grid().length, 96); assert.equal(config.families.length, 83);
  const a = {settings,overrides:12,unchanged:30,byEnding:[3,9],net:15,service:1,catchesLost:0,netLower:0,serviceLower:-.1};
  const risky = {...a, settings:{...settings,vetoOnly:false},catchesLost:1,netLower:12};
  assert(qualifies(a)); assert(!qualifies(risky));
  const nomination = nominate([risky, a]); assert.deepEqual(nomination.nominee, a.settings); assert.deepEqual(nomination.backup, a.settings);
  const r = confirm(nomination, {rows:[],summary:{weeks:20}}, {});
  assert(r.settings.inherit); assert.equal(r.mode,"inherit");
});
