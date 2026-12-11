# Production acceptance procedure (issue #104)

This procedure composes checks that already exist into one reproducible, **read-only** acceptance of a
production deployment. It adds no verifier of its own. Its result is informational evidence for the owner;
it is not release approval, a security or privacy assessment, or rollback certification
(issue #104, boundaries 1–3).

Run it after the owner has merged and Vercel reports the production deployment READY. Use synthetic inputs
only. Never submit external forms, send requests to data owners, call paid APIs, bypass deployment
protection or change any Vercel or GitHub setting.

## 1. Identify the deployment

Read the production deployment for the merge commit from the GitHub deployments API (public, read-only):
`GET /repos/<owner>/<repo>/deployments?sha=<commit>` and its `statuses`. Record the deployment id, the
commit, the creation time and the immutable deployment URL. Immutable URLs are behind Vercel deployment
protection, so checks against them are expected to be **UNKNOWN**; the production alias is public.

## 2. Build the deployed commit from a clean checkout

```bash
git worktree add --detach ../accept <commit>
cd ../accept && npm ci
VERCEL=1 VERCEL_ENV=production VERCEL_GIT_COMMIT_SHA=<commit> npm run build
git status --porcelain            # must print nothing
```

Build from a Git checkout, as Vercel does ([served-parity limitations](served-parity.md#limitations)). Production sets
neither `VITE_PLANNING_INSIGHTS_PREVIEW` nor `VITE_FUTURE_AI_EXPERIENCE_DEMO`, so both previews are **on** in
production; do not set them.

## 3. Identity receipts

| Check | Command | Receipt |
| --- | --- | --- |
| Commit, build, artifact and served-byte identity, plus the provenance record (tree, lockfile digest, Node) | `node scripts/verify/served-parity.mjs --build-dir apps/web/dist --base-url https://<alias> --expected-commit <commit> --out <receipts>/served-parity.json` | JSON, exit 0 only on PASS |
| Reviewed artifacts | `npm run verify:artifacts` | log |
| Repeated-build byte identity | `npm run verify:build` (with the same environment as step 2) | log |

Keep `--out` outside the checkout, or it counts as an uncommitted change only for itself (it is excused).

## 4. Effective headers and browser behaviour on production

Point the repository's own browser suites at the alias with `QA_BASE_URL=https://<alias>` (see
[docs/testing.md](../testing.md#browser-acceptance) for runner setup):

- `tests/browser/security-headers.mjs` with `QA_SECURITY_MODE=actual-production-alias`: effective CSP,
  `nosniff`, `Referrer-Policy`, framing, `Permissions-Policy` on routes and hashed assets, and first paint
  without CSP violations or egress.
- Journeys and exports: `acceptance`, `guided-workspace`, `workspace-continuity`, `visual-quality`,
  `motion`, `boardroom`, `opening-circuit`, `landing-evidence`, `planning-request-exports`,
  `planning-request-handoff` (its loader-fault check needs a dev server and is skipped without
  `QA_DEV_BASE_URL`), `cross-engine-smoke` (`QA_ENGINE=firefox`), `pilot-parity capture` (compare it with a
  capture of the local build).
- Matrix cells that match production: `planning-intelligence-integration` with `QA_INSIGHTS_MODE=on
  QA_CONCEPT_MODE=on`; `workstream-h-qa` with `QA_H_MODE=all-enabled` and both modes on;
  `future-ai-experience` without `QA_BUILD=off`, followed by `verify-ai-handoff-exports.ts`; `ai-handoff`
  with its local fixture server.

**Expected refusals.** Checks whose harness injects inline script or style (axe scans in `acceptance`,
`gate0-accessibility`, `boardroom` and `ai-handoff`; text enlargement in `guided-workspace`) are refused by
production's CSP. That refusal is itself evidence that the policy is enforced. Obtain those verdicts either
from the same suites against the accepted build served locally (byte-identical to production once step 3
passes) or from a temporary copy of the suites whose test contexts set Playwright's `bypassCSP`; never by
weakening the deployed policy. Record which route was used.

## 5. AI inference stays fail-closed

Without credentials, `GET /api/ai-guidance` and `GET /api/ai-preview` on production must be refused: either
`404 {"error":"not_found"}` from the function's own environment gate (`apps/web/api/ai-guidance.ts`), or an
access-denied response that the hosting platform returns before the function runs. Record which of the two
answered. Any `2xx`, a `401` token prompt or a `5xx` is a failure. Do not send `POST` requests. The bundle
side is covered by step 3:
served-byte identity with a build made without `VERCEL_ENV=preview` proves the Gemini panel is compiled out.

## 6. Recovery artifact and rollback readiness (dry run only)

Never roll back as part of acceptance. Rollback readiness is evidenced offline:

1. Identify the previous production commit from the deployments API and build it in its own clean checkout
   as in step 2.
2. `npm run verify:build` in that checkout (the recovery build is reproducible).
3. `served-parity.mjs --checkout <prev> --build-dir <prev>/apps/web/dist --expected-commit <prev>` without
   `--base-url`: commit and artifact identity must PASS; served identity is UNKNOWN by design. Keep this
   receipt and its build manifest as the recovery-artifact identity.
4. The same build with `--base-url https://<alias>` must report **FAILED** while production serves a newer
   commit: the verifier rejects an incorrect rollback target instead of passing it.

After any real rollback, which only the owner performs, step 3 must be repeated against production with the
previous commit as `--expected-commit`.

## 7. Bundle the receipts

Put every receipt and log in one directory and run `sha256sum * > SHA256SUMS`. The digests make the bundle
inspectable; they do not make it immutable, and nothing here should be described as an immutable archive.

## What this procedure cannot establish

- Served identity at the immutable deployment URL (deployment protection) or at other CDN edges and times.
- Response headers on paths the hosting platform refuses before the application answers.
- WebKit/Safari behaviour.
- Scientific release status, security/privacy adjudication (R10/R11) or real-user outcomes.
