/* global process, console, document, axe, URL */
// Boardroom mode against the production build: open from the Brief, run every slide by keyboard,
// check reflow, inline styles and axe at three sizes in both themes, and return focus on Esc.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";

// Use the existing isolated Playwright/axe runner; no production dependency.
const require = createRequire(process.env.PLAYWRIGHT_RUNNER ?? import.meta.url);
const { chromium } = require("playwright");
const axeCore = require("axe-core");
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4187";
const output = process.env.QA_OUTPUT ?? "/tmp/boardroom-qa";
await mkdir(output, { recursive: true });

// QA_CHROME=bundled uses Playwright's own Chromium (local runs); otherwise the installed Chrome.
const launchOptions = process.env.QA_CHROME === "bundled"
  ? { headless: true, args: ["--disable-dev-shm-usage", "--disable-gpu"] }
  : process.env.QA_CHROME ? { executablePath: process.env.QA_CHROME, headless: true } : { channel: "chrome", headless: true };
const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 390, height: 844 }
];
const THEMES = ["light", "dark"];
const WCAG = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } };
const results = [];

async function scan(page, label) {
  await page.addScriptTag({ content: axeCore.source });
  const report = await page.evaluate(options => axe.run(document, options), WCAG);
  await writeFile(`${output}/axe-${label}.json`, JSON.stringify(report, null, 2));
  assert.deepEqual(report.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(" ")).join(", ")}`), [], label);
}

async function layout(page, label) {
  const state = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    inlineStyles: document.querySelectorAll(".boardroom [style]").length,
    chrome: document.querySelectorAll("nav[aria-label='Primary navigation'], .app-header, header.site-header").length
  }));
  assert.ok(state.overflow <= 0, `${label}: horizontal overflow ${state.overflow}px`);
  assert.equal(state.inlineStyles, 0, `${label}: inline style attributes`);
  assert.equal(state.chrome, 0, `${label}: application chrome is visible`);
}

const slideLabel = page => page.locator(".boardroom-slide").getAttribute("aria-label");

const browser = await chromium.launch(launchOptions);
try {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      const label = `${viewport.width}x${viewport.height}-${theme}`;
      const context = await browser.newContext({ viewport, colorScheme: theme, reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });

      await page.goto(`${base}/brief`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { level: 1, name: /pilot planning brief/ }).waitFor();
      await page.getByRole("link", { name: "Present", exact: true }).click();
      await page.locator(".boardroom-slide h1").waitFor();
      assert.equal(new URL(page.url()).pathname, "/brief/present");
      assert.equal(await page.title(), "Present · Planning Brief | Diagnostic Odyssey");

      const total = Number((await page.locator(".boardroom-position").textContent()).split("/")[1]);
      assert.ok(total >= 11, `${label}: deck has ${total} slides`);
      const titles = [];
      for (let index = 1; index <= total; index++) {
        const aria = await slideLabel(page);
        assert.match(aria, new RegExp(`^Slide ${index} of ${total}: `), label);
        titles.push(aria);
        assert.equal(await page.evaluate(() => document.activeElement?.tagName), "H1", `${label}: focus on slide ${index}`);
        await layout(page, `${label} slide ${index}`);
        if (index === 1) await scan(page, `${label}-title`);
        await page.keyboard.press("PageDown");
      }
      // No wrap-around at either end.
      assert.match(await slideLabel(page), new RegExp(`^Slide ${total} of ${total}: Sources and provenance`));
      await page.keyboard.press("Home");
      assert.match(await slideLabel(page), /^Slide 1 of /);
      await page.keyboard.press("PageUp");
      assert.match(await slideLabel(page), /^Slide 1 of /);
      await page.keyboard.press("End");
      assert.match(await slideLabel(page), new RegExp(`^Slide ${total} of `));
      await page.keyboard.press("ArrowLeft");
      assert.match(await slideLabel(page), new RegExp(`^Slide ${total - 1} of `));

      // A figure slide keeps its interval and boundary, with the lens off and on.
      await page.keyboard.press("Home");
      for (let step = 0; step < 3; step++) await page.keyboard.press("ArrowRight");
      assert.match(await slideLabel(page), /Total national all-cause spending/);
      assert.match(await page.locator(".boardroom-interval").textContent(), /CI/);
      assert.match(await page.locator(".boardroom-boundary").textContent(), /not spending attributable to Long COVID/);
      await page.keyboard.press("u");
      assert.match(await page.locator(".boardroom-interval").textContent(), /point estimate/);
      await page.keyboard.press("u");

      // Overlays: Esc closes the panel, not the deck; both pass axe.
      await page.keyboard.press("Shift+?");
      await page.locator(".boardroom-keys").waitFor();
      await scan(page, `${label}-help`);
      await page.keyboard.press("Escape");
      await page.keyboard.press("g");
      await page.locator(".boardroom-overview").waitFor();
      await scan(page, `${label}-overview`);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(new URL(page.url()).pathname, "/brief/present");

      await page.screenshot({ path: `${output}/${label}.png` });
      await page.keyboard.press("Escape");
      await page.locator(".planning-brief-page").waitFor();
      assert.equal(new URL(page.url()).pathname, "/brief");
      assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Present", `${label}: focus returns to Present`);
      // Leaving replaces the deck's history entry, so browser Back returns to the Brief it was opened from.
      await page.goBack();
      await page.waitForURL(url => url.pathname === "/brief");
      await page.locator(".planning-brief-page").waitFor();
      assert.equal(await page.locator(".boardroom-slide").count(), 0, `${label}: Back after leaving must not reopen the deck`);
      await page.goto(`${base}/brief/present#%E0%A4%A`);
      await page.locator(".boardroom-slide h1").waitFor();
      assert.match(await slideLabel(page), /^Slide 1 of /, `${label}: malformed slide link falls back to the first slide`);
      assert.deepEqual(errors, [], `${label}: console errors`);
      results.push({ label, total, titles });
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(`${output}/results.json`, JSON.stringify({ base, results }, null, 2) + "\n");
}
console.log(`boardroom QA passed for ${results.length} viewport/theme combinations`);
