gap_fixture <- function(copies = 20) {
  # Repeat the eight-person design so the cohort is large enough to pass the sample-size screen.
  base <- synthetic_design_data()
  data <- do.call(rbind, rep(list(base), copies))
  n <- nrow(data)
  data$do_current_long_covid <- TRUE
  data$TOTSLF24 <- rep(c(10, 20, 30, 40), length.out = n)
  data$TOTPRV24 <- rep(c(100, 0, 80, 60), length.out = n)
  data$TOTTRI24 <- 0
  data$TOTMCR24 <- rep(c(0, 50), length.out = n)
  data$TOTMCD24 <- 25
  data$TOTVA24 <- c(500, rep(0, n - 1))
  data$TOTOFD24 <- 0
  data$TOTSTL24 <- 0
  data$TOTWCP24 <- 0
  data$TOTOSR24 <- 0
  data$TOTEXP24 <- rowSums(data[payer_variables()])
  data$COVREDABIL31 <- rep(c(1, 2, 3, 4), length.out = n)
  data$ACTLIM31 <- rep(c(1, 2), length.out = n)
  data$WRKLIM31 <- rep(c(1, -1), length.out = n)
  data$SOCLIM31 <- rep(c(1, 2, 2, -8), length.out = n)
  data$COGLIM31 <- rep(c(1, 2), length.out = n)
  data$DDNWRK24_M24 <- rep(c(0, 5, -1, 10), length.out = n)
  data$TMTKUS42 <- rep(c(1, 2, 3, 6), length.out = n)
  data$DLAYCA42 <- rep(c(1, 2), length.out = n)
  data$AFRDCA42 <- rep(c(1, 2), length.out = n)
  data$DLAYPM42 <- rep(c(1, 2), length.out = n)
  data$PROBPY42 <- rep(c(1, 2), length.out = n)
  data
}

find_by <- function(items, field, id) Filter(function(x) x[[field]] == id, items)[[1]]

testthat::test_that("reserved codes stay missing and are never read as No", {
  testthat::expect_equal(gap_indicator(c(1, 2, -1, -7, -8, NA), 1, 2), c(1, 0, NA, NA, NA, NA))
})

testthat::test_that("people routed past the work question count as not limited", {
  spec <- find_by(gap_measure_specs(), "id", "work-limitation")
  data <- data.frame(ACTLIM31 = c(1, 1, 2, -7), WRKLIM31 = c(1, 2, -1, -7))
  testthat::expect_equal(spec$value(data), c(1, 0, 0, NA))
})

testthat::test_that("the precision screen withholds numbers, not only labels them", {
  testthat::expect_equal(screen_gap_precision(59, 0.01), "withhold_small_sample")
  testthat::expect_equal(screen_gap_precision(60, 0.29), "stable")
  testthat::expect_equal(screen_gap_precision(60, 0.30), "caution")
  testthat::expect_equal(screen_gap_precision(60, 0.50), "caution")
  testthat::expect_equal(screen_gap_precision(60, 0.51), "withhold_unstable")
  testthat::expect_equal(screen_gap_precision(60, NA_real_), "withhold_unstable")
  withheld <- gap_result("mean", "x", list(
    value = 9, standard_error = 9, interval_low = 0, interval_high = 27, interval_type = "t",
    relative_standard_error = 1, unweighted_n = 100
  ))
  testthat::expect_null(withheld$value)
  testthat::expect_null(withheld$interval_high)
})

testthat::test_that("a payer split needs amounts that add up to the total", {
  data <- gap_fixture()
  testthat::expect_equal(reconcile_payers(data)$maximum_difference_usd, 0)
  broken <- data
  broken$TOTEXP24[3] <- broken$TOTEXP24[3] + 6
  testthat::expect_error(reconcile_payers(broken), "do not add up to TOTEXP24 for 1 people")
  reserved <- data
  reserved$TOTMCR24[1] <- -1
  testthat::expect_error(reconcile_payers(reserved), "missing or reserved")
  data$TOTWCP24 <- NULL
  testthat::expect_error(reconcile_payers(data), "missing payer variables: TOTWCP24")
})

testthat::test_that("payer groups cover every source once and their shares add up to one", {
  testthat::expect_equal(anyDuplicated(payer_variables()), 0L)
  testthat::expect_length(payer_variables(), 10L)
  data <- gap_fixture()
  data$TOTVA24 <- 5
  data$TOTEXP24 <- rowSums(data[payer_variables()])
  designs <- build_meps_designs(data)
  split <- evaluate_payer_split(designs)
  shares <- vapply(split$groups, function(g) g$results[[2]]$value, numeric(1))
  testthat::expect_equal(sum(shares), 1)
  spending <- survey_mean_result(
    current_long_covid_domain(designs$person), "TOTEXP24", meps_nonnegative, designs$person, "test"
  )
  means <- vapply(split$groups, function(g) g$results[[1]]$value, numeric(1))
  testthat::expect_equal(sum(means), spending$value)
})

testthat::test_that("a payer resting on one person is withheld", {
  split <- evaluate_payer_split(build_meps_designs(gap_fixture()))
  other <- find_by(split$groups, "payer_id", "other")
  testthat::expect_equal(other$unweighted_payers_n, 1L)
  testthat::expect_equal(other$results[[1]]$precision, "withhold_unstable")
  testthat::expect_null(other$results[[1]]$value)
})

testthat::test_that("gap measures use the full-design estimator on valid answers only", {
  data <- gap_fixture()
  designs <- build_meps_designs(data)
  measures <- evaluate_gap_measures(designs)
  days <- find_by(measures, "measure_id", "missed-work-days-mean")$result
  valid <- data$DDNWRK24_M24 >= 0
  testthat::expect_equal(days$value, stats::weighted.mean(data$DDNWRK24_M24[valid], data$PERWT24F[valid]))
  testthat::expect_equal(days$unweighted_n, sum(valid))
  data$PROBPY42 <- NULL
  testthat::expect_error(evaluate_gap_measures(build_meps_designs(data)), "missing evaluation variables: PROBPY42")
})
