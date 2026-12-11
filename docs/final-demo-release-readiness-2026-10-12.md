# Issue #100 — Final demo/release acceptance and rollback runbook

**Snapshot:** 2026-10-12. **Scope:** documentation/read-only QA only. **Status:** provisional **NO-GO for public release**; preparation may proceed. This is not a certification or PM approval. Re-evaluate all SHAs immediately before the final gate.

> **Refreshed 2026-12-10.** Everything from here to the end of "Remaining parallel work" is the October record, kept unchanged. The current identities, served-byte comparison, routes, added gates and runbook changes are in [Current-main refresh — 2026-12-10](#current-main-refresh--2026-12-10) at the end.

## Observed identities and limitations

| Surface | Pinned observation |
| --- | --- |
| GitHub main | `17fe339c01d749bff4922d41318c85055e137149` (Oct 11 merge of #97) |
| Open corrective PR #99 | `4b56b381f05ed43ffb7e838cf8ed954d8eddba8c` at audit; moved from originally documented `fc4e37995eb0d146706e9c80464ed587efb92286` |
| Historical comparison PR #94 | `a77e2ff03971c32e3f268408e41061d6b9e9f9ad`, draft against pinned `b99d1c703226009f2004a06a332174124fbfd8a3`; not an integration candidate |
| Cloudflare Pages project/domain | `diagnostic-odyssey` / `diagnostic-odyssey.pages.dev` |
| Configured production branch | `demo/deploy-ready-2026-10-06-b99d1c70` (NOT main) |
| GitHub head of configured static branch | `29aca3f095e7b1033b498c451841eaceb2b0c759` |
| Earlier unconfigured static branch | `demo/deploy-ready-2026-10-11-e27403a` at `93772504080a47dfc772f78422bd5329f1343639`; not the production branch |
| Newer unconfigured static branch (Oct 12) | `demo/deploy-ready-2026-10-12-17fe339` at `a400ddd10a0d1e2e3b4ac1d974a498ccad4af2cb`; README claims source main `17fe339c01d749bff4922d41318c85055e137149`, built with **`npm install` + `npm run build`**, with self-reported tests. Branch root contains `README.md`, `assets/`, `index.html` and logos, but no `build-provenance.json`; these are **claims, not independently proven reproducibility or deployed-byte parity**. Do not treat `npm install` as a lockfile-frozen `npm ci` build. |
| Latest successful Cloudflare production deployment (Oct 12) | `b296771d-5e5b-46cb-9cd5-89efa9a8c270` at `2026-10-12T11:12:30.591872Z`, success at `2026-10-12T11:12:32.868883Z`, immutable URL `https://b296771d.diagnostic-odyssey.pages.dev` |
| Previous successful production deployment (Oct 11; historical, **not known-good**) | `086af799-c1bc-4522-8add-ea7cfc98e5aa` at `2026-10-11T11:09:42.65022Z`; historical only; no byte-parity proof |
| Latest Cloudflare deployment trigger | `ad_hoc`, configured `demo/deploy-ready-2026-10-06-b99d1c70` branch, **empty `commit_hash` and `commit_message`**, no build command/destination in deployment metadata; deployment success does not identify uploaded bytes |
| Earlier Cloudflare production deployment (Oct 10; historical, **not known-good**) | `171fdf6b-839c-4852-9449-6a5aba6516bc` reports `6a216270094519b45421db91a6eb80e7b6c07ee5`, **not proof for Oct 11 or Oct 12 uploads** |
| Static branch `build-provenance.json` | Claims `source_main_sha=e27403af8d878327d28ead2b6f7aeb00657c5239`, Node `v22.23.3`, `npm ci --offline --no-audit --no-fund`, and `npm run build`. This claims static-branch bundle origin, not verified deployed bytes. |
| Static branch `index.html` | JS `/assets/index-DzXhtyp7.js`; CSS `/assets/index-D24PT-ZR.css` |

Source: read-only GitHub branch/content/PR endpoints and connected Cloudflare Pages project/deployment API on Oct 12. Cloudflare Browser Rendering returned HTTP API success and rendered the production `/` HTML with application navigation. Additional browser-rendering route checks hit Cloudflare API rate limit 2001; container direct DNS requests failed. **Deep-link SPA fallback, precise served asset hashes, served provenance JSON, and parity to main remain UNVERIFIED**, not PASS. The configured static branch provenance is behind main, and neither the Oct 11 nor Oct 12 static branch's build claims can establish uploaded bytes. **Oct 12 latest Cloudflare deployment, Oct 11 historical deployment, and all static branches remain separate identities.**

### Post-merge factual addendum — 2026-10-12 (historical baseline retained)

* The observation table above is an **as-of pre-merge audit**, not a current-HEAD assertion: `main@17fe339c01d749bff4922d41318c85055e137149` and PR #99 **open** were accurate historical observations at that time. GitHub now confirms [PR #99](https://github.com/Ianyliu/diagnostic-odyssey/pull/99) was **merged/closed** on 2026-10-12 at 15:33:49 UTC by a standard two-parent merge. The resulting and newly verified `main` is **`5cc772a198f86a92866bf14cb4ad545ff583200e`**; its parents are historical `17fe339c01d749bff4922d41318c85055e137149` and PR #99 HEAD `4b56b381f05ed43ffb7e838cf8ed954d8eddba8c`.
* [Actual-main CI run 38271157372](https://github.com/Ianyliu/diagnostic-odyssey/actions/runs/38271157372) was **SUCCESS** on the exact new `main` merge SHA (push event); both **`verify`** and **`r-analysis-tests`** completed successfully. This confirms standard CI, **not independent full exact-main Gate 0 acceptance**; C-01/C-02 independent browser/accessibility/JSON/PDF evaluation still requires its separate evidence and disposition.
* The most recently **observed** production Pages deployment remains `b296771d-5e5b-46cb-9cd5-89efa9a8c270` (ad-hoc upload with blank commit hash). Its served bytes are **NOT ATTESTED** to either historical or post-merge main; no final release candidate is approved. Earlier deployments are **not known-good rollback targets**, and recovery remains **BLOCKED** until an independently verified recovery artifact exists.
* R01–R13 below remain execution requirements with their original **PENDING/BLOCKED** states (especially R02 **BLOCKED** and R10/R11 **PENDING**); new main and successful standard CI do not satisfy deployed parity, browser/print/export, privacy, rehearsal, or rollback proof by inference.
* **Independent documentation QA acceptance and any later documentation PR merge are not authorization** for product/public release, Cloudflare/static synchronization, source/privacy admission, production deployment, **October 15 Phase 2 external submission**, or **October 22 Final Showcase external submission**. Each action requires its separately documented gate and explicit PM/user authorization.




## Authoritative TOPx milestone check — do not conflate submission and demo

**Official NIH TOPx HHS Tech Sprint instructions**, accessed 2026-10-12: https://www.nih.gov/challenges/topx-hhs-tech-sprint-ai-invisible-illness (see **Timeline → TOPx Sprint (Phase 2)** and **How to Enter**). The official NIH Challenges index separately labels Phase 2 as open until October 15: https://www.nih.gov/challenges.

| Gate | Official published deadline | What this does and does not establish |
| --- | --- | --- |
| Phase 2 TOPx Sprint submission-period close | **October 15, 2026 at 11:59 PM ET** | An actionable, separate submission deadline; do **not** defer the Phase 2 submission because there is an October 22 showcase. |
| Final Live MVP Demo Showcase submission-period close | **October 22, 2026 at 11:59 PM ET** | Distinct showcase submission milestone; does not extend or replace the October 15 Phase 2 deadline. The published cutoff alone does not establish a specific live presentation appointment. |

NIH explicitly states **HHS may revise, extend or adjust milestone dates**. The NIH **How to Enter** section also publishes high-level Phase 2 entry contents: **(1)** a Solution Overview / MVP demonstration (live demo, prototype, or working product; accepted examples include user-facing apps, data/AI solutions, interactive visualization and backend/integration tools); **(2)** Results for the American People (**250 words max**); **(3)** Data, Tech & Evidence-Driven Approach (**300 words max**); **(4)** Execution, Efficiency & Delivery (**250 words max**); and **(5)** Scalability, Reuse & Societal Impact (**250 words max**). NIH states the HHS Challenge Participant Registration Form is **mandatory for both phases** (the team should verify its own completion, not assume it). Source: https://www.nih.gov/challenges/topx-hhs-tech-sprint-ai-invisible-illness, **How to Enter** and **Resources**.

The final authenticated Challenge-platform form, upload/file/link constraints, whether materials can be edited after submitting, access rights, receipt/lock rules, any organizer-issued changes, and **the exact October 22 showcase participation/recording format** remain **UNRESOLVED**, not fulfilled. The publicly accessible Challenge landing page did not expose the authenticated team-specific workflow in this read-only audit. Reconcile with https://invisibleillness.crowdicity.com/ and direct official instructions; retain evidence of portal acceptance/receipt **before October 15**. The Oct 12 static-branch README independently repeats the October 15 date, but a developer-authored README is **not** the authority.

**Separate, PM-controlled milestones:** approval of the #103 documentation PR for merge; #99 integration and Gate 0 PASS; source/scientific/privacy admission; an exact-byte **release-candidate approval**; authorized Cloudflare deployment/static synchronization; **October 15 Phase 2 entry submission**; and **October 22 Final Live MVP Demo Showcase submission**. Completing any one does not imply the others are complete. No submission or external action is authorized by this document.

## Independent parity proof (run before GO)

1. Freeze release-candidate main SHA and Git tree; record UTC, lockfile SHA256, source artifact IDs, validated review manifests, release/admission config, and build environment. Use `npm ci` and `npm run build` in clean Node 22 environment; compute SHA256 of every `apps/web/dist` file and canonical sorted manifest.
2. Fetch exact live `/`, `/burden`, `/burden/medical`, `/burden/work`, `/burden/admin`, `/burden/human`, `/local-context`, `/pilot`, `/evidence`, `/data-requests`, `/brief` by direct navigation (fresh session) and reload; record status, MIME, effective URL, page heading, JS errors, asset network failures, and application bootstrap. Unknown paths may redirect to root; known routes must not show blank page or 404.
3. Fetch `/index.html`, hashed JS/CSS assets, `/build-provenance.json` (if exposed), and reviewed artifacts as served. Record HTTP response hashes and compare against frozen build manifest **byte by byte**. Confirm no cache served an older bundle. Do not interpret missing provenance or differing deterministic bundler hashes as parity.
4. Reconcile Cloudflare project production_branch, deployment ID, trigger/hash, immutable deployment URL, origin branch SHA, and the exact upload manifest. With ad-hoc upload and blank commit hash, an explicit asset-level attestation or matching checksums is required.
5. Repeat relevant QA at the **actual served approved artifact**, not only in Vite Preview. Record outputs and label untested browser/platform combinations.

## Release acceptance matrix — fail closed

| ID | Gate / falsifiable acceptance | Required proof | Owner | Status |
| --- | --- | --- | --- | --- |
| R01 | Frozen main/lockfile/artifact/allowlist identity; clean reproducible build; published SHA256 manifest | commit/tree/manifest + full clean build log | Release engineer | PENDING |
| R02 | Cloudflare configured production branch, immutable deployment ID, uploaded byte hashes match approved candidate exactly | API snapshot, GET hash manifest, compare report | Release engineer + independent reviewer | **BLOCKED: identity not proved** |
| R03 | All 11 actual deep links above load on cold/reload and unknown path handled; no console/network errors | per-route HTTP, DOM, screenshots, console/network table | Browser QA | PENDING |
| R04 | 390 / 768 / 1440px; light/dark/system (both OS modes); normal/reduced motion, overflow and content fidelity | screenshot matrix and measured document/client widths | Browser QA | PENDING |
| R05 | Keyboard-only tab/shift-tab, focus, disclosures, labels, names, accessible status announcements; zero serious/critical axe violations; contrast >= WCAG AA | rendered Playwright/axe output; manual VoiceOver/NVDA separately reported | Accessibility QA | PENDING, coordinate #99 |
| R06 | Reviewed 21 national MEPS measures and reviewed 34 WV indicators present, native units/provenance intact; local context does NOT rescale national burden | source IDs + full reviewed hashes + before/after numerical snapshots | Scientific QA | PENDING |
| R07 | Sensitivity is one-way, deterministic; reach/capacity/timing/resources obey bounds; invalid/NaN/infinite/zero/subnormal inputs handled without misstatement | arithmetic fixtures, rejection matrix, sensitivity tables | Scientific QA | PENDING |
| R08 | Request opt-in only; stale/switch/refresh exclusion; canonical real JSON export; no illustrative/suppressed/unreleased findings | browser e2e request/output snapshots and JSON schema checks | Export QA | PENDING |
| R09 | Real multipage PDF/browser-print output, 21 interpretations/decision entries intact, no clipping, correct figures, no unsupported evidence | generated PDFs, page-by-page render screenshots, print CSS QA | Export QA | PENDING; tagged-PDF certification separate |
| R10 | Candidate A linked-condition secondary/descriptive isolation, zero narrative admission, empty acquisition production allow/release lists, offline AI-only, no model calls or effects/ROI claims | config hashes, negative fixtures, outbound-network inspection | Security + science | PENDING |
| R11 | No PHI entry/upload requirement, secret in static assets, logging of user free text, unapproved external endpoints, unexpected storage or telemetry | static secret grep, devtools/network/storage review, privacy memo | Security reviewer | PENDING |
| R12 | Exact-head standard CI + synthetic R + browser matrix + any independent review; no timeout/missing/BLOCK verdict treated as approval | linked jobs/attempt/statuses/HEAD + substantive reviewer finding; coordinate #101 | Release reviewer | PENDING |
| R13 | Live 3-minute rehearsal and failure fallback demonstrably sourced from same approved artifact | timed recording, route/action checklist, manifest and fallback match | Presenter + reviewer | PENDING |

Historical #99 owner reported focused 14/14, historical browser 140/140, 336 unit tests, actual PDF/JSON and successful workflow runs `38166742150` / `38166742136` at **earlier head** `fc4e379...`. These are relevant evidence, **not approval** for moved head `4b56b381...` or latest production upload. PR #94 is an unmerged comparator only. Actual screen-reader speech, native OS print dialog and tagged PDF accessibility are not certified by axe.

## Three-minute demo (stopwatch checkpoints)

| Time | Action + what to say | Invariant |
| --- | --- | --- |
| 0:00–0:20 | Open Overview: “The hidden cost of diagnostic delay is hard to plan around. This workspace separates the evidence we have from the decisions we still need to test.” | Don't call attributable savings observed |
| 0:20–0:50 | Burden: select reviewed 2024 national MEPS Long COVID estimate(s), show provenance and native units; note 21 reviewed measures | No suppressed/illustrative totals; no unit mixing |
| 0:50–1:15 | Local Context: show reviewed WV state-level HRSA/ACS context, 34 indicators | “Context shapes implementation; it does not rescale national burden.” |
| 1:15–2:05 | Pilot Planner: change a visible reach/capacity assumption; run one-way sensitivity | “These are transparent planning assumptions, **not** measured intervention effects or forecasts.” |
| 2:05–2:30 | Data Requests: identify absent intervention evidence, assemble concrete follow-up request and deliberately opt in | Request is planning need, not empirical evidence |
| 2:30–2:50 | Planning Brief: show traceable inputs, generated scenario and governed JSON/PDF output | Real export only; no invented ROI or live AI |
| 2:50–3:00 | Close: “The next step is to gather the missing evidence to decide where a defensible pilot might help.” | Explicit uncertainty remains |

Before stage: close all other tabs, reset state, preselect safe released measures, rehearse exact number of actions and elapsed time, verify Wi-Fi and backup local/offline approved build, disable unrelated notifications. Do not show unadmitted narrative source as reviewed.

## Failure fallback

* Approved **same-artifact** 3-minute screen recording (or timestamped slide/screenshot sequence) with frozen source SHA, asset manifest, and evidence release IDs attached.
* Switch within seconds upon a network/browser fault; state explicitly that the presentation is a recorded walkthrough of the pinned approved artifact, not a live site, live AI, current deployment, or real-world intervention validation.
* Show real previously generated JSON and PDF from the **same** exact candidate; never paste invented data or photoshop unsupported outputs. If neither live nor approved fallback is verifiable, disclose failure and do **not** claim release readiness.

## Decision gates and rollback

* **PR merge gate:** independent review and exact-head CI of each proposed PR (#103 documentation and separately #99 corrective), substantive verdict where required, and **separate PM merge authorization**. A green workflow alone is insufficient; merging a documentation PR does not imply Gate 0 PASS.
* **Gate 0 PASS gate:** separately accepted exact final-main C-01/C-02, full original browser suite, valid numeric edge cases and actual export/PDF proof; no implied PASS from PR status or earlier HEAD.
* **Source/scientific/privacy admission gate:** independently verify reviewed 21/34 source IDs and hashes, distinct Candidate A, zero candidate narrative promotion, empty acquisition allowlists, no live AI and no PHI leakage; no automatic promotion or release status change.
* **Release-candidate approval and static parity gate:** PM approves a precise main SHA plus source/lockfile hashes and reproducible bundle **after** separate Gate 0 and science/privacy acceptance. Then independently verify any proposed static branch and upload manifest against it, byte for byte. A branch's claimed source SHA, `npm install`, or matching UI is insufficient.
* **Deployment gate:** separate explicit PM approval of the exact release-candidate bytes, production branch/upload strategy, and an independently verified recovery artifact; only then a deployment operator acts. No currently listed Cloudflare deployment is certified known-good.
* **Phase 2 submission gate (Oct 15):** verify authoritative portal-specific requirements and acknowledgment; PM separately authorizes the Phase 2 submission before **2026-10-15 11:59 PM ET**, if the official schedule remains unchanged.
* **Final MVP Showcase submission gate (Oct 22):** timed live/fallback rehearsal, release acceptance matrix signed with evidence, actual showcase instructions confirmed, and **separate** final PM submission GO before **2026-10-22 11:59 PM ET**; do not infer October 15 submission success or release readiness from a showcase.

Rollback proposal (NOT executed): record the active production deployment `b296771d-5e5b-46cb-9cd5-89efa9a8c270` and historical Oct 11 `086af799-c1bc-4522-8add-ea7cfc98e5aa` as **inventory/forensic references only**, **not known-good rollback targets**. No existing deployment has been proven byte-identical to an approved build or independently certified safe for restoration. Before a future PM-authorized deploy, separately preserve and verify a known-good, immutable, exact-byte recovery artifact plus route/export smoke evidence, verify rollback permissions and strategy, and identify its source tree/manifest and Cloudflare deployment identity. If no verified recovery candidate exists, flag **ROLLBACK BLOCKED** and withhold deployment authorization. On a critical post-deploy failure, stop presentation/update, obtain incident authority, restore **only** the previously independently approved/reverified recovery artifact (if any), rerun smoke checks, and publish incident/revision details. Never restore an older deployment simply because it has a successful Cloudflare status or earlier timestamp.

## Remaining parallel work and issue hygiene

* #99 owns C-01/C-02 code, tests and final integration; this PR must not touch its branch. #101 owns Jules approval governance. #40 owns roadmap; #23/#26 source admission, #68 AI. Do **not** duplicate these issues.
* Worth a **new narrowly scoped issue only if needed after matrix audit**: automatically produce a reproducible SHA256-based live-asset deployment attestation and deep-link smoke job for ad-hoc Cloudflare uploads. This addresses a verifiable gap not solved by CI/build success alone; keep it documentation/QA first.
* Independent Final Release QA Reviewer should reproduce parity, product route matrix and export/print output against the **final approved main SHA**, then communicate pass/block with exact identities. A separate security/privacy reviewer should independently validate R10–R11.

## Current-main refresh — 2026-12-10

The October sections above are a record; they are not edited. The October 15 and October 22 milestones have passed, and production moved from Cloudflare Pages to Vercel in October (PM disposition on [#100, 2026-10-21](https://github.com/Ianyliu/diagnostic-odyssey/issues/100)). This refresh re-observes the release identities against current `main` and adds gates for the surfaces built since. It is read-only: nothing was deployed, configured, submitted or admitted, and it grants no release authority.

### Identities observed 2026-12-10

| Surface | Observation | How observed |
| --- | --- | --- |
| GitHub `main` at time of byte comparison | `b852985c168d49b65ce670126086e7d92619e096` ("Merge PR #168", committed 2026-12-10) | `git fetch` |
| Lockfile | `package-lock.json` SHA-256 `e3dd1dfad58232cdd37b85d404152de3444200ac524df8a5e5d13957b407c2d1` | at that commit |
| Production host | Vercel project `diagnostic-odyssey` (root `apps/web`), public alias `https://diagnostic-odyssey-psi.vercel.app` | [Vercel projects](operations/vercel-projects.md); #100 |
| Latest production deployment record | GitHub deployment `8452485766`, environment `Production – diagnostic-odyssey`, SHA `b852985…`, created 2026-12-10T19:59:02Z by `vercel[bot]`, state `success` | public GitHub deployments API |
| Earlier production records | `62eabd8` (2026-12-10 15:59Z), `3e8e8ea` (2026-12-10 09:19Z), `219a943` (2026-11-26), `5b81f5f` (2026-11-25) | same |
| Served entry assets | `/assets/index-BZtZUf3q.js`, `/assets/index-D3EVEY7B.css`; the bundle embeds `sourceSha` `b852985…` and `sourceCommitDate` `2026-12-10` | `GET /` and the bundle |
| Served security headers | CSP byte-identical to `apps/web/vercel.json`; `nosniff`, `no-referrer`, `DENY`, the Permissions-Policy and HSTS present | `HEAD /brief` |
| Cloudflare Pages | **Not re-observed** (no access from this environment). The October identities above are historical; #100 recorded Cloudflare as a separate NO-GO | — |

### Served bytes match a clean rebuild of `main` (new evidence for R01/R02)

Procedure (run on a compute node, Node 22.23.3 from `.nvmrc`, npm 10.9.9):

1. `git clone --no-checkout` the repository and check out `b852985…` (a Git checkout, because the served bundle shows Vercel's build could read the commit date).
2. `npm ci`, then `VERCEL=1 VERCEL_ENV=production VERCEL_GIT_COMMIT_SHA=b852985… npm run build`.
3. SHA-256 every file in `apps/web/dist` (57 files; sorted manifest SHA-256 `b77b32698da860770cbc67da9f6025b09dbad8ca0c302cb8f4315f201a4516e8`).
4. `GET` each of those paths from the production alias and compare byte for byte.

Result: **57 of 57 files byte-identical**, none missing. The same build from a `git archive` (no `.git`) matched 51 of 57: it lacks `sourceCommitDate`, so the entry chunk, the four lazily loaded page chunks that import it, and `index.html` differ. That difference is the expected provenance field, and it is why step 1 uses a Git checkout.

Limits: this shows that, when fetched, the alias served exactly the files a clean build of `b852985` produces. It does not cover files outside `dist` (the `api/` functions), does not attest the deployment's upload manifest, and was not repeated per edge location. **R02 moves from BLOCKED to PARTIAL**: production is now built from `main` by the Vercel Git integration and its served static bytes were independently reproduced, but there is no PM-approved release-candidate SHA to compare against.

### Routes on the observed revision

`react-router-dom` 7 (navigation completes asynchronously). Inside the workspace shell: `/`, `/burden`, `/burden/medical`, `/burden/work` (reserved, no released measures), `/burden/admin`, `/burden/human`, `/local-context`, `/map`, `/pilot` (sections `#pilot-assumptions`, `#pilot-results`, `#sensitivity`, `#pilot-compare`, `#pilot-saved`), `/evidence`, `/synthesis`, `/data-requests`, `/brief`, and `/advisor` and `/concept/future-ai` (only when the build includes Strategy AI Studio; otherwise they redirect to `/brief`). Outside the shell: `/brief/present`. Any other path redirects to `/`.

Every route above and `/no-such-route` returned `200 text/html` with the same 3,607-byte document from the production alias. The rendered deep-link checks remain **R03, PENDING**. A 2026-12-10 20:01 ET follow-up made unsigned, empty-body POST requests to `/api/ai-guidance` and `/api/ai-preview`. Both returned HTTP `403` with `x-vercel-mitigated: deny`, confirming an edge deny for those requests. The `404` in the capability status describes the application fallback. The remaining method coverage, origin behavior and privacy checks remain pending.

### Status of R01–R13 as of 2026-12-10

| ID | October status | Now | Basis |
| --- | --- | --- | --- |
| R01 | PENDING | **PARTIAL** | Clean lockfile-frozen build of `b852985` with a recorded manifest (above); repeated-build byte stability (`verify:build`) runs in CI; no release candidate is frozen |
| R02 | BLOCKED | **PARTIAL** | 57/57 served files reproduced; no approved candidate, upload manifest or attestation |
| R03 | PENDING | PENDING | HTTP 200 shell only |
| R04–R10, R12, R13 | as above | unchanged | This refresh ran no browser, export, science, privacy or rehearsal check against the served artifact |
| R11 | PENDING | PENDING (partial header evidence) | Served headers match `vercel.json`; the two unsigned POSTs were denied at the edge; storage, network and secret review pending |

### Gates added for surfaces built since October

| ID | Gate / falsifiable acceptance | Required proof | Status |
| --- | --- | --- | --- |
| N01 | Stage bar: each stage lists its own views in one bar; the header keeps the four stages, Data requests, search and appearance, and collapses to a menu at ≤1180px; accessible names used by the browser suites unchanged | `apps/web/test/workspace-navigation.test.ts`; `acceptance`, `guided-workspace`, `visual-quality` suites; screenshots at 390, 981–1180 and 1440px on the served artifact | PENDING |
| N02 | Strategy Lab section links open the right tab before scrolling; saved scenarios stay in the tab by default and on the device only after opt-in, are never synced, recalculate on restore and show the revision actually restored | `workspace-continuity` suite; scenario unit tests; manual restore of an older revision | PENDING |
| N03 | Present (`/brief/present`) shows no number the Brief does not render (invariant I1), is never exported or printed, and passes keyboard and axe checks | `tests/browser/boardroom.mjs` (workflow `boardroom-qa.yml`); [boardroom spec](specs/boardroom-mode.md) | PENDING |
| N04 | County map (`/map`) is labelled preview, reads only `artifacts/candidates/`, and never reaches the Brief, AI handoff or exports | source check plus export diff; promotion is a separate owner decision under the [release workflow](analytical-release-workflow.md) | PENDING |
| N05 | Synthesis (`/synthesis`) output never reaches Strategy Lab, the Brief or any export | export diff before and after using it | PENDING |
| N06 | Direct load and reload of every route listed above under react-router 7, and in-app navigation that waits for the destination | per-route DOM and console table on the served artifact | PENDING (HTTP only) |
| N07 | Verify production denies public requests to both AI paths across supported methods | HTTP status and mitigation headers, with origin logs if available | PARTIAL (empty POST to both paths returned edge deny) |

### Runbook changes

- **Build and parity:** follow the [engineering release checklist](operations/engineering-release-checklist.md) (its full local gate, plus the Python/R gate when analysis code changed), then the parity procedure above against the deployment being approved. The Cloudflare static-branch steps in "Independent parity proof" apply only if Cloudflare is used again.
- **Three-minute demo, current navigation:** Overview → Burden (`All domains`, then `Medical` from the stage bar) → Local context (`Statewide indicators`; if the county map is shown, say it is an unreviewed preview) → Strategy Lab (`Assumptions` → `Outputs` → `Sensitivity`) → Data requests → Planning Brief, optionally `Present`. The invariants in the October script still apply; the uncertainty lens is on the Burden ledgers.
- **Fallback:** Present is a live view of the Brief, not a recording; the same-artifact recording remains the fallback.
- **Rollback:** Vercel keeps earlier production deployments, but none of `62eabd8`, `3e8e8ea`, `219a943` or `5b81f5f` has been parity-checked. Recovery stays **BLOCKED** as a verified artifact until one is checked by the same procedure.

**Remaining release work** includes naming an approved release candidate and gathering the outstanding R03–R13 and N01–N07 evidence against it. The byte comparison applies to `b852985` only.
