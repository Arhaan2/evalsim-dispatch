import {checkTargetBoard} from "../fridayservice/check-target-board.mjs";
import {VETOKEEP_REFERENCES, loadVetoKeepBank} from "../../docs/lib/vetokeep-study.js";

await checkTargetBoard({
  data:new URL("../../docs/data/vetokeep/", import.meta.url),
  loadBank:loadVetoKeepBank, references:VETOKEEP_REFERENCES, contracts:262144,
});
