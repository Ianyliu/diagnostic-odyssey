# Can the missing burden domains and the payer split be estimated reliably?
#
# Issue #30 asks which remaining burden measures are defensible, and issue #31
# (part B) asks whether spending can be split by source of payment. This module
# answers both for the released person-level cohort. It reports a screened,
# aggregate evaluation for methods review. It is not a release artifact and
# changes no released estimate.

# The precision rule already used for linked-condition candidates: at least 60
# respondents, relative standard error (RSE) below 0.30 to report, 0.30 to 0.50
# only with a caution, and nothing above 0.50.
GAP_MINIMUM_N <- 60L
GAP_RSE_REPORTABLE <- 0.30
GAP_RSE_MAXIMUM <- 0.50
# HC-256 payer amounts are whole dollars, so ten rounded parts can miss the
# rounded total by a few dollars.
PAYER_ROUNDING_TOLERANCE <- 5

GAP_CI_SOURCE <- "full PERSON / PERWT24F survey design"

screen_gap_precision <- function(unweighted_n, relative_standard_error) {
  if (unweighted_n < GAP_MINIMUM_N) {
    return("withhold_small_sample")
  }
  if (!is.finite(relative_standard_error) || relative_standard_error > GAP_RSE_MAXIMUM) {
    return("withhold_unstable")
  }
  if (relative_standard_error >= GAP_RSE_REPORTABLE) "caution" else "stable"
}

# Attach the screen and drop the numbers of a withheld result, keeping why.
gap_result <- function(statistic, unit, result) {
  rse <- result$relative_standard_error
  status <- screen_gap_precision(result$unweighted_n, rse)
  record <- list(
    statistic = statistic,
    unit = unit,
    precision = status,
    unweighted_n = as.integer(result$unweighted_n),
    relative_standard_error = rse
  )
  if (startsWith(status, "withhold")) {
    return(record)
  }
  c(record, result[c("value", "standard_error", "interval_low", "interval_high", "interval_type")])
}

# --- Source of payment (issue #31 B) -----------------------------------------

payer_groups <- function() {
  list(
    list(id = "out-of-pocket", label = "Self or family", variables = "TOTSLF24"),
    list(id = "private", label = "Private insurance, including TRICARE", variables = c("TOTPRV24", "TOTTRI24")),
    list(id = "medicare", label = "Medicare", variables = "TOTMCR24"),
    list(id = "medicaid", label = "Medicaid", variables = "TOTMCD24"),
    list(
      id = "other",
      label = "VA/CHAMPVA, other federal, state or local, workers' compensation and other sources",
      variables = c("TOTVA24", "TOTOFD24", "TOTSTL24", "TOTWCP24", "TOTOSR24")
    )
  )
}

payer_variables <- function() {
  unlist(lapply(payer_groups(), function(group) group$variables))
}

# Every person's payer amounts must add up to their total before any split is
# estimated. A reserved code or a gap larger than rounding stops the analysis.
reconcile_payers <- function(data) {
  variables <- payer_variables()
  missing <- setdiff(c("TOTEXP24", variables), names(data))
  if (length(missing)) {
    stop("HC-256 file is missing payer variables: ", paste(missing, collapse = ", "), call. = FALSE)
  }
  amounts <- vapply(data[variables], as.numeric, numeric(nrow(data)))
  dim(amounts) <- c(nrow(data), length(variables))
  total <- as.numeric(data$TOTEXP24)
  if (anyNA(amounts) || anyNA(total) || any(amounts < 0) || any(total < 0)) {
    stop("Payer amounts contain missing or reserved values.", call. = FALSE)
  }
  difference <- abs(rowSums(amounts) - total)
  if (any(difference > PAYER_ROUNDING_TOLERANCE)) {
    stop("Payer amounts do not add up to TOTEXP24 for ", sum(difference > PAYER_ROUNDING_TOLERANCE), " people.", call. = FALSE)
  }
  list(people_checked = nrow(data), maximum_difference_usd = max(difference))
}

survey_ratio_result <- function(design, numerator, denominator, ci_reference_design, ci_df_source) {
  assert_survey_available()
  stat <- survey::svyratio(
    stats::as.formula(paste0("~", numerator)),
    stats::as.formula(paste0("~", denominator)),
    design
  )
  value <- unname(stats::coef(stat)[[1]])
  standard_error <- unname(survey::SE(stat)[[1]])
  ci_df <- validate_ci_df(survey_df(ci_reference_design, ci_df_source), ci_df_source)
  ci <- t_interval(value, standard_error, ci_df)
  low <- max(0, ci[["low"]])
  high <- min(1, ci[["high"]])
  c(
    list(
      value = value,
      standard_error = standard_error,
      interval_low = low,
      interval_high = high,
      interval_type = sprintf(
        "95%% t CI for a ratio of totals, bounded [0,1] (Taylor linearization; df=%g from %s)",
        ci_df, ci_df_source
      )
    ),
    survey_precision_metadata(design, numerator, value, standard_error, low, high, ci_df, ci_df_source)
  )
}

evaluate_payer_split <- function(designs) {
  reconciliation <- reconcile_payers(designs$person$variables)
  domain <- current_long_covid_domain(designs$person)
  total <- as.numeric(domain$variables$TOTEXP24)
  groups <- lapply(payer_groups(), function(group) {
    amount <- rowSums(vapply(
      domain$variables[group$variables], as.numeric, numeric(nrow(domain$variables))
    ))
    d <- set_design_variable(domain, ".do_payer", amount)
    d <- set_design_variable(d, ".do_total", total)
    list(
      payer_id = group$id,
      label = group$label,
      variables = as.list(group$variables),
      unweighted_payers_n = sum(amount > 0),
      results = list(
        gap_result("mean", "USD/person/year", survey_mean_result(
          d, ".do_payer", meps_nonnegative, designs$person, GAP_CI_SOURCE
        )),
        gap_result("share_of_total_spending", "proportion", survey_ratio_result(
          d, ".do_payer", ".do_total", designs$person, GAP_CI_SOURCE
        )),
        gap_result("share_of_people_with_any_payment", "proportion", survey_proportion_result(
          d, ".do_payer", function(x) as.numeric(x > 0), designs$person, GAP_CI_SOURCE
        ))
      )
    )
  })
  list(reconciliation = reconciliation, groups = groups)
}

# --- Work, function, access and financial friction (issue #30) ----------------

# Map reviewed codes to 1 and 0; every other code (refused, don't know,
# inapplicable) stays missing and is never read as "No".
gap_indicator <- function(x, yes, no) {
  code <- as.numeric(x)
  out <- rep(NA_real_, length(code))
  out[code %in% yes] <- 1
  out[code %in% no] <- 0
  out
}

gap_measure_specs <- function() {
  yes_no <- function(variable) function(data) gap_indicator(data[[variable]], 1, 2)
  list(
    list(
      id = "covid-reduced-ability-any", domain = "work-function", variables = "COVREDABIL31",
      label = "COVID-19 or Long COVID symptoms reduce ability to carry out day-to-day activities at all",
      universe = "Everyone in the cohort", value = function(data) gap_indicator(data$COVREDABIL31, c(2, 3, 4), 1)
    ),
    list(
      id = "covid-reduced-ability-a-lot", domain = "work-function", variables = "COVREDABIL31",
      label = "COVID-19 or Long COVID symptoms reduce that ability a lot",
      universe = "Everyone in the cohort", value = function(data) gap_indicator(data$COVREDABIL31, 3, c(1, 2, 4))
    ),
    list(
      id = "work-school-housework-limitation", domain = "work-function", variables = "ACTLIM31",
      label = "Any limitation in work, housework or school, from any health condition",
      universe = "Everyone in the cohort", value = yes_no("ACTLIM31")
    ),
    list(
      id = "work-limitation", domain = "work-function", variables = c("ACTLIM31", "WRKLIM31"),
      label = "Limitation in work at a job, from any health condition",
      universe = "Everyone in the cohort; people with no activity limitation were not asked and count as No",
      value = function(data) {
        out <- gap_indicator(data$WRKLIM31, 1, 2)
        out[as.numeric(data$ACTLIM31) %in% 2] <- 0
        out
      }
    ),
    list(
      id = "social-limitation", domain = "work-function", variables = "SOCLIM31",
      label = "Limitation in social activities, from any health condition",
      universe = "Everyone in the cohort", value = yes_no("SOCLIM31")
    ),
    list(
      id = "cognitive-limitation", domain = "work-function", variables = "COGLIM31",
      label = "Cognitive limitation, from any health condition",
      universe = "Everyone in the cohort", value = yes_no("COGLIM31")
    ),
    list(
      id = "missed-work-any", domain = "work-function", variables = "DDNWRK24_M24",
      label = "Missed at least one day of work because of illness or injury in 2024",
      universe = "People with a job for whom days could be computed",
      value = function(data) {
        days <- meps_nonnegative(data$DDNWRK24_M24)
        ifelse(is.na(days), NA_real_, as.numeric(days > 0))
      }
    ),
    list(
      id = "missed-work-days-mean", domain = "work-function", variables = "DDNWRK24_M24",
      label = "Days of work missed because of illness or injury in 2024",
      universe = "People with a job for whom days could be computed", unit = "days/person/year",
      value = function(data) meps_nonnegative(data$DDNWRK24_M24)
    ),
    list(
      id = "travel-over-30-minutes", domain = "access-friction", variables = "TMTKUS42",
      label = "Usual source of care is more than 30 minutes away",
      universe = "People with a usual source of care they travel to",
      value = function(data) gap_indicator(data$TMTKUS42, 3:6, 1:2)
    ),
    list(
      id = "delayed-care-for-cost", domain = "financial-friction", variables = "DLAYCA42",
      label = "Delayed medical care because of cost",
      universe = "Everyone in the cohort", value = yes_no("DLAYCA42")
    ),
    list(
      id = "could-not-afford-care", domain = "financial-friction", variables = "AFRDCA42",
      label = "Did not get medical care because it was unaffordable",
      universe = "Everyone in the cohort", value = yes_no("AFRDCA42")
    ),
    list(
      id = "delayed-prescription-for-cost", domain = "financial-friction", variables = "DLAYPM42",
      label = "Delayed getting a prescription because of cost",
      universe = "Everyone in the cohort", value = yes_no("DLAYPM42")
    ),
    list(
      id = "family-problem-paying-bills", domain = "financial-friction", variables = "PROBPY42",
      label = "Family has problems paying medical bills",
      universe = "Everyone in the cohort; the answer describes the family, not the person",
      value = yes_no("PROBPY42")
    )
  )
}

evaluate_gap_measures <- function(designs) {
  specs <- gap_measure_specs()
  missing <- setdiff(unlist(lapply(specs, function(s) s$variables)), names(designs$person$variables))
  if (length(missing)) {
    stop("HC-256 file is missing evaluation variables: ", paste(missing, collapse = ", "), call. = FALSE)
  }
  domain <- current_long_covid_domain(designs$person)
  lapply(specs, function(spec) {
    is_mean <- !is.null(spec$unit)
    d <- set_design_variable(domain, ".do_gap", spec$value(domain$variables))
    estimator <- if (is_mean) survey_mean_result else survey_proportion_result
    result <- estimator(d, ".do_gap", function(x) x, designs$person, GAP_CI_SOURCE)
    list(
      measure_id = spec$id,
      domain = spec$domain,
      label = spec$label,
      universe = spec$universe,
      variables = as.list(spec$variables),
      result = gap_result(
        if (is_mean) "mean" else "proportion",
        if (is_mean) spec$unit else "proportion",
        result
      )
    )
  })
}
