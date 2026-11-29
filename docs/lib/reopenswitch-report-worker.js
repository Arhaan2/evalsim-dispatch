import {REOPENSWITCH_SUITE,REOPENSWITCH_SPLITS,verifyReopenSwitchReport} from "./reopenswitch-benchmark.js";
import {loadReopenSwitchBank} from "./reopenswitch-study.js";
import {REOPEN_SWITCH_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:REOPENSWITCH_SUITE, splits:REOPENSWITCH_SPLITS, verify:verifyReopenSwitchReport, page:"reopenswitch", loadCaseBank:loadReopenSwitchBank, maxReportMiB:64, version:REOPEN_SWITCH_CARD_VERSION});
