import {installServiceTarget} from "./lib/service-target-desk.js";
import {VETO_SAVE_CARD_VERSION} from "./lib/closure-scorecard.js";

installServiceTarget({page:"vetosave", version:VETO_SAVE_CARD_VERSION, workerURL:new URL("./lib/vetosave-report-worker.js",import.meta.url)});
