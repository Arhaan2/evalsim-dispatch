import {checkTargetBoard} from "../fridayservice/check-target-board.mjs";
import {FORECASTDEFAULT_REFERENCES, loadForecastDefaultBank} from "../../docs/lib/forecastdefault-study.js";

await checkTargetBoard({
  data:new URL("../../docs/data/forecastdefault/", import.meta.url),
  loadBank:loadForecastDefaultBank, references:FORECASTDEFAULT_REFERENCES, contracts:262144,
  arms:{fits:"fit",diagnosticFits:"diagnostic"},
});
