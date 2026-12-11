esaq_sensitivity_fixture <- function() {
  data <- synthetic_design_data()
  data$do_current_long_covid <- TRUE
  # period: 1 week, 2 month, 3 year, -15 cannot be computed
  data$EQMVAM53 <- c(520, 0, 120, 24, 2080, -15, 36, 10)
  data$EQMVPER53 <- c(1, 1, 2, 3, 1, -15, 2, 3)
  data$EQMBAM53 <- c(104, 0, 12, 5, 720, 0, 24, 3)
  data$EQMBPER53 <- c(1, 3, 2, 3, 1, 3, 2, 3)
  data$EQPPAM53 <- c(52, 0, 24, 6, 520, 1, 12, 2)
  data$EQPPPER53 <- c(1, 3, 2, 3, 1, 3, 2, 3)
  data$ESAQMODE53 <- c(2, 2, 2, 1, 2, 1, 2, 2)
  data$EQDENY53 <- rep(c(1, 2), 4)
  data
}

testthat::test_that("weekly-as-annual recode divides only weekly reports by 52", {
  hours <- c(520, 0, 120, 24, 2080, -15)
  period <- c(1, 1, 2, 3, 1, -15)
  out <- esaq_hours_weekly_as_annual(hours, period, 2080)
  testthat::expect_equal(out, c(10, 0, 120, 24, 40, NA_real_))
})

testthat::test_that("excluding-weekly keeps monthly and annual reports only", {
  hours <- c(520, 0, 120, 24, -15)
  period <- c(1, 1, 2, 3, -15)
  out <- esaq_hours_excluding_weekly(hours, period, 2080)
  testthat::expect_equal(out, c(NA_real_, NA_real_, 120, 24, NA_real_))
})

testthat::test_that("zero-hours indicator keeps reserved codes missing", {
  testthat::expect_equal(
    esaq_hours_zero_indicator(c(0, 3, -15, 900), 720),
    c(1, 0, NA_real_, NA_real_)
  )
})

testthat::test_that("annualization check recognises a 52x weekly grid and ignores top-coded values", {
  hours <- c(52 * 2.5, 52 * 10, 2080, 100, 12 * 3)
  period <- c(1, 1, 1, 1, 2)
  weekly <- esaq_annualization_consistency(hours, period, 1, 52, 2080)
  testthat::expect_equal(weekly$checked_n, 3L)
  testthat::expect_equal(weekly$consistent_share, 2 / 3)
  monthly <- esaq_annualization_consistency(hours, period, 2, 12, 2080)
  testthat::expect_equal(monthly$consistent_share, 1)
})

testthat::test_that("sensitivity fails closed without period or mode variables", {
  data <- esaq_sensitivity_fixture()
  data$EQMBPER53 <- NULL
  designs <- build_meps_designs(data)
  testthat::expect_error(
    estimate_esaq_time_sensitivity(designs),
    "missing ESAQ time sensitivity variables: EQMBPER53"
  )
})

testthat::test_that("released-mean scenario reproduces the released estimator", {
  designs <- build_meps_designs(esaq_sensitivity_fixture())
  sensitivity <- estimate_esaq_time_sensitivity(designs)
  released <- estimate_admin_burden(designs, "sensitivity-test")

  testthat::expect_equal(
    vapply(sensitivity, function(m) m$released_estimate_id, character(1)),
    vapply(released[1:3], function(r) r$estimate_id, character(1))
  )
  for (i in 1:3) {
    scenarios <- sensitivity[[i]]$scenarios
    ids <- vapply(scenarios, function(s) s$scenario_id, character(1))
    testthat::expect_equal(ids, c(
      "released_mean", "median", "share_zero_hours",
      "mean_weekly_recoded_as_annual", "mean_excluding_weekly", "mean_web_mode"
    ))
    base <- scenarios[[1]]
    testthat::expect_equal(base$value, released[[i]]$value)
    testthat::expect_equal(base$standard_error, released[[i]]$standard_error)
    testthat::expect_equal(base$unweighted_n, released[[i]]$unweighted_n)

    recoded <- scenarios[[4]]
    testthat::expect_lte(recoded$value, base$value)
    testthat::expect_equal(recoded$unweighted_n, base$unweighted_n)

    median <- scenarios[[2]]
    testthat::expect_lte(median$p25, median$value)
    testthat::expect_lte(median$value, median$p75)
  }
})

testthat::test_that("median scenario matches survey::svyquantile on the same domain", {
  designs <- build_meps_designs(esaq_sensitivity_fixture())
  domain <- current_long_covid_domain(designs$esaq)
  cleaned <- design_with_clean_value(domain, "EQPPAM53", function(x) meps_bounded_score(x, 0, 520))
  expected <- as.numeric(stats::coef(survey::svyquantile(
    ~.do_value, cleaned, quantiles = 0.5, na.rm = TRUE, ci = FALSE, qrule = "math"
  )))
  sensitivity <- estimate_esaq_time_sensitivity(designs)
  testthat::expect_equal(sensitivity[[3]]$scenarios[[2]]$value, expected)
})

testthat::test_that("reporting-period and mode summaries count the domain only", {
  designs <- build_meps_designs(esaq_sensitivity_fixture())
  own <- estimate_esaq_time_sensitivity(designs)[[1]]
  testthat::expect_equal(own$reporting_period$week$unweighted_n, 3L)
  testthat::expect_equal(own$reporting_period$week$unweighted_positive_n, 2L)
  testthat::expect_equal(own$reporting_period$month$unweighted_n, 2L)
  testthat::expect_equal(own$reporting_period$year$unweighted_n, 2L)
  shares <- vapply(own$reporting_period, function(x) x$weighted_share, numeric(1))
  testthat::expect_equal(sum(shares), 1)
  testthat::expect_equal(own$item_missing_by_mode$paper$unweighted_respondents, 2L)
  testthat::expect_equal(own$item_missing_by_mode$paper$unweighted_item_missing, 1L)
  testthat::expect_equal(own$item_missing_by_mode$web$unweighted_item_missing, 0L)
})
