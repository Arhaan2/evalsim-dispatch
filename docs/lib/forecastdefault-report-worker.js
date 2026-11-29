import {FORECASTDEFAULT_SUITE,FORECASTDEFAULT_SPLITS,verifyForecastDefaultReport} from "./forecastdefault-benchmark.js";
import {loadForecastDefaultBank} from "./forecastdefault-study.js";
import {FORECAST_DEFAULT_CARD_VERSION} from "./closure-scorecard.js";
import {installClosureReportWorker} from "./closure-report-desk.js";

installClosureReportWorker({suite:FORECASTDEFAULT_SUITE, splits:FORECASTDEFAULT_SPLITS, verify:verifyForecastDefaultReport, page:"forecastdefault", loadCaseBank:loadForecastDefaultBank, maxReportMiB:64, version:FORECAST_DEFAULT_CARD_VERSION});
