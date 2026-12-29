/* global process */
// Render the brand images in apps/web/public from their HTML and SVG sources. Run by hand after changing one:
//   PLAYWRIGHT_RUNNER=/path/to/package.json node scripts/brand/render.mjs
// The PNGs are committed, so a normal build needs no browser. QA_CHROME may name another Chromium executable.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

if (!process.env.PLAYWRIGHT_RUNNER) throw new Error("Set PLAYWRIGHT_RUNNER to a package.json that has Playwright (see docs/testing.md).");
const { chromium } = createRequire(process.env.PLAYWRIGHT_RUNNER)("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, "../../apps/web/public");
const IMAGES = [
  { source: join(here, "share-image.html"), output: "og-image.png", width: 1200, height: 630 },
  { source: join(here, "lockup.html"), output: "diagnostic-odyssey-horizontal.png", width: 760, height: 144 },
  { source: join(publicDir, "diagnostic-odyssey-mark.svg"), output: "diagnostic-odyssey-icon.png", width: 192, height: 192, transparent: true }
];

const browser = await chromium.launch(process.env.QA_CHROME ? { executablePath: process.env.QA_CHROME } : {});
try {
  for (const image of IMAGES) {
    const page = await browser.newPage({ viewport: { width: image.width, height: image.height } });
    await page.goto(pathToFileURL(image.source).href);
    if (image.source.endsWith(".html")) await page.evaluate(() => globalThis.document.fonts.ready);
    await page.screenshot({ path: join(publicDir, image.output), omitBackground: Boolean(image.transparent) });
    await page.close();
    process.stdout.write(`${image.output} ${image.width}x${image.height}\n`);
  }
} finally {
  await browser.close();
}
