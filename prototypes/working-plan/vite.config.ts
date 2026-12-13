import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { verifyActiveReviewedArtifacts } from "../../scripts/verify/active-reviewed-artifacts.mjs";

/**
 * Working Plan prototype: an independent presentation layer over Diagnostic Odyssey's own
 * reviewed artifacts, calculation packages and pure workspace-data modules. Nothing here is
 * copied: the aliases point at the repository sources, and the containment plugin fails the
 * build if any bundled module comes from anywhere else.
 */
const proto = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(proto, "../..");
const PACKAGES = ["contracts", "scenario-engine", "acquisition-hints", "brief-core", "condition-adapters"];

/** The only app modules the prototype may import: pure data modules whose graphs reach packages and artifacts only. */
export const APP_DATA_MODULES = [
  "activeReviewedArtifacts", "briefDataRequestWarnings", "briefLocalContext", "capacityThresholdCurve",
  "dataRequestTemplates", "decisionVisuals", "evidenceFreshness", "formatEstimateValue", "formatLocalContextValue",
  "localContextSelection", "nationalFindingRequests", "pilotInputDraft", "pilotLocalContextSelection",
  "planningBriefComposition", "planningNumberFormatting", "planningScenarioDefaults", "reviewedArtifact",
  "reviewedLocalContext", "reviewedLocalContextValidation", "scenarioLibrary", "scenarioLibraryStorage"
].map(name => path.join(repo, "apps/web/src/data", `${name}.ts`));

const ALLOWED_ROOTS = [
  proto,
  ...PACKAGES.map(name => path.join(repo, "packages", name, "src")),
  path.join(repo, "artifacts/reviewed/meps-2024-long-covid-candidate-20260926T011343Z"),
  path.join(repo, "artifacts/reviewed/local-context-wv-hrsa-acs-candidate-20260924T052332Z"),
  path.join(repo, "artifacts/active-reviewed-artifacts.json"),
  // The repository's own dependency installs, also by their resolved location (a symlinked or linked install).
  ...[path.join(repo, "node_modules"), path.join(repo, "apps/web/node_modules")]
    .flatMap(dir => existsSync(dir) ? [...new Set([dir, realpathSync(dir)])] : [dir])
];

const isAllowed = (file: string) =>
  APP_DATA_MODULES.includes(file) ||
  ALLOWED_ROOTS.some(root => file === root || file.startsWith(root + path.sep));

/** Fail the build when a bundled module resolves outside the repository's allow-list. */
function containment(): Plugin {
  return {
    name: "working-plan-containment",
    buildEnd() {
      const outside: string[] = [];
      for (const id of this.getModuleIds()) {
        const file = id.split("?")[0] ?? id;
        if (file.startsWith("\0") || !path.isAbsolute(file)) continue;
        if (!isAllowed(path.normalize(file))) outside.push(file);
      }
      if (outside.length > 0) this.error(`Modules outside the allow-list:\n${outside.join("\n")}`);
    }
  };
}

/** Same gate as apps/web: every reviewed-artifact import must name the active, inventoried artifact. */
function activeReviewedArtifactGate(): Plugin {
  return {
    name: "working-plan-active-reviewed-artifact-gate",
    buildStart() {
      const result = verifyActiveReviewedArtifacts({ root: repo });
      // The Preview branch removes the AI function on purpose (no functions in the static Preview);
      // only that one selection-site failure is tolerated, and only while the file is truly absent.
      const removedFunction = "apps/web/api/ai-guidance.ts: registered selection site is missing";
      const failures = result.failures.filter(failure =>
        !(failure === removedFunction && !existsSync(path.join(repo, "apps/web/api/ai-guidance.ts"))));
      if (failures.length > 0) this.error(`Active reviewed-artifact manifest check failed:\n${failures.join("\n")}`);
    }
  };
}

export default defineConfig(({ command }) => ({
  root: proto,
  base: "./",
  cacheDir: process.env.WORKING_PLAN_VITE_CACHE ?? path.join(proto, ".vite-cache"),
  plugins: [react(), activeReviewedArtifactGate(), ...(command === "build" ? [containment()] : [])],
  resolve: {
    alias: [{
      find: new RegExp(`^@diagnostic-odyssey/(${PACKAGES.join("|")})$`),
      replacement: path.join(repo, "packages/$1/src/index.ts")
    }]
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.WORKING_PLAN_PORT ?? 5280),
    strictPort: true,
    fs: { strict: true, allow: [...ALLOWED_ROOTS, ...APP_DATA_MODULES] }
  },
  preview: { host: "127.0.0.1", port: Number(process.env.WORKING_PLAN_PORT ?? 4280), strictPort: true },
  build: {
    outDir: process.env.WORKING_PLAN_OUT_DIR ?? path.join(proto, "dist"),
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    reportCompressedSize: false,
    assetsInlineLimit: 0,
    // One chunk, no preloads: drop the module-preload polyfill so the bundle contains no fetch at all.
    modulePreload: { polyfill: false }
  }
}));
