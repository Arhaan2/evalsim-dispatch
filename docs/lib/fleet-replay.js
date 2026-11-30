import { FLEET_DEPOTS, fleetLegMiles } from "./fleetweek.js";
import { moveName, roundName } from "./overnight-view.js";

// Illustrative road geometry. Each recorded leg gets its mileage from the simulation.
export const FLEET_ROUTE_NETWORK = {
  nodes: [
    {id:"Harbor", name:"Harbor", x:0, z:0},
    {id:"Inland", name:"Inland", x:178, z:-91},
    {id:"Junction", name:"Junction", x:285, z:146}
  ],
  roads: [
    {from:"Harbor", to:"Inland", points:[[0,0],[41,-12],[90,-48],[129,-50],[178,-91]]},
    {from:"Harbor", to:"Junction", points:[[0,0],[42,28],[99,50],[149,84],[213,105],[285,146]]},
    {from:"Inland", to:"Junction", points:[[178,-91],[203,-56],[221,6],[245,74],[285,146]]}
  ]
};

export function fleetEvidence({observation, action, ledger}) {
  const income = ledger.gross - ledger.loadedCost - ledger.emptyCost - ledger.penalty;
  const ok = income === ledger.net;
  const trucks = action.moves.map((code, i) => {
    const origin = observation.positions[i], destination = action.positions[i];
    return {
      id:"truck-" + (i + 1), label:"Truck " + (i + 1),
      from:FLEET_DEPOTS[origin], to:FLEET_DEPOTS[destination], miles:fleetLegMiles(origin, destination),
      loaded:observation.orders.some(order => order.id === code), action:moveName(code, observation, i)
    };
  });
  const moves = trucks.map(truck => truck.label + " · " + truck.action);
  const locations = trucks.map(truck => truck.from + " → " + truck.to);
  return {when:roundName(observation.epoch), route:{network:FLEET_ROUTE_NETWORK, trucks}, decision:moves.join(". ") + ".",
    change:locations.join(" / ") + ". Week net " + (ledger.net - action.net) + " → " + ledger.net + " credits.",
    check:(ok ? "Balanced" : "Mismatch") + " · " + ledger.gross + " freight − " + ledger.loadedCost + " loaded travel − " +
      ledger.emptyCost + " empty travel − " + ledger.penalty + " penalties = " + income + " credits.", ok};
}
