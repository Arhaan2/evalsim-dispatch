import {VETOSAVE_SUITE,VETOSAVE_SPLITS,verifyVetoSaveReport} from "./vetosave-benchmark.js";
import {loadVetoSaveBank} from "./vetosave-study.js";
import {VETO_SAVE_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:VETOSAVE_SUITE, splits:VETOSAVE_SPLITS, verify:verifyVetoSaveReport, page:"vetosave", loadCaseBank:loadVetoSaveBank, maxReportMiB:64, version:VETO_SAVE_CARD_VERSION});
