import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { findSourceRoot, readGitSource, resolveBuildProvenance } from "./build/sourceProvenance";
import { verifyActiveReviewedArtifacts } from "../../scripts/verify/active-reviewed-artifacts.mjs";

/**
 * Fail closed before bundling: every runtime import of a reviewed artifact must name the
 * artifact selected in artifacts/active-reviewed-artifacts.json, and that artifact must be
 * in the authoritative inventory and declare its own directory name as its version.
 */
function activeReviewedArtifactGate(): Plugin {
  return {
    name: "active-reviewed-artifact-gate",
    buildStart() {
      const result = verifyActiveReviewedArtifacts({
        root: fileURLToPath(new URL("../..", import.meta.url))
      });
      if (!result.ok) {
        this.error(`Active reviewed-artifact manifest check failed:\n${result.failures.join("\n")}`);
      }
    }
  };
}

const CRITICAL_PRELOAD_FONTS = [
  "newsreader-latin-wght-normal",
  "plus-jakarta-sans-latin-wght-normal",
  "ibm-plex-mono-latin-400",
  "ibm-plex-mono-latin-600"
];

// Design candidates (/designs) are left out of production, under the same rule as the Strategy Lab concepts.
const designCandidates = process.env.VITE_DESIGN_CANDIDATES === "on" ||
  (process.env.VITE_DESIGN_CANDIDATES !== "off" && process.env.VERCEL_ENV !== "production");
// Their headlines use the italic. Fonts are "optional", so without a preload a first visit never shows it.
if (designCandidates) CRITICAL_PRELOAD_FONTS.push("newsreader-latin-wght-italic");

/** Avoid late webfont-swap CLS while preloading core Latin faces in build output. */
function stableWebfontLoading(): Plugin {
  return {
    name: "stable-webfont-loading",
    transform(code, id) {
      if (id.includes("@fontsource") && id.endsWith(".css")) {
        return code.replaceAll("font-display: swap", "font-display: optional");
      }
      return null;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const links = Object.keys(ctx.bundle)
          .sort()
          .filter(name => name.endsWith(".woff2") && CRITICAL_PRELOAD_FONTS.some(prefix => name.includes(prefix)))
          .map(name => `    <link rel="preload" as="font" type="font/woff2" crossorigin href="/${name}" />`)
          .join("\n");
        return links ? html.replace("</head>", `${links}\n  </head>`) : html;
      }
    }
  };
}

/**
 * VITE_SOURCE_SHA is the complete source commit downloaded for this build.
 * Native Git checkouts verify it against HEAD; archives require an explicit SHA.
 * On Vercel, which builds without `.git`, the deployed commit comes from VERCEL_GIT_COMMIT_SHA.
 * Build date is independent of source commit date and is never inferred.
 */
const sourceRoot = findSourceRoot(process.cwd());
const provenance = resolveBuildProvenance({
  envSha: process.env.VITE_SOURCE_SHA,
  platformSha: process.env.VERCEL_GIT_COMMIT_SHA,
  explicitBuildDate: process.env.VITE_BUILD_DATE,
  ...readGitSource(sourceRoot)
});

export default defineConfig({
  plugins: [activeReviewedArtifactGate(), react(), stableWebfontLoading()],
  define: {
    __DO_BUILD_PROVENANCE__: JSON.stringify(provenance),
    // Build-time public boolean only; never expose server secrets or production inference.
    __DO_GEMINI_STAGE2_PREVIEW__: JSON.stringify(
      process.env.VERCEL_ENV === "preview" &&
      process.env.AI_PREVIEW_ENABLED === "on" &&
      process.env.AI_GUIDANCE_ENABLED === "on"
    ),
    // Experimental Strategy Lab concepts (/lab): local and Preview builds only. A production build
    // leaves them out unless the owner sets VITE_STRATEGY_LAB_CONCEPTS=on.
    __DO_STRATEGY_LAB_CONCEPTS__: JSON.stringify(
      process.env.VITE_STRATEGY_LAB_CONCEPTS === "on" ||
      (process.env.VITE_STRATEGY_LAB_CONCEPTS !== "off" && process.env.VERCEL_ENV !== "production")
    ),
    // Design candidates and the design history (/designs), under the same rule.
    __DO_DESIGN_CANDIDATES__: JSON.stringify(designCandidates)
  },
  build: {
    assetsInlineLimit: 0
  },
  server: { port: 5173 }
});
