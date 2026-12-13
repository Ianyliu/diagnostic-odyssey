// Branch-local build adapter for a Vercel Preview of the Working Plan prototype.
//
// Used only by the preview candidate branch, whose apps/web/vercel.json points buildCommand here.
// The existing project's Root Directory is apps/web, so this runs with cwd = apps/web, after the
// project's normal dependency install. It builds the prototype with the repository's own Vite
// into apps/web/<outDir> and verifies the output still runs under the unchanged security headers.
// It builds only when VERCEL_ENV=preview (see preview-guard.mjs), so this branch can only ever produce a Preview.
//
// Usage (cwd = apps/web): node ../../prototypes/working-plan/scripts/build-for-vercel.mjs [outDir]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { previewBuildDecision } from "./preview-guard.mjs";

const decision = previewBuildDecision(process.env);
if (!decision.allowed) {
  console.error(`Refusing to build: the Working Plan prototype is a Preview-only concept, never a production deployment. ${decision.reason}`);
  process.exit(1);
}
const proto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.resolve(process.cwd(), process.argv[2] ?? "dist-working-plan");
const run = (args, env = {}) => {
  const result = spawnSync(process.execPath, args, { cwd: proto, stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0) process.exit(result.status ?? 1);
};
run(["scripts/run-tool.mjs", "vite", "build"], { WORKING_PLAN_OUT_DIR: outDir });
run(["scripts/check-hosted-build.mjs", outDir]);
console.log(`Working Plan prototype built for a Vercel Preview into ${path.relative(process.cwd(), outDir)}`);
