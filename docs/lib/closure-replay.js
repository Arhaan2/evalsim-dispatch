import { traceClosure } from "./closure-view.js";
import { decisionReplay } from "./decision-replay.js";
import { fleetEvidence } from "./fleet-replay.js";

const opening = {
  closure:"constantId", longrepair:"constantId", shortdefault:"shortId", longmove:"shortId",
  moverecall:"shortId", switchcost:"shortId", addguard:"shortId"
};

export function installClosureReplays(page) {
  if (!Object.hasOwn(opening, page)) return;
  let published;
  for (const item of document.querySelectorAll(".night-case")) {
    const journal = decisionReplay("Selected dispatch replay");
    let selection = 0;
    item.querySelector(".call-row").addEventListener("click", async event => {
      const choice = event.target.closest("button[data-pick]");
      if (!choice) return;
      const version = ++selection;
      try {
        published ??= fetch("./data/" + page + "/results.json").then(response => {
          if (!response.ok) throw Error("Replay data unavailable.");
          return response.json();
        }).catch(error => { published = null; throw error; });
        const results = await published;
        if (version !== selection || choice.getAttribute("aria-pressed") !== "true") return;
        const row = results.splits.test.examples.find(e => e.seed + "-" + e.epoch === item.dataset.case);
        if (!row) throw Error("Missing study example.");
        const chosenIsFirst = row.chosenId === row[opening[page]];
        const path = (choice.dataset.pick === "0") === chosenIsFirst ? row.chosen : row.alternative;
        const run = traceClosure(row, path.actions);
        if (run.ledger.net !== Number(choice.dataset.net) ||
            Object.keys(path.ledger).some(key => path.ledger[key] !== run.ledger[key])) throw Error("Published ledger mismatch.");
        journal.show(run.trace.map(fleetEvidence), row.epoch);
      } catch {
        if (version !== selection || choice.getAttribute("aria-pressed") !== "true") return;
        journal.show([]);
        item.querySelector(".call-status").append(" Could not reconcile the step replay. Choose the move again to retry.");
      }
    });
    document.getElementById("case-select").addEventListener("change", () => { selection++; journal.show([]); });
    item.querySelector(".call-status").after(journal.element);
  }
}
