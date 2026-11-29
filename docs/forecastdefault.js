import {installServiceTarget} from "./lib/service-target-desk.js";
import {FORECAST_DEFAULT_CARD_VERSION} from "./lib/closure-scorecard.js";

installServiceTarget({page:"forecastdefault", version:FORECAST_DEFAULT_CARD_VERSION, workerURL:new URL("./lib/forecastdefault-report-worker.js",import.meta.url)});
