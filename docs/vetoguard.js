import {installServiceTarget} from "./lib/service-target-desk.js";
import {VETO_GUARD_CARD_VERSION} from "./lib/closure-scorecard.js";

installServiceTarget({page:"vetoguard", version:VETO_GUARD_CARD_VERSION, workerURL:new URL("./lib/vetoguard-report-worker.js",import.meta.url)});
