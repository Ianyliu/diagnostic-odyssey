#!/usr/bin/env Rscript
# Evaluate the payer split (#31 B) and the missing burden domains (#30).
# Writes one aggregate JSON file for methods review. No released estimate changes.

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
  repo_path("artifacts", "generated", "meps-2024-candidate-gap-evaluation")
}
dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)

data <- load_hc256()
policy <- read_hc256_source_integrity()
input_sha256 <- assert_sha256_matches(
  attr(data, "hc256_path"), policy$expected_extracted_dta_sha256, "MEPS HC-256 analytical input"
)
designs <- build_meps_designs(construct_long_covid_cohort(data))

result <- list(
  analysis_id = "meps24-candidate-gap-evaluation",
  status = "exploratory_evaluation_not_released",
  generated_at = format(Sys.time(), tz = "UTC", format = "%Y-%m-%dT%H:%M:%SZ"),
  code_commit = tryCatch(
    trimws(system("git rev-parse HEAD", intern = TRUE, ignore.stderr = TRUE)[[1]]),
    error = function(e) "unknown"
  ),
  input_sha256 = input_sha256,
  cohort_definition = cohort_definition_text(),
  domain_unweighted_n = nrow(current_long_covid_domain(designs$person)$variables),
  precision_rule = list(
    minimum_unweighted_n = GAP_MINIMUM_N,
    stable_below_rse = GAP_RSE_REPORTABLE,
    withhold_above_rse = GAP_RSE_MAXIMUM
  ),
  limitations = list(
    "Candidate evaluation for methods review; nothing here is released or shown in the application.",
    "All-cause and descriptive: no payer amount or limitation is attributed to Long COVID or to delay, except that COVREDABIL31 asks respondents about COVID symptoms directly.",
    "National survey estimates; payer amounts are not state Medicaid claims.",
    "Item nonresponse is not imputed."
  ),
  payer_split = evaluate_payer_split(designs),
  measures = evaluate_gap_measures(designs)
)

output_path <- file.path(output_dir, "candidate-gap-evaluation.json")
jsonlite::write_json(result, output_path, pretty = TRUE, auto_unbox = TRUE, null = "null", na = "null", digits = NA)

show <- function(label, r) {
  numbers <- if (is.null(r$value)) "withheld" else sprintf("%.4g [%.4g, %.4g]", r$value, r$interval_low, r$interval_high)
  message(sprintf("%-34s %-34s %-24s RSE %.2f  n=%d  %s",
    label, r$statistic, numbers, r$relative_standard_error, r$unweighted_n, r$precision))
}
for (group in result$payer_split$groups) for (r in group$results) show(group$payer_id, r)
for (measure in result$measures) show(measure$measure_id, measure$result)
message("Largest payer reconciliation gap (USD): ", result$payer_split$reconciliation$maximum_difference_usd)
message("Evaluation output: ", output_path)
