import {installServiceTarget} from "./lib/service-target-desk.js";
import {VETO_KEEP_CARD_VERSION} from "./lib/closure-scorecard.js";

installServiceTarget({page:"vetokeep", version:VETO_KEEP_CARD_VERSION, workerURL:new URL("./lib/vetokeep-report-worker.js",import.meta.url)});
