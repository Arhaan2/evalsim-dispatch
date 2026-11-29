import {checkTargetBoard} from "../fridayservice/check-target-board.mjs";
import {VETOSAVE_REFERENCES, loadVetoSaveBank} from "../../docs/lib/vetosave-study.js";

await checkTargetBoard({
  data:new URL("../../docs/data/vetosave/", import.meta.url),
  loadBank:loadVetoSaveBank, references:VETOSAVE_REFERENCES, contracts:262144,
  arms:{fits:"fit", activeFits:"active"},
});
