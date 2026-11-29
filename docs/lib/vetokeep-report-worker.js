import {VETOKEEP_SUITE,VETOKEEP_SPLITS,verifyVetoKeepReport} from "./vetokeep-benchmark.js";
import {loadVetoKeepBank} from "./vetokeep-study.js";
import {VETO_KEEP_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:VETOKEEP_SUITE, splits:VETOKEEP_SPLITS, verify:verifyVetoKeepReport, page:"vetokeep", loadCaseBank:loadVetoKeepBank, maxReportMiB:64, version:VETO_KEEP_CARD_VERSION});
