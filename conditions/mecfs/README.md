# ME/CFS compatibility proof

ME/CFS is a partial compatibility target (`Partial compatibility` / `Coming soon` in the **Edition 01** Coverage & Roadmap drawer via [`apps/web/src/data/coverageCatalog.ts`](../../apps/web/src/data/coverageCatalog.ts)), not a second fully implemented burden model.

The architecture may reuse:
- core contracts;
- release/display states;
- evidence records;
- pathway/scenario abstractions;
- graceful-degradation behavior.

It must **not** reuse Long COVID values as ME/CFS estimates. Unavailable economic bridges remain unavailable until supported by appropriate data/methods.

## A public definition a future cohort could use

The National Health Interview Survey (NHIS) asked adults about ME/CFS in 2021 and 2022. NCHS counted a respondent as
having ME/CFS after a yes to both questions:

1. "Have you ever been told by a doctor or other health professional that you had Chronic Fatigue Syndrome (CFS) or
   Myalgic Encephalomyelitis (ME)?"
2. "Do you still have Chronic Fatigue Syndrome (CFS) or ME?"

Source: [NCHS Data Brief 488](https://www.cdc.gov/nchs/products/databriefs/db488.htm), December 2023, 57,133 adults from
the civilian noninstitutionalized population.

**What it can support:** a national condition definition, and descriptive prevalence and function measures from NHIS.

**What it cannot support:** spending, paperwork time, payer mix or the cost of delayed recognition. NHIS does not measure
them. The brief also notes that adults who were never diagnosed are missed, so its count may be low.

**Status:** a documented candidate, not an admitted source. The adapter still has no cohort, no age range and no number.
Whether later NHIS years repeat the questions has not been confirmed. Admitting the definition needs a scientific review.

## Where this is shown

The Coverage & Roadmap drawer lists the modules ME/CFS can reuse, marks every burden output unavailable and shows which
gates are still closed. `apps/web/test/condition-compatibility.test.ts` checks that no number appears and that the
unavailable outputs do not block the scenario engine, data requests or the Planning Brief.
