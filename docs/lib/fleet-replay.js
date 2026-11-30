import { FLEET_DEPOTS } from "./fleetweek.js";
import { moveName, roundName } from "./overnight-view.js";

export function fleetEvidence({observation, action, ledger}) {
  const income = ledger.gross - ledger.loadedCost - ledger.emptyCost - ledger.penalty;
  const ok = income === ledger.net;
  const moves = action.moves.map((code, i) => "Truck " + (i + 1) + " · " + moveName(code, observation, i));
  const locations = action.positions.map((depot, i) => FLEET_DEPOTS[observation.positions[i]] + " → " + FLEET_DEPOTS[depot]);
  return {when:roundName(observation.epoch), decision:moves.join(". ") + ".",
    change:locations.join(" / ") + ". Week net " + (ledger.net - action.net) + " → " + ledger.net + " credits.",
    check:(ok ? "Balanced" : "Mismatch") + " · " + ledger.gross + " freight − " + ledger.loadedCost + " loaded travel − " +
      ledger.emptyCost + " empty travel − " + ledger.penalty + " penalties = " + income + " credits.", ok};
}
