import {checkTargetBoard} from "../fridayservice/check-target-board.mjs";
import {VETOGUARD_REFERENCES, loadVetoGuardBank} from "../../docs/lib/vetoguard-study.js";

await checkTargetBoard({
  data:new URL("../../docs/data/vetoguard/", import.meta.url),
  loadBank:loadVetoGuardBank, references:VETOGUARD_REFERENCES, contracts:131072,
});
