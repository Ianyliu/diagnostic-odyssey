# Sensitivity analysis for the ESAQ time-burden means.
#
# AHRQ's HC-256 documentation (section C.2.5.8, "Time Burden of Health Care")
# cautions that the annualized time fields may be inflated by respondents who
# reported annual hours under the weekly reporting period, and that paper
# respondents often skipped the items. It encourages medians, ordinal
# categories, recoding weekly reports and sensitivity analyses.
#
# This module computes those alternatives for the three released time means.
# It does not change any released estimate. Its output is an aggregate,
# exploratory sensitivity record for review, not a release artifact.

ESAQ_PERIOD_WEEK <- 1
ESAQ_PERIOD_MONTH <- 2
ESAQ_PERIOD_YEAR <- 3
ESAQ_MODE_PAPER <- 1
ESAQ_MODE_WEB <- 2
# AHRQ multiplied weekly reports by 52 and monthly reports by 12. Verified
# against HC-256 before use: almost all positive weekly and monthly values
# below the top code fall on a 52x / 12x grid of quarter hours.
ESAQ_WEEKS_PER_YEAR <- 52
ESAQ_MONTHS_PER_YEAR <- 12

esaq_time_sensitivity_specs <- function() {
  list(
    list(
      config_id = "own_medical_time",
      measure_id = "own-medical-visit-time",
      released_estimate_id = "meps24-own-medical-visit-time-mean",
      hours_variable = "EQMVAM53",
      period_variable = "EQMVPER53",
      maximum = 2080
    ),
    list(
      config_id = "medical_bills_time",
      measure_id = "medical-bills-insurance-time",
      released_estimate_id = "meps24-medical-bills-insurance-time-mean",
      hours_variable = "EQMBAM53",
      period_variable = "EQMBPER53",
      maximum = 720
    ),
    list(
      config_id = "paperwork_time",
      measure_id = "healthcare-paperwork-time",
      released_estimate_id = "meps24-healthcare-paperwork-time-mean",
      hours_variable = "EQPPAM53",
      period_variable = "EQPPPER53",
      maximum = 520
    )
  )
}

esaq_time_sensitivity_required_variables <- function() {
  specs <- esaq_time_sensitivity_specs()
  c(
    vapply(specs, function(s) s$hours_variable, character(1)),
    vapply(specs, function(s) s$period_variable, character(1)),
    "ESAQMODE53"
  )
}

assert_esaq_time_sensitivity_variables <- function(data) {
  missing <- setdiff(esaq_time_sensitivity_required_variables(), names(data))
  if (length(missing)) {
    stop(
      "HC-256 file is missing ESAQ time sensitivity variables: ",
      paste(missing, collapse = ", "),
      call. = FALSE
    )
  }
  invisible(TRUE)
}

# Released cleaner: valid annualized hours in [0, top code]; reserved codes NA.
esaq_hours_released <- function(hours, maximum) {
  meps_bounded_score(hours, 0, maximum)
}

# AHRQ option: assume every weekly-period report was really annual hours.
# Weekly values were multiplied by 52, so divide them back. A weekly value at
# the top code is already censored; dividing it gives a lower bound.
esaq_hours_weekly_as_annual <- function(hours, period, maximum) {
  out <- esaq_hours_released(hours, maximum)
  weekly <- !is.na(out) & !is.na(period) & as.numeric(period) == ESAQ_PERIOD_WEEK
  out[weekly] <- out[weekly] / ESAQ_WEEKS_PER_YEAR
  out
}

# Drop weekly-period reports and estimate among monthly and annual reporters.
esaq_hours_excluding_weekly <- function(hours, period, maximum) {
  out <- esaq_hours_released(hours, maximum)
  keep <- !is.na(period) & as.numeric(period) %in% c(ESAQ_PERIOD_MONTH, ESAQ_PERIOD_YEAR)
  out[!keep] <- NA_real_
  out
}

esaq_hours_zero_indicator <- function(hours, maximum) {
  out <- esaq_hours_released(hours, maximum)
  ifelse(is.na(out), NA_real_, as.numeric(out == 0))
}

# Share of positive, below-top-code values consistent with a multiplier, on a
# quarter-hour grid of the originally reported amount.
esaq_annualization_consistency <- function(hours, period, period_code, multiplier, maximum) {
  x <- as.numeric(hours)
  keep <- !is.na(x) & x > 0 & x < maximum & !is.na(period) & as.numeric(period) == period_code
  if (!any(keep)) {
    return(list(checked_n = 0L, consistent_share = NA_real_))
  }
  reported <- x[keep] / multiplier
  consistent <- abs(reported * 4 - round(reported * 4)) < 1e-6
  list(checked_n = sum(keep), consistent_share = mean(consistent))
}

esaq_time_median_result <- function(design, variable, ci_reference_design, ci_df_source) {
  assert_survey_available()
  ci_df <- validate_ci_df(survey_df(ci_reference_design, ci_df_source), ci_df_source)
  stat <- survey::svyquantile(
    stats::as.formula(paste0("~", variable)),
    design,
    quantiles = c(0.25, 0.50, 0.75),
    na.rm = TRUE,
    ci = TRUE,
    se = TRUE,
    interval.type = "mean",
    qrule = "math",
    df = ci_df
  )
  m <- stat[[variable]]
  if (!is.matrix(m) || nrow(m) != 3L || ncol(m) < 4L) {
    stop("Survey-weighted quantile estimation returned an unexpected shape.", call. = FALSE)
  }
  q <- unname(m[, 1])
  if (any(!is.finite(q)) || q[[1]] > q[[2]] || q[[2]] > q[[3]]) {
    stop("Survey-weighted quantiles are not finite and ordered.", call. = FALSE)
  }
  list(
    value = q[[2]],
    standard_error = unname(m[2, 4]),
    interval_low = unname(m[2, 2]),
    interval_high = unname(m[2, 3]),
    interval_type = sprintf(
      "95%% Woodruff CI for the median (survey::svyquantile, interval.type='mean', qrule='math'; df=%g from %s)",
      ci_df, ci_df_source
    ),
    p25 = q[[1]],
    p75 = q[[3]],
    unweighted_n = as.integer(survey_unweighted_valid_n(design, variable)),
    weighted_denominator = survey_weighted_valid_n(design, variable)
  )
}

esaq_time_scenario <- function(scenario_id, label, statistic, result, method) {
  keep <- c(
    "value", "standard_error", "interval_low", "interval_high", "interval_type",
    "p25", "p75", "unweighted_n", "weighted_denominator"
  )
  c(
    list(scenario_id = scenario_id, label = label, statistic = statistic, method = method),
    result[intersect(keep, names(result))]
  )
}

esaq_reporting_period_summary <- function(domain, hours_variable, period_variable, maximum) {
  hours <- esaq_hours_released(domain$variables[[hours_variable]], maximum)
  period <- as.numeric(domain$variables[[period_variable]])
  valid <- !is.na(hours)
  weights <- stats::weights(domain)
  in_domain <- is.finite(weights) & weights > 0
  denominator <- sum(weights[valid & in_domain])
  codes <- c(week = ESAQ_PERIOD_WEEK, month = ESAQ_PERIOD_MONTH, year = ESAQ_PERIOD_YEAR)
  lapply(codes, function(code) {
    sel <- valid & in_domain & !is.na(period) & period == code
    list(
      unweighted_n = sum(sel),
      unweighted_positive_n = sum(sel & hours > 0),
      weighted_share = if (denominator > 0) sum(weights[sel]) / denominator else NA_real_
    )
  })
}

esaq_item_missing_by_mode <- function(domain, hours_variable, maximum) {
  hours <- esaq_hours_released(domain$variables[[hours_variable]], maximum)
  mode <- as.numeric(domain$variables$ESAQMODE53)
  weights <- stats::weights(domain)
  in_domain <- is.finite(weights) & weights > 0
  modes <- c(paper = ESAQ_MODE_PAPER, web = ESAQ_MODE_WEB)
  lapply(modes, function(code) {
    sel <- in_domain & !is.na(mode) & mode == code
    list(
      unweighted_respondents = sum(sel),
      unweighted_item_missing = sum(sel & is.na(hours))
    )
  })
}

estimate_esaq_time_sensitivity <- function(designs) {
  assert_esaq_time_sensitivity_variables(designs$esaq$variables)
  domain <- current_long_covid_domain(designs$esaq)
  ci_df_source <- "full ESAQ / ESAQWT24F survey design"

  lapply(esaq_time_sensitivity_specs(), function(spec) {
    vars <- domain$variables
    hours <- vars[[spec$hours_variable]]
    period <- vars[[spec$period_variable]]

    d <- set_design_variable(domain, ".do_released", esaq_hours_released(hours, spec$maximum))
    d <- set_design_variable(d, ".do_weekly_as_annual", esaq_hours_weekly_as_annual(hours, period, spec$maximum))
    d <- set_design_variable(d, ".do_excluding_weekly", esaq_hours_excluding_weekly(hours, period, spec$maximum))
    web <- base::subset(d, !is.na(ESAQMODE53) & as.numeric(ESAQMODE53) == ESAQ_MODE_WEB)

    identity_cleaner <- function(x) x
    mean_of <- function(design, variable) {
      survey_mean_result(design, variable, identity_cleaner, designs$esaq, ci_df_source)
    }

    scenarios <- list(
      esaq_time_scenario(
        "released_mean",
        "Mean of AHRQ annualized hours (released estimate)",
        "mean",
        mean_of(d, ".do_released"),
        "Survey-weighted mean; reproduces the released estimate."
      ),
      esaq_time_scenario(
        "median",
        "Median of AHRQ annualized hours",
        "median",
        esaq_time_median_result(d, ".do_released", designs$esaq, ci_df_source),
        "Survey-weighted median with 25th and 75th percentiles (AHRQ recommendation)."
      ),
      esaq_time_scenario(
        "share_zero_hours",
        "Share reporting zero hours",
        "proportion",
        survey_proportion_result(
          d,
          spec$hours_variable,
          function(x) esaq_hours_zero_indicator(x, spec$maximum),
          designs$esaq,
          ci_df_source
        ),
        "Survey-weighted proportion with zero annualized hours (lowest ordinal category)."
      ),
      esaq_time_scenario(
        "mean_weekly_recoded_as_annual",
        "Mean if every weekly-period report was really annual hours",
        "mean",
        mean_of(d, ".do_weekly_as_annual"),
        paste(
          "Weekly-period values divided by 52 (AHRQ's weekly multiplier), so the reported",
          "number is read as hours per year; monthly and annual reports unchanged.",
          "A weekly value already at the top code becomes a lower bound."
        )
      ),
      esaq_time_scenario(
        "mean_excluding_weekly",
        "Mean among monthly and annual reporters only",
        "mean",
        mean_of(d, ".do_excluding_weekly"),
        "Weekly-period reports set to missing; mean over monthly- and annual-period reports."
      ),
      esaq_time_scenario(
        "mean_web_mode",
        "Mean among web-questionnaire respondents only",
        "mean",
        mean_of(web, ".do_released"),
        "Domain restricted to ESAQMODE53 = web; paper respondents are too few for a separate estimate."
      )
    )

    full <- designs$esaq$variables
    list(
      measure_id = spec$measure_id,
      released_estimate_id = spec$released_estimate_id,
      hours_variable = spec$hours_variable,
      period_variable = spec$period_variable,
      top_code = spec$maximum,
      source_locator = meps_esaq_time_source_locator(spec$config_id),
      annualization_check_full_esaq = list(
        weekly_times_52 = esaq_annualization_consistency(
          full[[spec$hours_variable]], full[[spec$period_variable]],
          ESAQ_PERIOD_WEEK, ESAQ_WEEKS_PER_YEAR, spec$maximum
        ),
        monthly_times_12 = esaq_annualization_consistency(
          full[[spec$hours_variable]], full[[spec$period_variable]],
          ESAQ_PERIOD_MONTH, ESAQ_MONTHS_PER_YEAR, spec$maximum
        )
      ),
      reporting_period = esaq_reporting_period_summary(
        domain, spec$hours_variable, spec$period_variable, spec$maximum
      ),
      item_missing_by_mode = esaq_item_missing_by_mode(domain, spec$hours_variable, spec$maximum),
      scenarios = scenarios
    )
  })
}
