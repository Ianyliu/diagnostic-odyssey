# Served-byte parity check (issue #104)

`scripts/verify/served-parity.mjs` answers one question that no other check in this repository answers:
**does the deployment serve exactly the bytes that a local build of a known commit produces?** It is
read-only, needs no credentials, and does not build, deploy or change anything. It is an informational
check, not a release gate and not release approval (issue #104, boundary 3).

## What it reports

Four identities are reported separately, because each can hold while another fails:

| Identity | Evidence | Verdicts |
| --- | --- | --- |
| **Commit** | The source revision embedded in the build's JavaScript by `apps/web/build/sourceProvenance.ts`, compared with `--expected-commit` and with the checkout's `HEAD`; the checkout must have no uncommitted changes (`git status --porcelain`, ignoring only the `--out` receipt) | PASS if all three agree and the checkout is clean; FAILED if any two differ; UNKNOWN if the build embeds no single revision, no expected commit was given, `HEAD` cannot be read, or the checkout has (or cannot report) uncommitted changes |
| **Build** | SHA-256 of every file in the local build directory, plus one aggregate digest | RECORDED: a manifest for comparison, not judged on its own |
| **Artifact** | The checkout's reviewed artifacts, checked by the existing `verifyReviewedArtifacts` (inventory and SHA256SUMS) and `verifyActiveReviewedArtifacts` (active manifest and selection sites). The tool reuses them and does not reimplement them | PASS, FAILED, or UNKNOWN when no checkout is available |
| **Served bytes** | Every local build file requested from the deployment by plain `GET` (`index.html` as `/`), compared byte for byte | PASS only if every file matches; FAILED if any served file differs; otherwise UNKNOWN (404, 401/403 protection, a redirect, unreachable host, or no URL) |

**Overall** is PASS only when commit, artifact and served identity all PASS. Any FAILED makes it FAILED,
and everything else is UNKNOWN. Exit codes: 0 PASS, 1 FAILED, 2 UNKNOWN or bad arguments.

The receipt also carries a **provenance** record, written down and never judged: the checkout's tree SHA, the
SHA-256 of `package-lock.json` (what `npm ci` installs), the Node version pinned in `.nvmrc` and the Node
version the check ran on. It describes the checkout and this run, not how the build directory was produced.
The [production acceptance procedure](release-acceptance.md) uses this tool as its identity step.

A PASS means: at `checkedAt`, the deployment served byte-identical copies of every file of a local build
whose embedded commit is the expected one, from a checkout whose reviewed artifacts verify. Because the
reviewed data is compiled into the JavaScript bundle, served-byte identity of the bundle carries the
artifact identity of that checkout to the deployment. It does **not** establish security headers, CDN
behaviour at other edges or other times, server functions (`/api/*`), rollback safety or scientific
release status.

## Usage

```bash
git switch --detach <commit>          # the commit you expect to be deployed
npm ci && npm run build               # Vercel builds from a Git checkout, so build from one too
node scripts/verify/served-parity.mjs --build-dir apps/web/dist \
  --base-url https://<deployment-host> --expected-commit <commit> --out served-parity.json
```

For a commit older than this tool, build in a separate clean checkout of that commit and point the tool at
it with `--checkout <dir>` (and `--build-dir <dir>/apps/web/dist`). Do not copy the tool into that checkout:
its uncommitted files would make commit identity UNKNOWN.

Guarantees: `GET` only, with no credentials, cookies or authorization headers. `--base-url` must be HTTPS
(loopback HTTP is allowed for tests) and must not contain credentials. Redirects are reported, not
followed. The only write is the optional `--out` receipt. Responses are compared after HTTP
content-decoding, which is what a browser executes.

## Relationship to existing tooling and to PR #148

| Concern | Already covered by | This tool |
| --- | --- | --- |
| Reviewed artifacts match the inventory | `npm run verify:artifacts` | Reuses the same functions; adds nothing |
| Build embeds its source commit | `sourceProvenance.ts`, `build-provenance.test.ts`, footer stamp | Reads the embedded commit from a built bundle |
| Two builds of one commit are identical | `npm run verify:build` (repeated-build byte identity) | Not repeated |
| Function build behaviour | `scripts/verify/vercel-function-build.sh` | Out of scope |
| **Deployed bytes equal a known local build** | Nothing (PR #148's verifier explicitly never performs it) | **Yes** |

PR #148's `postaward-release-audit/verifier.mjs` (not merged) produced a local receipt for a build
directory: source revision from the build, clean-state inference, an asset manifest compared with a
supplied manifest, and a served-byte dimension that was always UNKNOWN. Main now covers the first three
with the checks above. Only the asset-manifest idea is carried over here, as the build identity, and it
feeds a served-byte comparison that actually runs. Nothing else from #148 was reproduced.

## Observation on 2026-12-11

This is a public, read-only observation of the production alias `https://diagnostic-odyssey-psi.vercel.app`. It
compared against a build of `main@3061e4944fe2012ec712e20fc78d76cb91fa99eb`, made from a Git checkout on a batch
compute node with Node 22.23.3.

| Identity | Verdict | Evidence |
| --- | --- | --- |
| Commit | PASS | The build embeds `3061e4944fe2012ec712e20fc78d76cb91fa99eb`, equal to the expected commit and the checkout `HEAD` |
| Build | RECORDED | 63 files, aggregate SHA-256 `7e6f9dc8129bc33296f9a0dc0d4fb55dc756a67be1ea3ce20c1a403e8a6cfa18` |
| Artifact | PASS | 23 reviewed files in 4 artifacts match the inventory; the active manifest and 8 selection sites agree |
| Served bytes | PASS | 63 / 63 files served byte-identical at `2026-12-11T11:36:26Z` |
| **Overall** | **PASS** | |

The first run of the same check reported commit identity **UNKNOWN**: the embedded-revision pattern, taken
from PR #148, did not recognise the Vite 8 minifier's template-literal form (`` sourceSha:`…` ``). The tool
reported UNKNOWN instead of guessing. The pattern was fixed, a regression case was added, and the check was rerun.
This is an observation, not release approval, a security or privacy assessment, or rollback evidence.

**Re-observation after the clean-checkout requirement.** The run above predates the requirement that the
checkout be clean, so it did not establish that the build had no uncommitted edits. An independent review
repeated it with the corrected tool at `2026-12-11T14:56:50Z`. It used a fresh Git worktree of `3061e49`
with no uncommitted paths, built as Vercel production builds, and passed `--checkout` to it. Every identity
matched the table above: commit PASS (clean `HEAD`), the same aggregate SHA-256 `7e6f9dc8…cfa18` over 63 files,
artifact PASS, served bytes 63/63, and **overall PASS**. In the same session, challenge runs against the
production alias returned:

| Challenge | Overall |
| --- | --- |
| Wrong `--expected-commit` | FAILED (commit) |
| One untracked file in the checkout | UNKNOWN (commit) |
| Clean build of a different commit, with that commit expected | FAILED (7 of 63 served files differ) |
| Unresolvable host | UNKNOWN (served) |

## Negative cases from issue #104

Every failure the issue lists has a test. None can end in PASS.

| Case | Where it is tested |
| --- | --- |
| Tampered asset, stale cache, or an asset answered with the HTML shell | `tests/unit/served-parity.test.mjs` (FAILED) |
| Wrong or stale commit, uncommitted changes | `tests/unit/served-parity.test.mjs` (FAILED or UNKNOWN) |
| Wrong rollback target | `tests/unit/served-parity.test.mjs` (FAILED) |
| Unreachable, protected, redirected or missing files | `tests/unit/served-parity.test.mjs` (UNKNOWN) |
| Missing artifact inventory | `tests/unit/served-parity.test.mjs` (UNKNOWN) |
| Compressed delivery of correct bytes | `tests/unit/served-parity.test.mjs` (still PASS) |
| Missing or weakened CSP and other headers | `apps/web/test/security-headers.test.ts`, `tests/browser/security-headers.mjs` |
| Deep links that do not reach the application | `apps/web/test/security-headers.test.ts`, `tests/browser/security-headers.mjs` |

## Limitations

- **Time of check.** The receipt is a point-in-time observation of one edge.
- **Build provenance.** The tool cannot see how the build directory was made. It ties the build to the
  commit only through the embedded revision and a clean checkout at the time of the check, so build from
  that clean checkout immediately before running it. A build made from edits that were later reverted
  would not be detected locally; it would show as a served-byte mismatch only if the deployment differs.
- **Commit date.** The embedded commit date is recorded only when the build can read `.git`. Build from a
  Git checkout, as Vercel does; a `git archive` build differs in one JavaScript file.
- **Coverage.** Only files the local build emits are compared. Extra files on the deployment, effective
  response headers (CSP, HSTS) and `/api` functions are not checked; `tests/browser/security-headers.mjs`
  covers headers against a preview URL.
- **Protected deployments.** Previews behind deployment protection return 401/403, so their result is
  UNKNOWN. Bypassing protection is out of scope.
