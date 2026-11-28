import {installClosureDesk} from "./lib/closure-desk.js";
import {FRIDAY_RETURN_CARD_VERSION} from "./lib/closure-scorecard.js";

installClosureDesk({page:"fridayreturn", workerURL:new URL("./lib/fridayreturn-report-worker.js",import.meta.url), version:FRIDAY_RETURN_CARD_VERSION});
