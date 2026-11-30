import {createTruckView} from "./lib/truck-view.js";
import {fleetReplayLink} from "./lib/fleet-replay-link.js";

const byId = id => document.getElementById(id);
const preview = byId("preview");
const record = JSON.parse(byId("fleet-preview-data").textContent);
const {week, frames, network} = record;
const embedded = window.parent !== window;
const fullReplay = byId("full-replay");
let index = 0, selectedTruck = "truck-1", parentOrigin = "*";

if (embedded) {
  fullReplay.hidden = true;
  if (document.referrer) parentOrigin = new URL(document.referrer).origin;
  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.data?.type !== "evalsim:fleet-preview:request") return;
    parentOrigin = event.origin === "null" ? "*" : event.origin;
    announce();
  });
}

function announce() {
  const truck = frames[index].trucks.findIndex(item => item.id === selectedTruck) + 1;
  const step = index + 1;
  fullReplay.href = fleetReplayLink(week, step, truck, location.href);
  if (embedded) {
    window.parent.postMessage({
      type:"evalsim:fleet-preview", height:Math.ceil(preview.getBoundingClientRect().height), step, truck
    }, parentOrigin);
  }
}

const view = createTruckView(network, {collapsible:false, onSelect(id) {
  selectedTruck = id;
  announce();
}});
byId("truck").append(view.element);

function draw(direction, playOpening = false) {
  const frame = frames[index];
  byId("moment").textContent = frame.when;
  byId("position").textContent = "Decision " + (index + 1) + " of " + frames.length;
  byId("previous").disabled = index === 0;
  byId("next").disabled = index === frames.length - 1;
  byId("decision").textContent = frame.decision;
  byId("balance").textContent = "Week net " + frame.before + " → " + frame.net + " credits · " + (frame.ok ? "Balanced" : "Mismatch");
  byId("equation").textContent = frame.check;
  byId("ledger").dataset.checked = String(frame.ok);
  view.show(frame.trucks, direction, playOpening);
  announce();
}

byId("previous").onclick = () => { if (index > 0) { index--; draw(-1); } };
byId("next").onclick = () => { if (index + 1 < frames.length) { index++; draw(1); } };
byId("player").hidden = false;
draw(0, true);
preview.dataset.ready = "true";
if (embedded) {
  new ResizeObserver(announce).observe(preview);
  window.addEventListener("pageshow", announce);
}
