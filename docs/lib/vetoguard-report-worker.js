import {VETOGUARD_SUITE,VETOGUARD_SPLITS,verifyVetoGuardReport} from "./vetoguard-benchmark.js";
import {loadVetoGuardBank} from "./vetoguard-study.js";
import {VETO_GUARD_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:VETOGUARD_SUITE, splits:VETOGUARD_SPLITS, verify:verifyVetoGuardReport, page:"vetoguard", loadCaseBank:loadVetoGuardBank, maxReportMiB:64, version:VETO_GUARD_CARD_VERSION});
