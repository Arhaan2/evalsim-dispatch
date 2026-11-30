import { text } from "./freight-view.js";
import { createTruckView } from "./truck-view.js";

export function decisionReplay(title = "Decision replay", emptyMessage = "") {
  const element = document.createElement("section");
  element.className = "decision-replay";
  element.setAttribute("aria-label", title);
  const heading = text("h3", title), bar = document.createElement("div");
  const previous = text("button", "Previous"), next = text("button", "Next");
  const count = text("span", ""), controls = document.createElement("div");
  for (const button of [previous, next]) button.type = "button";
  controls.className = "replay-controls";
  controls.append(previous, count, next);
  bar.className = "replay-heading";
  bar.append(heading, controls);
  const body = document.createElement("div");
  body.className = "replay-evidence";
  body.setAttribute("aria-live", "polite");
  body.setAttribute("aria-atomic", "true");
  const chooser = text("label", "Replay path ");
  const select = document.createElement("select");
  chooser.className = "replay-source";
  chooser.hidden = true;
  chooser.append(select);
  element.append(bar, chooser, body);

  let steps = [], index = 0, lastFrame, truckView;
  function render(playLeg = false, truckId) {
    element.hidden = !steps.length && !emptyMessage;
    controls.hidden = !steps.length;
    const current = steps[index];
    if (truckView && current?.route?.network !== truckView.network) {
      truckView.destroy();
      truckView = null;
    }
    if (!steps.length) {
      lastFrame = undefined;
      body.replaceChildren(text("span", emptyMessage));
      return;
    }
    if (current.route && (current !== lastFrame || truckId)) {
      if (!truckView) {
        truckView = createTruckView(current.route.network);
        body.before(truckView.element);
      }
      let direction = 0;
      if (lastFrame && lastFrame === steps[index - 1]) direction = 1;
      if (lastFrame && lastFrame === steps[index + 1]) direction = -1;
      truckView.show(current.route.trucks, direction, playLeg, truckId);
    }
    lastFrame = current;
    count.textContent = (index + 1) + " / " + steps.length;
    previous.disabled = index === 0;
    next.disabled = index === steps.length - 1;
    const description = document.createElement("dl");
    for (const [label, value] of [["Decision", current.decision], ["What changed", current.change], ["Check", current.check]]) {
      const entry = document.createElement("div");
      entry.append(text("dt",label), text("dd",value));
      description.append(entry);
    }
    body.replaceChildren(text("span", "Step " + (index + 1) + " of " + steps.length + ". " + current.when), description);
    body.dataset.checked = String(current.ok);
  }
  previous.onclick = () => { if (index > 0) { index--; render(); } };
  next.onclick = () => { if (index + 1 < steps.length) { index++; render(); } };
  function show(frames, position = frames.length - 1, {playLeg = false, truckId} = {}) {
    steps = frames;
    index = Math.max(0, Math.min(position, steps.length - 1));
    render(playLeg, truckId);
  }
  function showPaths(paths, selected, position) {
    select.replaceChildren(...paths.map(([name], i) => new Option(name, String(i))));
    select.selectedIndex = selected;
    chooser.hidden = paths.length < 2;
    select.onchange = () => {
      lastFrame = undefined;
      show(paths[select.selectedIndex][1], index);
    };
    show(paths[selected][1], position);
  }
  render();
  return {element, show, showPaths, follow(frames, position) {
    show(position < 0 ? [] : frames, position);
    controls.hidden = true;
  }};
}

export function recordFreightStep(world, state, action, frames) {
  const before = world.observe(state);
  const after = world.step(state, action);
  const score = world.verify(state);
  const ok = !score.violations.length && score.net === after.net && score.accepted === after.capacity - after.slots;
  const survey = action === "buy" || action === "skip";
  const offer = before.offer;
  const decision = survey ? (action === "buy" ? "Buy the demand survey." : "Skip the demand survey.") :
    (action === "accept" ? "Book" : "Pass on") + " the " + offer.lane + " load worth " + offer.net + " net credits.";
  const event = action === "buy" ? "The reading showed " + after.reading + " of 6 high. " :
    action === "skip" ? "The survey window closed. " : "Wave " + (before.wave + 1) + " closed. ";
  frames.push({when: survey ? "Before wave six" : "Wave " + (before.wave + 1), decision,
    change: event + "Net credits " + before.net + " → " + after.net + ". Open slots " + before.slots + " → " + after.slots + ".",
    check: ok ? "Reconciled " + score.accepted + (score.accepted === 1 ? " signed load" : " signed loads") +
      (score.feePaid ? " and a survey fee of " + score.feePaid : "") + " against the ledger. Net " + score.net + " credits." :
      "Ledger mismatch. " + (score.violations.join(" ") || "The signed loads disagree with the displayed balance."),
    ok});
  return after;
}

// A linked desk is initially hidden while its saved actions are restored. The
// published study above it can grow again when the evidence and local font load.
export async function settleReplayLink(loading, hashes = ["#session", "#compare"]) {
  const hash = location.hash;
  if (!hashes.includes(hash)) return;
  if (performance.getEntriesByType("navigation")[0]?.type === "back_forward") return;
  const target = document.getElementById(hash.slice(1));
  if (!target?.getClientRects().length) return;
  const controls = new AbortController();
  const cancel = () => controls.abort();
  for (const event of ["pointerdown", "touchstart", "wheel", "keydown", "hashchange", "pagehide"]) {
    window.addEventListener(event, cancel, {once:true, passive:true, signal:controls.signal});
  }
  function align() {
    if (!controls.signal.aborted && location.hash === hash && target.getClientRects().length) {
      target.scrollIntoView({block:"start", behavior:"instant"});
    }
  }
  try {
    align();
    await loading;
    align();
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    align();
  } finally {
    controls.abort();
  }
}
