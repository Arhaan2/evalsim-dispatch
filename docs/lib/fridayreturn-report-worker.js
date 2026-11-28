import {FRIDAYRETURN_SUITE,FRIDAYRETURN_SPLITS,verifyFridayReturnReport} from "./fridayreturn-benchmark.js";
import {loadFridayReturnBank} from "./fridayreturn-study.js";
import {FRIDAY_RETURN_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:FRIDAYRETURN_SUITE, splits:FRIDAYRETURN_SPLITS, verify:verifyFridayReturnReport, page:"fridayreturn", loadCaseBank:loadFridayReturnBank, maxReportMiB:64, version:FRIDAY_RETURN_CARD_VERSION});
