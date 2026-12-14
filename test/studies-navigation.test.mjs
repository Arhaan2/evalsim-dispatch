import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const docs = new URL("../docs/", import.meta.url);
function html(file) {
  return readFileSync(new URL(file,docs),"utf8");
}
function localLinks(source) {
  const hrefs = [...source.matchAll(/\bhref="([^"]+)"/g)].map(match=>match[1]);
  return hrefs.filter(href=>href.startsWith("./") || href.startsWith("#"));
}
function checkTarget(href,from,includeModule = false) {
  const target = new URL(href,new URL(from,docs));
  if (target.pathname.endsWith("/")) target.pathname+="index.html";
  const anchor = decodeURIComponent(target.hash.slice(1));
  target.hash="";
  if (!target.pathname.endsWith(".html")) return;
  const content=readFileSync(target,"utf8");
  if (!anchor || content.includes('id="'+anchor+'"')) return;
  // The booking, survey, rally and trust pages render a named analysis after loading results.
  if (includeModule) {
    const modulePath = content.match(/<script type="module" src="([^"]+)"/)?.[1];
    if (modulePath && html(modulePath).includes('.id = "' + anchor + '"')) return;
  }
  assert.fail(from+" links to missing section "+href);
}
test("the Meridian Harbor playback links directly to the fleet truck replay", () => {
  const href = "./fleetweek.html#truck-replay";
  const atlas = html("index.html").match(/<section class="atlas-panel"[\s\S]*?<\/section>/)?.[0];
  assert.ok(atlas, "Missing Harbor atlas");
  assert.ok(localLinks(atlas).includes(href), "Missing truck replay beside Harbor playback");
  checkTarget(href, "index.html");
});
test("research library reaches each published desk and its linked sections without JavaScript",()=>{
  const source=html("studies.html");
  const links=localLinks(source);
  links.forEach(href=>checkTarget(href,"studies.html"));
  const studies=["forecastdefault","vetosave","vetokeep","vetoguard","fridayservice","reopenswitch","fridayreturn","fridayguard","preposition","addguard","switchcost","moverecall","longmove","shortdefault","longrepair","closure","loss","uncertainty","override","overnight","fleetweek","waitcost","loadchoice","lastslot","tariff","paid","booking","survey","rally","trust","closes","turns","drift",
    "reserve","cutoff","index","language-model"];
  for (const name of studies) {
    assert(links.some(href=>href.split("#")[0]==="./"+name+".html"),name+" missing from study library");
    assert(localLinks(html(name+".html")).some(href=>href.split("#")[0]==="./studies.html"),name+" missing a return path");
  }
  for (const page of ["loadchoice.html","waitcost.html","fleetweek.html","overnight.html","override.html","uncertainty.html","loss.html","closure.html","longrepair.html","shortdefault.html","longmove.html","moverecall.html","switchcost.html","addguard.html","preposition.html","fridayguard.html","fridayreturn.html","reopenswitch.html","fridayservice.html","vetoguard.html","vetokeep.html","vetosave.html","forecastdefault.html"]) localLinks(html(page)).forEach(href=>checkTarget(href,page));
});

test("every standalone desk shares EvalSim navigation and reachable section shortcuts", () => {
  for (const file of readdirSync(docs).filter((name) => name.endsWith(".html"))) {
    const source = html(file);
    if (file === "fleet-preview.html") {
      assert.doesNotMatch(source, /class="lab-bar"|lab-menu\.js/);
      continue;
    }
    assert.equal(source.match(/<script defer src="\.\/lab-menu\.js"><\/script>/g)?.length, 1, file);
    const masthead = source.match(/<header class="lab-bar">[\s\S]*?<\/header>/g);
    assert.equal(masthead?.length, 1, file);
    // Navigation links must still be available when JavaScript cannot run.
    assert.doesNotMatch(masthead[0], /\bhidden\b(?!="true")|class="lab-menu"/, file);
    assert.match(masthead[0], /<nav aria-label="Project links">/, file);
    assert.ok(masthead[0].includes('href="https://github.com/Arhaan2/evalsim-dispatch"'), file);
    assert.match(source, /class="skip"[\s\S]*class="lab-bar"/, file);
    assert.ok(masthead[0].includes('href="https://arhaan2.github.io/evalsim-site/#rl-environments"'), file);
    assert.ok(masthead[0].includes('href="./studies.html"'), file);
    assert.ok(masthead[0].includes('href="./"'), file);
    assert.ok(source.includes('href="./dispatch.css"'), file);
    const navs = source.match(/<nav class="[^"]*(?:study-jumps|related-studies)"[\s\S]*?<\/nav>/g);
    if (file !== "studies.html") assert.ok(navs?.length, file);
    for (const nav of navs ?? []) localLinks(nav).forEach((href) => checkTarget(href, file, true));
  }
});
