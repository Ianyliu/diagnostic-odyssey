# Pencil in a year of Long COVID: static Preview branch

This branch holds one static product concept for Diagnostic Odyssey and nothing else from the repository.
It exists only to publish a protected Preview. It is never merged and never deployed to production.

- `apps/web/site/` is the page as served. It has no build step, no server code, no network calls and no telemetry.
- `apps/web/preview-guard.mjs` lets a hosted build proceed only when `VERCEL_ENV` is `preview`, then checks the file list.
- `apps/web/vercel.json` sets the output directory and the security headers.
- `apps/web/site/provenance.json` names the source concept commit and tree.

To check it locally, run `PENCIL_YEAR_LOCAL_BUILD=1 node preview-guard.mjs` inside `apps/web`, then open `site/index.html`.

Every figure on the page is copied by script from a reviewed evidence file. The page is a concept, not medical advice.

Typefaces: Archivo, Newsreader and Kalam, under the SIL Open Font License 1.1. The licence texts are in `apps/web/site/fonts/`.
