# National finding → local data request — design specification

| | |
| --- | --- |
| Status | **Specification for review, then implemented** on branch `feat/issue-145-national-finding-request-20261211` (see [section 15](#15-implementation-notes)). The specification was committed before the implementation, as issue #145 (item 5) requires, so the owner can review both together; nothing merges without that review |
| Issue | #145, item 5: "National finding → local data gap (conditional design, medium)" |
| Written | 2026-12-11 |
| Depends on | Data Requests (`apps/web/src/pages/DataRequestsPage.tsx`), the session request state in `apps/web/src/data/ArtifactContext.tsx`, the shared Brief composition (`apps/web/src/data/planningBriefComposition.ts`), `@diagnostic-odyssey/brief-core` and the reviewed MEPS bundle |
| Contract change | **None.** Requests use the existing `DataRequest` shape unchanged (section 9) |

This document is a specification, not an authorization to merge or deploy.

## 1. Summary

An analyst who has read a national MEPS finding sometimes wants to ask a local data owner a concrete operational question that the finding raised. Today the only way to create a data request is from the Strategy Lab sensitivity explorer, so that question has nowhere to go.

This feature lets the analyst start a data request **from a short, reviewed list of national findings**. Each eligible finding has one fixed request template: a decision question, the local aggregate data that would answer it, who usually holds that data, and what to do if it does not exist. The national estimate is cited **as context only**, with its identifier, value, interval, universe and the reviewed artifact version. The request never carries a local value, never implies that the national figure applies to West Virginia or any locality, and never claims that a local source exists or what it costs.

The request then behaves exactly like the existing session requests: it starts selected for the Planning Brief, can be deselected, goes stale and is excluded from exports if the cited estimate changes, and reaches the Brief, its JSON companion and the AI handoff through the existing data-request path.

### Admission test

`docs/decision-workspace-design-decisions.md` asks five questions of every new interaction.

1. **What decision does it change?** Whether a pilot's pathway step is feasible locally: whether prior approval holds up referred care, whether navigation help exists, whether the emergency department is a practical recognition point.
2. **What reviewed evidence or explicit assumption powers it?** One reviewed national estimate per template, cited as context. No assumption and no local value is introduced.
3. **What user action follows?** The analyst takes the request to the named local data owner.
4. **Where does the output go next?** The existing "What to collect next" section of the Planning Brief, its JSON companion and the AI handoff.
5. **Would removing it make the workflow meaningfully harder?** Yes for the national-to-local step: today an analyst who sees a national finding has to leave the product to write the follow-up question, and that is exactly where "34% nationally, so about 34% here" creeps in.

## 2. Goals and non-goals

### Goals

- G1. Start a local data request from a reviewed national finding in one deliberate action, from the Data Requests page.
- G2. Make the national/local boundary impossible to miss: the national estimate is labelled national, appears only in a context sentence, and carries its interval, universe and artifact version.
- G3. Reuse the existing request lifecycle (selection, stale exclusion, Brief, JSON, AI handoff) without a schema change.
- G4. Keep the eligible set small and reviewable: an allow-list in code, not a rule that admits measures automatically.

### Non-goals

- N1. **Not a per-measure button.** Most national measures are not eligible, and no measure row gains an unconditional action.
- N2. **No local estimate of any kind.** No prefilled local value, no scaling of the national figure by local population, no "expected local count".
- N3. **No source catalogue.** The template names who *typically* owns the data; it does not say the data exists, where it is, or what it costs.
- N4. **No free-text request builder.** Analysts cannot author arbitrary national-context requests; wording is fixed per template.
- N5. **No persistence.** Requests stay session-only, like every other workspace state (#32 governs save/restore).
- N6. **No change to reviewed values,** the 21 national or 34 West Virginia source values, source releases or scenario computation.

## 3. Eligibility: the allow-list

A finding is eligible only if **all** of the following hold:

1. its `estimate_id` is on the allow-list below;
2. the estimate is in the loaded reviewed bundle and passes `canExportEstimate` (reviewed, released, displayable);
3. its value and both interval bounds are finite numbers;
4. its `measure_id` and `unit` equal the ones the template was written for (a future release that changes either makes the template ineligible rather than silently re-worded).

| Template | Estimate (`estimate_id`) | Unit | Pathway step | Why a local request is actionable |
| --- | --- | --- | --- | --- |
| Prior approval | `meps24-prior-approval-denied-delayed` | proportion | `referral-completion` | Authorization delay is an operational barrier that payers and health systems record as counts and turnaround times |
| Navigation and paperwork help | `meps24-healthcare-paperwork-time-mean` | hours/person/year | `recognition-to-referral` | Navigation programs record staffing, people assisted and contacts; this is the pilot's own mechanism |
| Emergency department as a recognition point | `meps24-emergency-room-visits-any` | proportion | `recognition` | Health systems can count coded encounters and the referrals that follow them |

### Not eligible, and why

| Measures | Reason |
| --- | --- |
| Represented population | The only local follow-up is a local count or prevalence, which is exactly the scaling this feature must not invite |
| Gross all-cause spending (total and mean), out-of-pocket spending (total and mean) | Any request seeded from a national spending figure invites a local spending estimate. Gross national all-cause spending stays distinct from attributable, delay-attributable, Medicaid, local cost and planning resource figures; this feature does not touch any of them |
| Office-based and outpatient visits, hospital discharges (means and "any") | Utilization means do not point to a specific local operational question for the pilot's pathway; the natural follow-up is a local utilization rate, which again invites scaling |
| Own-visit time and bills/insurance time | Overlap with the navigation template; the own-visit time mean is also the ESAQ measure most sensitive to AHRQ's reporting-period caution |
| K6 and PHQ-2 measures | Screening measures, not diagnoses; a local follow-up would need clinical mental-health records, which are outside an aggregate operational request |
| Work & function domain | No released measures |

Adding a finding to the allow-list is a code change with its own review, and must come with a template that satisfies section 5.

## 4. Request templates

Each template produces one `DataRequest` (section 9). The wording is fixed; only the national citation in `rationale` is filled from the reviewed estimate.

### 4.1 Prior approval

- **Decision to resolve:** Does prior approval hold up referred care for the people this pilot would serve?
- **Question for the local owner (`target_question`):** How often are prior-approval requests for the referred services in this pilot's pathway denied or delayed locally, and how long do determinations take?
- **Fields needed:** prior-approval requests submitted for the referred services (count); requests approved, denied, and pended or delayed (counts); median days from request to determination; denials later overturned on appeal (count); service category of the referred care; payer type (aggregate category only); reporting period.
- **Likely owner:** payer utilization-management team, Medicaid managed-care plan, or the participating health system's authorization office.
- **Granularity / time window:** aggregate counts by month or quarter for the most recent 12 months the owner can report, by service category.
- **Aggregate-only and fallback guidance:** aggregate counts only, with the owner's small-cell suppression applied before anything is shared; no member or patient identifiers, claim lines or row-level dates. If the owner cannot report pathway-specific figures, record that as the answer and ask which broader service category they can report. Do not substitute the national figure.

### 4.2 Navigation and paperwork help

- **Decision to resolve:** How much navigation and paperwork help would participants need, and who provides it locally today?
- **Question:** What navigation and paperwork support (forms, finding clinicians, plan information, approvals) is available locally to people in this pilot's pathway, and how much of it is used?
- **Fields needed:** navigation or patient-access programs serving the catchment area; staffed navigator or patient-access FTE; people assisted per month (count); assistance contacts per person assisted (median); assistance type (forms, scheduling, insurance, finding a clinician); wait time for a first navigation contact; reporting period.
- **Likely owner:** navigation or community health worker program, or the health system's patient-access or care-management team.
- **Granularity:** program-level aggregate counts by month or quarter for the most recent 12 months available.
- **Aggregate-only and fallback guidance:** program-level aggregates only; no client names, case notes or row-level contact logs leave the program. If no program tracks this, record that gap and ask the owner to describe the service qualitatively. Do not convert the national hours figure into a local workload.

### 4.3 Emergency department as a recognition point

- **Decision to resolve:** Is the emergency department a practical place to recognize persistent post-COVID symptoms and start a referral locally?
- **Question:** How many emergency-department encounters at participating sites record a post-COVID condition, and how many are followed by a referral or follow-up appointment?
- **Fields needed:** emergency-department encounters with a recorded post-COVID condition code, such as ICD-10-CM U09.9 (count); of these, encounters with a referral or follow-up order (count); of these, referrals completed within 30 and within 90 days (counts); participating site; reporting period.
- **Likely owner:** the participating health system's clinical analytics team or the regional health information exchange.
- **Granularity:** site-level aggregate counts by quarter for the most recent 12 months available.
- **Aggregate-only and fallback guidance:** aggregate counts only, with small-cell suppression by the steward; no patient identifiers or encounter-level dates leave the steward. Coded encounters undercount people with persistent symptoms and are not a local prevalence estimate. If coding is too sparse to report, record that as the finding.

### 4.4 The national citation

The `rationale` is generated, never typed, in this order:

> National context only ({geography scope}, {evidence year}): {estimate label}: {formatted value}, {formatted interval}. Universe: {universe}. Estimate {estimate_id}; reviewed artifact {artifact_version}. {template-specific reason a local answer is needed} This national figure is not a West Virginia or local value, does not scale to any state or locality, and does not show that a local data source exists or what collecting it would cost.

Value and interval use the same formatters as the Burden page (`formatEstimateValue`, `formatEstimateInterval`), so the citation always matches what the analyst read. No other field of the request contains a national or local number.

## 5. Hard guardrails

Each is enforced in code and covered by a unit test (section 12).

- **R1. No prefilled local value.** No field of a national-finding request carries a local quantity. `target_question`, `fields_needed`, `likely_source_owner`, `granularity_time_window` and `feasibility_privacy_notes` contain neither the national value nor its interval, and no currency amount.
- **R2. National is labelled national.** The national figure appears only in `rationale`, after "National context only", together with the interval, universe, estimate id and artifact version, and is followed by the no-scaling sentence. In the interface the context block is headed "National context · not a local value".
- **R3. No scaling.** Nothing multiplies, divides or re-expresses the national estimate. The no-scaling sentence names West Virginia explicitly because that is the loaded locality.
- **R4. No source or cost claim.** Templates say "likely owner", and the existing card line "Availability is unconfirmed" stays. No template names a dataset as available or gives a cost.
- **R5. Spending kept apart.** No spending measure is eligible. The request does not mention attributable, delay-attributable, Medicaid, local cost or planning resource figures.
- **R6. Fixed wording.** Only the citation is computed. Analysts cannot edit templates.
- **R7. Aggregate only.** Every template's privacy note asks for aggregates with small-cell suppression and keeps identifiers with the steward, consistent with the adopted aggregate-only boundary of the acquisition guidance.

## 6. Entry point

The Data Requests page is the feature's only home ("one home per feature").

- **On `/data-requests`:** a collapsed disclosure, **"Start from a national finding"**, sits below the Known / Assumed / Unknown strip. Opened, it shows a radio group of the eligible findings (label, national value and interval, each marked "National · not a local value"), a preview of the selected template (decision question, local question, likely owner, national context) and one button, **"Create data request"**. When no request exists yet, the empty state names both ways to start: the sensitivity explorer link (unchanged) and this disclosure.
- **Contextual link (quiet):** on the Burden ledger, an *eligible* measure shows a text link, **"Plan a local data request from this finding"**, inside its expanded details only (and in the always-expanded rows of the domain pages). It goes to `/data-requests?finding=<estimate_id>#national-finding-picker`, which opens the disclosure with that finding preselected and moves focus to its heading. It never creates a request by itself.
- **Not added:** no header button, no stage-bar entry (Data requests is already in the header), no per-measure button on ineligible rows, no link from the Brief, Strategy Lab or the landing page.

## 7. Selection behaviour

- Creating a request **adds it selected** for the Brief, exactly like a sensitivity-created request; the announcement says so, and the checkbox can be cleared at once. (The Brief page already tells readers "New analyst requests start included". See decision D2.)
- Creating a request that already exists does not duplicate it; the button reads **"Go to this request"** and moves focus to the existing card.
- Select all, Select none, removal and the "N ready · N stale" count treat national-finding requests like any other session request.
- One request per eligible finding (`request_id` is derived from the estimate id).

## 8. Stale behaviour

The existing mechanism is reused: a request is current only if it equals, field for field (`dataRequestsMatch`), the request the template would generate *now*.

- A national-finding request is regenerated from the **currently loaded** reviewed bundle. If the cited estimate disappears, becomes non-exportable, changes `measure_id` or `unit`, or changes value, interval, universe or `artifact_version`, the stored citation no longer matches and the request is **stale**.
- A stale request keeps its selection but is **excluded** from the Brief, JSON companion and AI handoff, exactly like a stale sensitivity request. Its card shows "Stale: cited national estimate changed" and the earlier context under "Why this request was created · earlier national context".
- **Refresh** regenerates the citation from the current release when the finding is still eligible, keeping the selection. If the finding is no longer eligible, refresh is replaced by "The cited national estimate is no longer eligible in the loaded reviewed release. Remove this request or start from another finding."
- Unlike sensitivity requests, a national-finding request does **not** go stale when the Strategy Lab scenario changes: its question does not depend on the scenario.
- A separate Brief warning names this case ("… cite a national estimate that is not in the loaded reviewed release …"), so it is never reported as "stale for the current scenario".

**Honest scope:** session requests are not persisted and the reviewed bundle is fixed for a session, so today this state cannot arise in normal use. It exists so that the rule is already correct if requests are ever saved and restored (#32) or the reviewed release is swapped, and it is unit-tested with a modified bundle.

## 9. Brief, JSON companion, AI handoff, print and contract

- **Contract:** unchanged. A national-finding request is a plain `DataRequest`:
  - `request_id`: `session.national-finding.<estimate_id>`
  - `target_question`, `fields_needed`, `likely_source_owner`, `granularity_time_window`, `feasibility_privacy_notes`: the template's fixed text
  - `pathway_step`: the template's step from the Long COVID condition adapter (`recognition`, `recognition-to-referral` or `referral-completion`)
  - `target_mechanism`: `null` (the request is not tied to the scenario's mechanism)
  - `rationale`: the national citation (section 4.4)
  - no `acquisition_hint` (reviewed acquisition guidance exists only for the two sensitivity families; the resolver already reports "not offered" for other requests)

  No field is added, so `validateDataRequest`, `sanitizeBaseDataRequest`, the JSON schema, the package API snapshot and the AI handoff schema/template versions are untouched. If a later version needs structured citation fields (for example `cites_estimate_id`), that is a contract change and must be versioned and reviewed separately.
- **Brief page and print/PDF:** the request appears in "What to collect next" like any other. Its trace line adds "Cites national finding: {label} (national context, not a local value)". The trace contains no number, so the Brief gains no figure and boardroom invariant I1 is unaffected; the boardroom deck is unchanged.
- **JSON companion:** carries the request verbatim, including the citation in `rationale`.
- **AI handoff:** the full prompt embeds the JSON (so the citation and its no-scaling sentence travel with it); the concise prompt lists the request's id, question, owner, fields and window as it does for every request. The frozen prompt text, scientific guardrails and template version do not change.

## 10. Accessibility

- The disclosure is a native `details`/`summary`. The picker is a `fieldset` with a `legend` and native radio inputs (arrow keys move between findings); the button is a native `button`.
- Each option's accessible name includes the finding label and "national"; the value is read with its interval.
- After creation, a polite live region announces the result, including "included in the Planning Brief", and focus moves to the new request's heading.
- The contextual link is a real link with a descriptive name; any decorative arrow is `aria-hidden`.
- No colour-only meaning; the national context block uses neutral styling with a text label (green "reviewed" styling stays reserved for released evidence rows, not user-created requests).
- Works at 320–390 px without horizontal scroll; respects reduced motion (no animation is added).

## 11. Files

| File | Change |
| --- | --- |
| `apps/web/src/data/nationalFindingRequests.ts` (new) | allow-list, templates, `createNationalFindingDataRequest`, eligibility, currency check, presentation helper |
| `apps/web/src/data/ArtifactContext.tsx` | `selectedDataRequests` also requires national-finding currency |
| `apps/web/src/data/planningBriefComposition.ts`, `briefDataRequestWarnings.ts` | separate warning for stale national-finding requests |
| `apps/web/src/pages/DataRequestsPage.tsx` (+ CSS) | "Start from a national finding" disclosure; national context block, stale and refresh states on cards |
| `apps/web/src/components/BurdenMeasureList.tsx` | quiet contextual link on eligible measures |
| `apps/web/src/pages/BriefPage.tsx` | trace line naming the cited finding |
| `apps/web/src/components/AppShell.tsx`, `WorkspaceContextStrip.tsx` | request counts use the same currency rule |

`packages/*` are not changed.

## 12. Test plan

- **Unit** (`apps/web/test/national-finding-requests.test.ts`): allow-list is exactly three findings, none in USD or people units; every template validates as a `DataRequest`; R1 (no national value, interval or currency in any non-rationale field), R2 (citation contains "National context only", estimate id, artifact version, interval, universe and the no-scaling sentence); stale when the cited estimate's `artifact_version`, value or interval changes, when it is removed or no longer exportable; current regardless of scenario changes; Brief built with a current request carries it verbatim in JSON and through `createAiHandoffText` with unchanged template version; a stale selected request is excluded with the national warning, not the scenario warning.
- **Browser** (`tests/browser/guided-workspace.mjs`): at 390 and 1440 px, keyboard only: open the disclosure, choose a finding with arrow keys, create, confirm the checkbox is selected and focus is on the new card, go to the Brief, confirm the trace line, export the JSON companion and check the request and citation; follow the Burden contextual link and confirm preselection; no horizontal overflow.
- **Existing suites** acceptance, visual-quality, gate0-accessibility (axe) and workspace-continuity must stay green.

## 13. Risks

| Risk | Mitigation |
| --- | --- |
| A reader still reads the national share as local | Citation sits only in the rationale, follows "National context only", and is followed by the no-scaling sentence; interface heading "not a local value"; the Brief trace has no number |
| The ED template is read as a prevalence request | Its privacy note says coded encounters undercount and are not a prevalence estimate (see D1) |
| Allow-list grows by habit | Eligibility is an explicit code list with tests pinning its size; additions need a template meeting section 5 |
| A future release changes wording or values | Request goes stale and is excluded until refreshed |

## 14. Open decisions for the owner

- **D1. The allow-list.** Recommended: the three findings above. The ED template is the most borderline; drop it if any coded-encounter count feels too close to a local prevalence figure.
- **D2. Start selected or not.** Recommended: start selected, for consistency with sensitivity-created requests and the Brief's existing copy. The conservative alternative is to start unselected for national-finding requests only.
- **D3. Contextual link on the Burden ledger.** Recommended: keep it, inside expanded details only. Without it the feature is reachable only from the Data Requests page.
- **D4. Structured citation fields.** Not needed now; recorded so a future versioned contract change is a deliberate choice.

## 15. Implementation notes

Implemented on the same branch as this specification, in a separate commit, following sections 3 to 12 with the recommended answers to D1 to D3 (three findings, start selected, contextual link inside expanded details).

- `apps/web/src/data/nationalFindingRequests.ts` holds the allow-list, templates and every rule above. `createNationalFindingDataRequest` returns `null` for anything that is not eligible, so neither the picker, the refresh button nor the contextual link can produce a request for an ineligible measure.
- `apps/web/src/components/NationalFindingStart.tsx` is the disclosure on the Data Requests page. The `?finding=` parameter only sets the initial radio choice; the fragment `#national-finding-picker` uses the existing fragment navigation to open the disclosure and focus its heading.
- Currency is checked in one function, `isNationalFindingRequestCurrent`, used by the workspace selection (`ArtifactContext`), the request cards, and the header and stage-bar counts.
- `packages/*` are unchanged. The `brief-core` serializer still re-checks sensitivity requests against the scenario; a national-finding request reaches it only through the workspace selection, which already excludes stale ones. A second, package-level check would need a `brief-core` change and was left out to keep the package API and characterization goldens untouched.
- The boardroom deck is unchanged; its data-request slide lists the same requests as the Brief, without the citation trace line.
