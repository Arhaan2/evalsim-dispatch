import {installClosureDesk} from "./lib/closure-desk.js";
import {REOPEN_SWITCH_CARD_VERSION} from "./lib/closure-scorecard.js";

installClosureDesk({page:"reopenswitch", workerURL:new URL("./lib/reopenswitch-report-worker.js",import.meta.url), version:REOPEN_SWITCH_CARD_VERSION});
