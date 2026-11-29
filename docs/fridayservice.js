import {installServiceTarget} from "./lib/service-target-desk.js";
import {FRIDAY_SERVICE_CARD_VERSION} from "./lib/closure-scorecard.js";

installServiceTarget({page:"fridayservice", version:FRIDAY_SERVICE_CARD_VERSION, workerURL:new URL("./lib/fridayservice-report-worker.js",import.meta.url)});
