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

# Fail closed. This script builds in exactly two situations:
#   1. a Vercel Preview deployment (VERCEL_ENV=preview), or
#   2. a local build asked for explicitly (PROTO_LOCAL_BUILD=1) away from Vercel, with no VERCEL_ENV at all.
# Production is refused in every combination, and the local override never lifts that refusal.
# Any other value, or a build that cannot show it is a Preview, is refused as well.
refuse() { echo "refusing to build a design prototype: $1" >&2; exit 1; }
deploy_env="${VERCEL_ENV-}"
target_env="${VERCEL_TARGET_ENV-}"
local_build="${PROTO_LOCAL_BUILD-}"
if [ "$deploy_env" = "production" ]; then refuse "VERCEL_ENV is 'production'"; fi
if [ "$target_env" = "production" ]; then refuse "VERCEL_TARGET_ENV is 'production'"; fi
case "$local_build" in
  ""|1) ;;
  *) refuse "PROTO_LOCAL_BUILD is '$local_build'; only '1' or unset is accepted" ;;
esac
case "$deploy_env" in
  preview)
    if [ -n "$target_env" ] && [ "$target_env" != "preview" ]; then refuse "VERCEL_TARGET_ENV is '$target_env', not 'preview'"; fi
    ;;
  "")
    if [ "$local_build" != "1" ]; then refuse "VERCEL_ENV is unset, so this is not a Preview (set PROTO_LOCAL_BUILD=1 for a local build)"; fi
    if [ -n "${VERCEL-}" ]; then refuse "running on Vercel without VERCEL_ENV=preview"; fi
    if [ -n "$target_env" ]; then refuse "VERCEL_TARGET_ENV is '$target_env' without VERCEL_ENV=preview"; fi
    ;;
  *) refuse "VERCEL_ENV is '$deploy_env', not 'preview'" ;;
esac

NAME="${1:?usage: preview-build.sh <prototype>}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"
[ -f "$ROOT/prototypes/$NAME/vite.config.ts" ] || { echo "no prototype named $NAME on this branch" >&2; exit 1; }
VITE="$ROOT/node_modules/.bin/vite"
[ -x "$VITE" ] || VITE="$ROOT/apps/web/node_modules/.bin/vite"
[ -x "$VITE" ] || { echo "vite is not installed" >&2; exit 1; }
cd "$ROOT"
"$VITE" build --config "prototypes/$NAME/vite.config.ts" --outDir "$ROOT/apps/web/dist" --emptyOutDir
echo "prototype $NAME built into apps/web/dist"
