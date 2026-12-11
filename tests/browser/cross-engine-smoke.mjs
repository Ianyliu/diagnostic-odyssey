/* global process, console, document */
// Opt-in smoke coverage for non-Chromium engines (every other suite runs Chrome only).
//   QA_ENGINE=firefox|webkit|chromium (default firefox), QA_BASE_URL, QA_OUTPUT, PLAYWRIGHT_RUNNER.
// Every route must render its heading without page or console errors or horizontal overflow at phone and
// desktop widths in light and dark, and the Strategy Lab -> Brief JSON -> boardroom path must work.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir, readFile, writeFile} from "node:fs/promises";

const require = createRequire(process.env.PLAYWRIGHT_RUNNER ?? import.meta.url);
const playwright = require("playwright");
const engine = process.env.QA_ENGINE ?? "firefox";
const browserType = playwright[engine];
if (!browserType) throw new Error(`Unknown QA_ENGINE ${engine}`);
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4186";
const output = process.env.QA_OUTPUT ?? `/tmp/cross-engine-smoke-${engine}`;
await mkdir(output, {recursive: true});
const results = [];
const ROUTES = ["/", "/burden", "/burden/medical", "/local-context", "/map", "/pilot", "/evidence", "/synthesis", "/data-requests", "/brief", "/brief/present"];
const HEADING = "main h1, .boardroom-slide h1";

async function check(name, body) {
  try { results.push({name, status: "PASS", details: await body()}); }
  catch (error) { results.push({name, status: "FAIL", error: String(error?.stack ?? error)}); }
}

/** Run `body` with a fresh browser and page. Some headless hosts kill long-lived browser processes, so each
 * page gets its own short-lived browser, and only a closed browser is retried (once). Assertion failures are
 * never retried. */
async function withPage(path, width, theme, body) {
  const attempt = async () => {
    const browser = await browserType.launch({headless: true});
    try {
      const context = await browser.newContext({viewport: {width, height: 900}, colorScheme: theme, reducedMotion: "reduce", acceptDownloads: true});
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on("pageerror", error => errors.push(String(error)));
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      await page.goto(base + path);
      await page.locator(HEADING).first().waitFor();
      return await body(page, errors);
    } finally {
      await browser.close().catch(() => {});
    }
  };
  try { return await attempt(); }
  catch (error) {
    if (!/has been closed|Target crashed|browser has disconnected|Failed to launch the browser process/i.test(String(error))) throw error;
    return await attempt();
  }
}

for (const width of [390, 1440]) for (const theme of ["light", "dark"]) {
  await check(`${engine} ${width}px ${theme}: every route renders without errors or overflow`, async () => {
    const seen = {};
    for (const path of ROUTES) {
      seen[path] = await withPage(path, width, theme, async (page, errors) => {
        const layout = await page.evaluate(() => ({scroll: document.documentElement.scrollWidth, width: document.documentElement.clientWidth}));
        assert.ok(layout.scroll <= layout.width + 1, `${path}: horizontal overflow ${JSON.stringify(layout)}`);
        assert.deepEqual(errors, [], `${path}: console or page errors`);
        if (width === 390 && theme === "light") {
          await page.screenshot({path: `${output}/${path === "/" ? "home" : path.slice(1).replaceAll("/", "-")}-${width}.png`});
        }
        return (await page.locator(HEADING).first().textContent())?.trim();
      });
    }
    return seen;
  });
}

await check(`${engine}: Strategy Lab to Brief JSON and the boardroom deck work`, () => withPage("/pilot", 1440, "light", async (page, errors) => {
  await page.locator("#pilot-capacity").fill("2500");
  await page.goto(`${base}/brief`);
  await page.locator(".planning-brief-page").waitFor();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", {name: "Export JSON companion", exact: true}).click();
  await (await pending).saveAs(`${output}/brief.json`);
  const brief = JSON.parse(await readFile(`${output}/brief.json`, "utf8"));
  assert.equal(brief.burden_findings.length, 21);
  await page.getByRole("link", {name: "Present", exact: true}).click();
  await page.locator(".boardroom-slide h1").waitFor();
  assert.match(await page.locator(".boardroom-slide").getAttribute("aria-label") ?? "", /^Slide 1 of /);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => /^Slide 2 of /.test(document.querySelector(".boardroom-slide")?.getAttribute("aria-label") ?? ""));
  // Present enters full screen where the browser allows it. Firefox then keeps the first Esc for itself to
  // leave full screen (the deck's help says so), and the second Esc leaves the deck.
  if (await page.evaluate(() => Boolean(document.fullscreenElement))) {
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.fullscreenElement);
  }
  if (await page.locator(".boardroom-slide").count()) await page.keyboard.press("Escape");
  await page.locator(".planning-brief-page").waitFor();
  assert.deepEqual(errors, []);
  return {burdenFindings: brief.burden_findings.length};
}));

await writeFile(`${output}/results.json`, JSON.stringify({engine, results}, null, 2));
console.log(JSON.stringify({engine, results: results.map(({name, status, error}) => ({name, status, error: error?.split("\n").slice(0, 3).join(" | ")}))}, null, 2));
if (results.some(result => result.status !== "PASS")) process.exitCode = 1;
