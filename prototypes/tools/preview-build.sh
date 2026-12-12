#!/usr/bin/env bash
# Preview build adapter: build one prototype as the static output of the existing Vercel project.
#
# The project's root directory is apps/web and its output directory is apps/web/dist. On a prototype
# branch, apps/web/vercel.json sets "buildCommand" to this script, so the Git integration builds the
# prototype for that branch's Preview instead of the application. The application source, its
# vercel.json headers (including the Content-Security-Policy) and every other branch are unaffected.
#
#   bash prototypes/tools/preview-build.sh <prototype>
#
# The output is static files only: no server code, no environment variables, no network calls.
set -euo pipefail
NAME="${1:?usage: preview-build.sh <prototype>}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"
[ -f "$ROOT/prototypes/$NAME/vite.config.ts" ] || { echo "no prototype named $NAME on this branch" >&2; exit 1; }
VITE="$ROOT/node_modules/.bin/vite"
[ -x "$VITE" ] || VITE="$ROOT/apps/web/node_modules/.bin/vite"
[ -x "$VITE" ] || { echo "vite is not installed" >&2; exit 1; }
cd "$ROOT"
"$VITE" build --config "prototypes/$NAME/vite.config.ts" --outDir "$ROOT/apps/web/dist" --emptyOutDir
echo "prototype $NAME built into apps/web/dist"
