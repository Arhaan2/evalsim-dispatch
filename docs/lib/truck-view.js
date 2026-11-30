import { text } from "./freight-view.js";

// Rewinding crosses the leg that just finished, even if the selected earlier
// decision was a wait. A different truck or a replay jump has no connecting leg.
export function travelBetween(previous, current, direction) {
  if (!previous || !current || previous.id !== current.id) return;
  const forward = direction === 1;
  if (!forward && direction !== -1) return;
  const leg = forward ? current : previous;
  const before = forward ? previous : current;
  if (before.to !== leg.from || leg.from === leg.to) return;
  return {from:leg.from, to:leg.to, loaded:leg.loaded, start:forward ? 0 : 1, end:forward ? 1 : 0};
}

export function createTruckView(network) {
  const element = document.createElement("details");
  element.className = "truck-view";
  element.open = true;
  const summary = text("summary", "3D truck replay");
  const picker = text("label", "Follow ");
  picker.className = "truck-picker";
  const select = document.createElement("select");
  picker.append(select);
  const repeat = text("button", "Replay leg");
  repeat.type = "button";
  repeat.className = "truck-repeat";
  const figure = document.createElement("figure");
  const canvas = document.createElement("canvas");
  canvas.className = "truck-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const caption = document.createElement("figcaption");
  const status = document.createElement("div");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const routeName = text("strong", "");
  routeName.className = "truck-route-name";
  const leg = text("span", "");
  leg.className = "truck-leg";
  const tools = document.createElement("div");
  tools.className = "truck-toolbar";
  tools.append(picker, repeat);
  status.append(routeName, leg);
  caption.append(status, tools);
  figure.append(canvas, caption);
  element.append(summary, figure);

  const names = new Map(network.nodes.map(node => [node.id, node.name]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let scene, pending, entryObserver, playOnEntry = false, disposed = false, failed = false;
  let trucks = [], truck;
  function updateControls() {
    repeat.disabled = !scene || reduced.matches || !truck || truck.from === truck.to;
    repeat.title = reduced.matches ? "Reduced motion is enabled" : "";
  }
  function cancelEntry() {
    playOnEntry = false;
    entryObserver?.disconnect();
    entryObserver = null;
  }
  function playLeg() {
    cancelEntry();
    if (!scene || reduced.matches || truck.from === truck.to) return;
    const {from, to, loaded} = truck;
    scene.show({...truck, progress:0});
    scene.show(truck, {travel:{from, to, loaded, start:0, end:1}});
  }
  function playWhenVisible() {
    if (!playOnEntry || entryObserver || !window.IntersectionObserver) return;
    entryObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= .35) playLeg();
    }, {threshold:.35});
    entryObserver.observe(canvas);
  }
  function renderScene(travel) {
    if (!truck || !element.open || disposed || failed) return;
    if (scene) {
      scene.show(truck, {travel});
      playWhenVisible();
      return;
    }
    if (pending) return;
    pending = import("./truck-scene.js").then(({createTruckScene}) => {
      if (disposed || !element.open) return;
      scene = createTruckScene(canvas, network);
      if (!scene) throw Error("Canvas unavailable");
      scene.show(truck);
      playWhenVisible();
    }).catch(() => {
      if (disposed) return;
      failed = true;
      canvas.hidden = true;
      summary.textContent = "Truck route";
    }).finally(() => { pending = null; updateControls(); });
  }
  function updateTruck(direction = 0, opening = false) {
    cancelEntry();
    const previous = truck;
    truck = trucks.find(item => item.id === select.value) ?? trucks[0];
    playOnEntry = opening && element.open && !reduced.matches && truck.from !== truck.to;
    select.value = truck.id;
    const origin = names.get(truck.from), destination = names.get(truck.to);
    routeName.textContent = truck.from === truck.to ? "At " + destination : origin + " → " + destination;
    const activity = truck.from === truck.to ? "Waiting" : truck.loaded ? "Hauling freight" : "Moving empty";
    leg.textContent = activity + " · " + truck.miles + (truck.miles === 1 ? " mile" : " miles");
    updateControls();
    renderScene(travelBetween(previous, truck, direction));
  }
  select.onchange = () => updateTruck();
  repeat.onclick = playLeg;
  element.ontoggle = () => {
    if (element.open) {
      if (!scene) renderScene();
    } else {
      cancelEntry();
      scene?.destroy();
      scene = null;
    }
    updateControls();
  };
  function onMotionChange() {
    if (reduced.matches) cancelEntry();
    updateControls();
  }
  reduced.addEventListener("change", onMotionChange);
  function show(nextTrucks, direction, opening) {
    const selection = select.value;
    if (nextTrucks.length !== trucks.length || nextTrucks.some((t, i) => t.id !== trucks[i].id || t.label !== trucks[i].label)) {
      select.replaceChildren(...nextTrucks.map(t => new Option(t.label, t.id)));
      if (nextTrucks.some(t => t.id === selection)) select.value = selection;
    }
    trucks = nextTrucks;
    updateTruck(direction, opening);
  }
  function destroy() {
    disposed = true;
    cancelEntry();
    element.ontoggle = null;
    scene?.destroy();
    reduced.removeEventListener("change", onMotionChange);
    element.remove();
  }
  return {element, network, show, destroy};
}
