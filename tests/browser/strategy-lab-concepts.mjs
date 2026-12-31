/* global process, document, window, console */
// Experimental Strategy Lab concepts (/lab) on a production build: layout, accessibility, the
// interactions each concept depends on, and the boundary with the Planning Brief.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const require = createRequire(process.env.PLAYWRIGHT_RUNNER ?? import.meta.url);
const { chromium } = require("playwright");
const axePath = require.resolve("axe-core/axe.min.js");
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4186";
const output = process.env.QA_OUTPUT ?? "/tmp/strategy-lab-concepts";
await mkdir(output, { recursive: true });
const browser = await chromium.launch(process.env.QA_CHROME ? { executablePath: process.env.QA_CHROME } : { channel: "chrome" });
const results = [];
const ROUTES = ["/lab", "/lab/limits", "/lab/first-question", "/lab/calendar", "/lab/challenge", "/lab/learning", "/lab/commitment"];

async function open(path, { width = 1440, theme = "light" } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, colorScheme: theme, reducedMotion: "reduce", acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on("pageerror", error => page.problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error") page.problems.push(message.text()); });
  page.on("request", request => { if (!request.url().startsWith(base) && !request.url().startsWith("blob:")) page.problems.push(`outside request ${request.url()}`); });
  await page.goto(base + path);
  await page.locator("main h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function check(name, body) {
  try { results.push({ name, status: "PASS", details: await body() }); }
  catch (error) { results.push({ name, status: "FAIL", error: String(error.stack) }); }
  for (const context of browser.contexts()) await context.close();
  await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
}

const bar = (page, name) => page.getByRole("navigation", { name: "Strategy Lab concepts" }).getByRole("link", { name, exact: true }).click();
const heading = (page, name) => page.getByRole("heading", { level: 1, name }).waitFor();
const answer = page => page.locator(".lab-answer").innerText();

for (const width of [320, 390, 768, 1440]) for (const theme of ["light", "dark"]) {
  await check(`every concept fits ${width} ${theme}`, async () => {
    const page = await open("/lab", { width, theme });
    for (const route of ROUTES) {
      await page.goto(base + route);
      await page.locator("main h1").waitFor();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 1, `${route} overflows by ${over}px`);
      assert.equal(await page.locator(".lab-page [style]").count(), 0, `${route} uses no inline style`);
      const small = await page.locator(".lab-page button, .lab-page input:not([type=radio]), .lab-page .lab-choice label").evaluateAll(items =>
        items.filter(item => item.offsetParent !== null && item.closest(".lab-field-input, .lab-choice, button") && (item.closest(".lab-field-input") ?? item).getBoundingClientRect().height < 40).map(item => item.outerHTML.slice(0, 90)));
      assert.deepEqual(small, [], `${route} has targets under 40px`);
      if (width < 981) {
        const current = await page.locator(".stage-views .is-current").boundingBox();
        assert.ok(current.x >= 0 && current.x < width, `${route}: the current question is visible in the bar`);
      }
      await page.screenshot({ path: `${output}/${route.slice(1).replace("/", "-")}-${width}-${theme}.png`, fullPage: true });
    }
    assert.deepEqual(page.problems, []);
  });
}

for (const width of [390, 1440]) for (const theme of ["light", "dark"]) {
  await check(`WCAG A and AA ${width} ${theme}`, async () => {
    const page = await open("/lab", { width, theme });
    const incomplete = {};
    for (const route of [...ROUTES, "/pilot"]) {
      await page.goto(base + route);
      await page.locator("main h1").waitFor();
      if (route === "/lab/limits") await page.getByRole("button", { name: "Change the plan" }).click();
      await page.addScriptTag({ path: axePath });
      const report = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
      assert.deepEqual(report.violations.map(item => `${route} ${item.id}: ${item.nodes.map(node => node.target.join(" ")).slice(0, 4).join(" | ")}`), []);
      incomplete[route] = report.incomplete.map(item => `${item.id} (${item.nodes.length})`);
    }
    return incomplete;
  });
}

await check("the overview answers move with the plan, and nothing outside the lab does", async () => {
  const page = await open("/brief");
  await page.locator("#brief-national-burden h2").waitFor();
  const brief = async () => (await page.locator("main").innerText()).replace(/\s+/g, " ");
  const before = await brief();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Strategy Lab/ }).click();
  await page.getByRole("link", { name: "Before you commit", exact: true }).click();
  await heading(page, "Before you commit");
  const first = page.locator(".lab-questions li").first();
  assert.match(await first.innerText(), /fewer than 12\.5% or more than 31\.3%/);
  await page.getByLabel("Places", { exact: true }).fill("2000");
  await first.getByText(/more than 20\.8%/).waitFor();
  assert.match(await page.locator(".lab-source").innerText(), /still uses the scenario applied in Strategy Lab/);
  // An unusable number is refused in place and the last good one stays in force.
  await page.getByLabel("Places", { exact: true }).fill("lots");
  assert.match(await page.locator(".lab-field-error").innerText(), /Enter a number from 0/);
  assert.match(await first.innerText(), /20\.8%/);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Planning Brief/ }).click();
  // Navigation finishes asynchronously; wait for the Brief itself, not just for a heading.
  await page.locator("#brief-national-burden h2").waitFor();
  assert.equal(await brief(), before, "the Brief is untouched by lab edits");
  await page.goBack();
  await heading(page, "Before you commit");
  assert.equal(await page.getByLabel("Places", { exact: true }).inputValue(), "2000", "the lab remembers its plan within the tab");
  assert.deepEqual(await page.evaluate(() => [Object.keys(window.localStorage).filter(key => /lab/i.test(key)), Object.keys(window.sessionStorage).filter(key => /lab/i.test(key))]), [[], []]);
  assert.deepEqual(page.problems, []);
});

await check("limits: the map works by keyboard and by dragging", async () => {
  const page = await open("/lab/limits");
  const places = page.getByRole("slider", { name: "Places" });
  await places.focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await places.getAttribute("aria-valuetext"), "3,050 places");
  assert.match(await page.locator(".lab-plan-line").innerText(), /3,050 places/);
  const low = page.getByRole("slider", { name: /^Lowest: share who come forward/ });
  await low.scrollIntoViewIfNeeded();
  const box = await low.locator(".lab-grip").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const text = await low.getAttribute("aria-valuetext");
  assert.ok(Number.parseFloat(text) >= 13, `dragged to ${text}`);
  const row = page.getByRole("row", { name: /Share who come forward/ });
  assert.match(await row.innerText(), /breaks at the high end/);
  for (const unknown of ["People eligible", "Places actually staffed", "Cost per person"]) {
    await page.locator(".lab-choice label", { hasText: unknown }).click();
    assert.match(await answer(page), /^It stops working if|^Nothing on this scale/);
  }
  return { low: text };
});

await check("find out first: the order is explained and a question becomes a data request", async () => {
  const page = await open("/lab/first-question");
  const values = await page.locator(".lab-stair-value").allInnerTexts();
  const numbers = values.map(value => (value === "Settled" ? 0 : Number.parseInt(value, 10)));
  assert.deepEqual(numbers, [...numbers].sort((a, b) => b - a), values.join(", "));
  await page.getByRole("button", { name: "Create a data request" }).first().click();
  await page.getByRole("link", { name: "See the data request" }).click();
  await heading(page, /.+/);
  await page.getByText(/What share of the eligible population can the pilot realistically/).first().waitFor();
  await page.goBack();
  await heading(page, "What should we find out first?");
  await page.locator(".lab-choice label", { hasText: "the one serving most people" }).click();
  await page.getByLabel("Focused Clinic Pilot: places").fill("2500");
  assert.deepEqual(page.problems, []);
  return values;
});

await check("calendar: a yearly total that fits still leaves a line, and it can be cleared", async () => {
  const page = await open("/lab/calendar");
  assert.match(await answer(page), /^Yes\. The line reaches 374 people by month 3/);
  assert.match(await page.locator(".lab-compare").innerText(), /Everyone fits\.[\s\S]*374 never start/);
  const month = page.getByRole("slider", { name: "Places in month 1", exact: true });
  await month.focus();
  await page.keyboard.press("PageUp");
  assert.match(await answer(page), /^Yes\. The line reaches \d+ people/);
  assert.equal(await page.getByText("Set by hand").count(), 1);
  await page.getByRole("button", { name: "Add them to the calendar" }).click();
  assert.match(await answer(page), /clears by the end/);
  await page.locator(".lab-choice label", { hasText: "Full from day one" }).click();
  assert.equal(await answer(page), "No. Every month has room for everyone who comes forward.");
  await page.getByText("Month by month as a table").click();
  assert.equal(await page.locator("#lab-calendar-table tbody tr").count(), 12);
});

await check("challenge: rounds, resting point, commitment, and what goes stale when the plan changes", async () => {
  const page = await open("/lab/challenge");
  assert.equal(await answer(page), "One thing going wrong is enough.");
  let rounds = 0;
  while (await page.locator(".lab-reply").count()) {
    rounds += 1;
    assert.ok(rounds < 12);
    await page.locator(".lab-reply", { hasText: "Find out before you start" }).click();
    await page.waitForFunction(() => document.activeElement?.id === "challenge-round");
  }
  assert.match(await page.locator(".lab-arena").innerText(), /Now it takes two things at once/);
  assert.equal(await page.locator(".lab-log li").count(), rounds);
  await page.getByRole("button", { name: "Keep these decisions" }).click();
  await page.getByRole("link", { name: "See it in the commitment" }).click();
  await heading(page, "What exactly are we agreeing to?");
  const term = name => page.locator(".lab-terms > div", { has: page.locator("dt", { hasText: name }) });
  assert.match(await term("We start only if").innerText(), /We have confirmed that at least 12\.5%/);
  assert.match(await term("What we know").innerText(), /95% CI[\s\S]*not the number eligible here/);
  await page.getByRole("button", { name: "Change the plan" }).click();
  await page.getByRole("dialog").getByLabel("Places", { exact: true }).fill("3900");
  await page.keyboard.press("Escape");
  await page.getByText(/plan has changed since you challenged it/).waitFor();
  assert.match(await term("We start only if").innerText(), /No conditions set/);
  assert.deepEqual(page.problems, []);
  return { rounds };
});

await check("learning: people, sites and today's share all move the blur", async () => {
  const page = await open("/lab/learning");
  assert.match(await answer(page), /^Only a rise of 13 points or more/);
  await page.getByLabel("Sites with the program").fill("12");
  assert.match(await answer(page), /^Only a rise of 9 points or more/);
  await page.getByLabel("Sites with the program").fill("1");
  assert.match(await answer(page), /one site per group/);
  await page.getByLabel("Sites with the program").fill("6");
  const people = page.getByRole("slider", { name: "People in the pilot" });
  await people.focus();
  await page.keyboard.press("Home");
  assert.match(await answer(page), /^Very little/);
  await page.getByRole("button", { name: "Go back to the plan" }).click();
  assert.match(await answer(page), /With 3,000 people/);
  assert.deepEqual(page.problems, []);
});

await check("commitment: check-in, downloads, and the one deliberate way into Strategy Lab and the Brief", async () => {
  const page = await open("/lab/commitment");
  await page.getByLabel("People who have come forward").fill("300");
  await page.getByText("Below the corridor by 75. Stop and rethink.").waitFor();
  await page.getByLabel("People who have come forward").fill("800");
  await page.getByText("Inside the corridor. Keep going.").waitFor();
  await page.locator(".lab-choice label", { hasText: "do not start yet" }).click();
  const save = async name => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]);
    const path = `${output}/${download.suggestedFilename()}`;
    await download.saveAs(path);
    return readFile(path, "utf8");
  };
  const markdown = await save("Download the draft");
  assert.match(markdown, /^# Pilot commitment \(draft\)/);
  assert.match(markdown, /\*\*Decision:\*\* Do not start yet/);
  assert.match(markdown, /not part of the Planning Brief/);
  const json = JSON.parse(await save("Download as JSON"));
  assert.equal(json.kind, "planning_assumptions_not_evidence");

  await page.getByRole("button", { name: "Change the plan" }).click();
  await page.getByRole("dialog").getByLabel("Places", { exact: true }).fill("3400");
  await page.getByRole("dialog").getByRole("button", { name: "Use this plan in Strategy Lab" }).click();
  await page.keyboard.press("Escape");
  await bar(page, "Strategy Lab");
  await heading(page, "Scope a feasible pilot");
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "3400");
  assert.equal(await page.locator("#pilot-reach").inputValue(), "25");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Planning Brief/ }).click();
  await page.getByText(/3,400/).first().waitFor();
  assert.deepEqual(page.problems, []);
});

await browser.close();
const failed = results.filter(item => item.status === "FAIL");
console.log(JSON.stringify(results.map(({ name, status, error }) => ({ name, status, error: error?.split("\n").slice(0, 3).join(" ") })), null, 1));
process.exit(failed.length ? 1 : 0);
