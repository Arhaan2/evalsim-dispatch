import {FRIDAYSERVICE_SUITE,FRIDAYSERVICE_SPLITS,verifyFridayServiceReport} from "./fridayservice-benchmark.js";
import {loadFridayServiceBank} from "./fridayservice-study.js";
import {FRIDAY_SERVICE_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:FRIDAYSERVICE_SUITE, splits:FRIDAYSERVICE_SPLITS, verify:verifyFridayServiceReport, page:"fridayservice", loadCaseBank:loadFridayServiceBank, maxReportMiB:64, version:FRIDAY_SERVICE_CARD_VERSION});
