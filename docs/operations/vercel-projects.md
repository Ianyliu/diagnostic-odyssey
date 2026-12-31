# Vercel projects connected to this repository

Historical qualification recorded on 2026-11-25; current check reconciled on December 30, 2026 after PR #199. The table below preserves the November qualification snapshot.

| Vercel project | Root directory | Role | Status on `main@5b81f5f` | Status on this branch |
| --- | --- | --- | --- | --- |
| `diagnostic-odyssey` | `apps/web` | The application (production and Previews) | READY | READY (Preview, deployment protection enabled) |
| `diagnostic-odyssey-strategy-lab` | `apps/strategy-lab` | Isolated design preview of six Strategy Lab concepts | ERROR `NOW_SANDBOX_WORKER_ROOTDIR_NOT_EXIST` (`dpl_BFc3dpXnWvTskhGrrkX3SesApJMY`) | ERROR, same code (`dpl_H6C6oWtaGa5QGQkuARPsi4MYcnVw`) |

## The `diagnostic-odyssey-strategy-lab` failure is pre-existing

- `apps/strategy-lab` has **never existed on `main`** (`git log main -- apps/strategy-lab` is empty). It exists only on
  the unmerged branch `design/strategy-lab-six-concepts-20261113` (five commits on 2026-11-13, starting with
  `2981560 feat(strategy-lab): scaffold isolated six-concept design preview`).
- The production Strategy Lab is the `/pilot` route of `apps/web` (`03 · STRATEGY LAB`), consolidated through the
  Strategic Atlas work merged in PR #150. Neither `main` nor this branch contains a second application.
- The project therefore fails for every commit that lacks that directory, including `main`. Its commit status is
  reported by the Vercel GitHub integration; it is **not** a GitHub Actions check, and `main` has no branch protection
  or ruleset requiring it (GitHub API: `Branch not protected`, rulesets `[]`, checked 2026-11-25).

## December 30, 2026 reconciliation

On `main@c1ca8af5eb35d86cb9bfd54384ae4eca92de16a7`, GitHub Actions `verify` and `r-analysis-tests` both succeeded, as did the primary `diagnostic-odyssey` Vercel deployment. The isolated project's deployment `dpl_AdAjRFLm8811hTZVqm8CqSpaCQAm` failed with `The specified Root Directory "apps/strategy-lab" does not exist.` This is an external deployment configuration failure, not a failing repository test. Current rulesets returned an empty list; branch protection could not be read with the available permissions. No branch protection was changed.

**Disposition:** the owner authorized disconnecting the isolated project's Git integration, preserving the project and deployment history. The connector does not expose Git disconnect and authenticated dashboard access was not available during the documentation update. Disconnect is therefore still pending: open the [isolated project's Git settings](https://vercel.com/northern-medical-center/diagnostic-odyssey-strategy-lab/settings/git), and disconnect its connected repository only. Leave the primary `diagnostic-odyssey` project connected. Existing statuses are historical; verify future commits after disconnecting.

Do not recreate the missing app or disable real scientific, security, build, R or browser checks to make this external status green. Future Strategy Lab experiments should use a branch and a Preview of the main app's `/pilot` route, not a second independent production app.
