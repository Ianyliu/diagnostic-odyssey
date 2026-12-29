#!/usr/bin/env Rscript
# ESAQ time-burden sensitivity analysis (exploratory; not a release artifact).
# Writes one aggregate JSON file. Released estimates are not changed.

source(file.path("analysis", "r", "meps", "bootstrap.R"))

required_packages <- c("haven", "jsonlite", "survey")
missing_packages <- required_packages[!vapply(required_packages, requireNamespace, logical(1), quietly = TRUE)]
if (length(missing_packages)) {
  stop(
    "Missing R packages: ", paste(missing_packages, collapse = ", "),
    ". Run Rscript analysis/r/install_dependencies.R",
    call. = FALSE
  )
}

args <- commandArgs(trailingOnly = TRUE)
output_arg <- grep("^--output=", args, value = TRUE)
output_dir <- if (length(output_arg)) {
  sub("^--output=", "", output_arg[[1]])
} else {
  repo_path("artifacts", "generated", "meps-2024-esaq-time-sensitivity")
}
dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)

data <- load_hc256()
input_path <- attr(data, "hc256_path")
source_integrity_policy <- read_hc256_source_integrity()
input_sha256 <- assert_sha256_matches(
  input_path,
  source_integrity_policy$expected_extracted_dta_sha256,
  "MEPS HC-256 analytical input"
)
assert_esaq_time_sensitivity_variables(data)

data <- construct_long_covid_cohort(data)
designs <- build_meps_designs(data)
domain <- current_long_covid_domain(designs$esaq)

code_commit <- tryCatch(
  trimws(system("git rev-parse HEAD", intern = TRUE, ignore.stderr = TRUE)[[1]]),
  error = function(e) "unknown"
)

result <- list(
  analysis_id = "meps24-esaq-time-sensitivity",
  status = "exploratory_sensitivity_not_released",
  generated_at = format(Sys.time(), tz = "UTC", format = "%Y-%m-%dT%H:%M:%SZ"),
  code_commit = code_commit,
  input_sha256 = input_sha256,
  expected_input_sha256 = source_integrity_policy$expected_extracted_dta_sha256,
  input_sha256_match = TRUE,
  domain = paste(
    "Adults age 18-64 classified operational-current at the earlier Round 3/1 2024 interview,",
    "ESAQELIG=1, positive ESAQWT24F (the released ESAQ time-estimate domain)"
  ),
  domain_unweighted_n = nrow(domain$variables),
  weight_variable = "ESAQWT24F",
  variance_stratum_variable = "VARSTR",
  variance_psu_variable = "VARPSU",
  motivation = paste(
    "AHRQ HC-256 documentation section C.2.5.8 (Time Burden of Health Care) cautions about",
    "paper-mode item nonresponse and possible annual hours reported under the weekly period,",
    "and encourages medians, ordinal categories, recoding weekly reports and sensitivity analyses."
  ),
  limitations = list(
    "Exploratory sensitivity analysis; no scenario replaces a released estimate.",
    "Scenarios are alternative assumptions, not corrections; the true share of misreported weekly values is unknown.",
    "Weekly-period subgroups in this domain are small, so scenario differences are imprecise.",
    "Item nonresponse is not imputed; all scenarios are complete-case."
  ),
  measures = estimate_esaq_time_sensitivity(designs),
  package_versions = as.list(vapply(
    required_packages,
    function(x) as.character(utils::packageVersion(x)),
    character(1)
  )),
  r_version = R.version.string
)

output_path <- file.path(output_dir, "esaq-time-sensitivity.json")
jsonlite::write_json(
  result,
  output_path,
  pretty = TRUE, auto_unbox = TRUE, null = "null", na = "null", digits = NA
)

for (measure in result$measures) {
  message("== ", measure$measure_id)
  for (s in measure$scenarios) {
    message(sprintf(
      "  %-32s %10.3f  [%9.3f, %9.3f]  n=%d",
      s$scenario_id, s$value, s$interval_low, s$interval_high, s$unweighted_n
    ))
  }
}
message("Sensitivity output: ", output_path)
