/**
 * Shared Vite configuration for the prototypes. Each prototype's vite.config.ts is three lines:
 *
 *   import { defineConfig } from "vite";
 *   import { prototypeConfig } from "../tools/vite-shared.ts";
 *   export default defineConfig(prototypeConfig("folio", 5181));
 *
 * The build uses the repository's installed React and Vite, resolves "@kit" to the science kit,
 * emits relative asset paths (so the output can be served from any directory) and keeps fonts,
 * script and style as external files, as the production Content-Security-Policy requires.
 * PROTO_SINGLE=1 inlines assets for the optional offline single-file build.
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin, UserConfig } from "vite";
import react from "@vitejs/plugin-react";
import { SELECTION_SITES, verifyActiveReviewedArtifacts } from "../../scripts/verify/active-reviewed-artifacts.mjs";

const repository = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));

/**
 * Every selection site a prototype can bundle. The application's serverless functions under
 * apps/web/api are not part of a prototype build, and a Preview branch does not carry them, so their
 * site is left to the application's own gate.
 */
const prototypeSites = SELECTION_SITES.filter(site => !site.file.startsWith("apps/web/api/"));

/** The same fail-closed gate the application build uses: evidence imports must match the active manifest. */
function activeReviewedArtifactGate(): Plugin {
  return {
    name: "active-reviewed-artifact-gate",
    buildStart() {
      const result = verifyActiveReviewedArtifacts({ root: repository, sites: prototypeSites });
      if (!result.ok) this.error(`Active reviewed-artifact manifest check failed:\n${result.failures.join("\n")}`);
    }
  };
}

export function prototypeConfig(name: string, port: number): UserConfig {
  const root = `${repository}/prototypes/${name}`;
  const single = process.env.PROTO_SINGLE === "1";
  return {
    root,
    base: "./",
    cacheDir: `${repository}/node_modules/.vite-proto-${name}`,
    plugins: [activeReviewedArtifactGate(), react()],
    resolve: { alias: { "@kit": `${repository}/prototypes/kit/index.ts` } },
    build: {
      outDir: `${root}/dist`,
      emptyOutDir: true,
      assetsInlineLimit: single ? Number.MAX_SAFE_INTEGER : 0,
      cssCodeSplit: false
    },
    server: { host: "127.0.0.1", port, strictPort: true, fs: { allow: [repository] } }
  };
}
