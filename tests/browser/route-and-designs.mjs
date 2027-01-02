/* global process, document, window, console, localStorage, navigator */
// The route to a decision (/lab/route) and the design candidates (/designs) on a production build: what
// each interaction must change, what no design may change, layout and accessibility.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const require = createRequire(process.env.PLAYWRIGHT_RUNNER ?? import.meta.url);
const { chromium } = require("playwright");
const axePath = require.resolve("axe-core/axe.min.js");
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4186";
const output = process.env.QA_OUTPUT ?? "/tmp/route-and-designs";
await mkdir(output, { recursive: true });
const browser = await chromium.launch(process.env.QA_CHROME ? { executablePath: process.env.QA_CHROME } : { channel: "chrome" });
const results = [];
const ALL_DESIGNS = ["atlas", "stage", "confluence", "voyage", "page", "midnight", "clarity", "channel", "sentence", "night"];
// The page-by-page checks take a while. QA_DESIGNS names some of the designs, so that runs can share them out.
const DESIGNS = process.env.QA_DESIGNS ? process.env.QA_DESIGNS.split(" ") : ALL_DESIGNS;
assert.ok(DESIGNS.every(design => ALL_DESIGNS.includes(design)), "QA_DESIGNS names a design that does not exist");
const PAGES = ["/", "/burden", "/local-context", "/pilot", "/brief", "/data-requests", "/lab/route"];

async function open(path, { width = 1440, theme = "light", permissions = [] } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, colorScheme: theme, reducedMotion: "reduce", acceptDownloads: true, permissions });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on("pageerror", error => page.problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error") page.problems.push(message.text()); });
  page.on("request", request => { if (!request.url().startsWith(base) && !request.url().startsWith("blob:")) page.problems.push(`outside request ${request.url()}`); });
  await go(page, path);
  return page;
}

async function go(page, path) {
  await page.goto(base + path);
  await page.locator("main h1").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function check(name, body) {
  try { results.push({ name, status: "PASS", details: await body() }); }
  catch (error) { results.push({ name, status: "FAIL", error: String(error.stack) }); }
  for (const context of browser.contexts()) await context.close();
  await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
}

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const answer = page => page.locator(".is-route .lab-answer").innerText();
const slider = (page, name) => page.getByRole("slider", { name: `Try an answer: ${name}` });
async function violations(page) {
  await page.addScriptTag({ path: axePath });
  const report = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
  return report.violations.map(item => `${item.id}: ${item.nodes.map(node => node.target.join(" ")).slice(0, 4).join(" | ")}`);
}

await check("route: trying an answer moves the channel, and nothing is recorded", async () => {
  const page = await open("/lab/route");
  assert.match(await answer(page), /^Find out how many people are eligible first\./);
  const figure = page.locator(".lab-channel svg");
  const before = await figure.getAttribute("aria-label");
  assert.match(before, /After People eligible: it could hold at 9\.7% to 31\.2%, at none for certain\./);
  assert.match(before, /Your best guess, 25%, fits all the way\./);
  const staffed = slider(page, "places actually staffed");
  await staffed.focus();
  for (let step = 0; step < 25; step++) await page.keyboard.press("ArrowLeft");
  assert.equal(await staffed.getAttribute("aria-valuetext"), "75%");
  assert.match(await figure.getAttribute("aria-label"), /stops fitting after Places staffed/);
  await page.getByText("Your best guess, 25%, no longer fits.").waitFor();
  assert.match(await answer(page), /^Find out how many people are eligible first\./, "the advice is about the plan, not about the answer being tried");
  const box = await staffed.locator("circle.lab-guess").boundingBox();
  await page.mouse.move(box.x + 9, box.y + 9);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 9, { steps: 5 });
  await page.mouse.up();
  assert.ok(Number.parseFloat(await staffed.getAttribute("aria-valuetext")) > 80, "it can be dragged");
  await page.getByRole("button", { name: "Go back to your best guesses" }).click();
  assert.equal(await figure.getAttribute("aria-label"), before);
  assert.equal(await page.getByText("What you have learned").count(), 0);
  assert.deepEqual(page.problems, []);
});

await check("route: a recorded answer settles its question, changes the advice and is logged", async () => {
  const page = await open("/lab/route");
  const first = page.locator(".lab-stop").first();
  await first.getByRole("button", { name: "I have an answer" }).click();
  await first.getByLabel("Lowest").fill("11000");
  await first.getByLabel("Best", { exact: true }).fill("12000");
  await first.getByLabel("Highest").fill("13000");
  await first.getByRole("button", { name: "Use this answer" }).click();
  await first.getByText("Say where the answer comes from first.").waitFor();
  await first.getByLabel("Where it comes from").selectOption("records");
  await first.getByRole("button", { name: "Use this answer" }).click();
  await page.locator(".lab-stop.is-answered").getByText("Answered").waitFor();
  assert.match(await answer(page), /^Find out how many places can be staffed first\. If your other guesses are right, less than [\d.]+% of the places staffed would break the plan\./);
  assert.match(await page.locator(".lab-log").innerText(), /People eligible: 7,200 to 16,800 became 11,000 to 13,000, from a count from our own records/);
  await go(page, "/brief");
  assert.equal(await page.getByText("11,000").count(), 0, "the Brief does not change");
  assert.deepEqual(page.problems, []);
});

await check("route: numbers in the sentence can be typed over, and an unusable one is refused", async () => {
  const page = await open("/lab/route");
  const share = page.getByRole("textbox", { name: "Share who come forward, percent" });
  await share.fill("60");
  assert.match(await answer(page), /^Change the plan first\. .*too many left without a place\.$/);
  await share.fill("140");
  await page.getByRole("alert").getByText("0 to 100").waitFor();
  await share.press("Enter");
  assert.equal(await share.inputValue(), "60", "it goes back to the last usable number");
  await share.focus();
  await share.press("ArrowDown");
  assert.equal(await share.inputValue(), "59");
  assert.deepEqual(page.problems, []);
});

await check("route: the question is written out for someone else, and copied only on request", async () => {
  const page = await open("/lab/route", { permissions: ["clipboard-read", "clipboard-write"] });
  await page.locator(".lab-stop", { hasText: "What will each person really cost?" }).getByRole("button", { name: "Write the question" }).click();
  const dialog = page.getByRole("dialog");
  const text = await dialog.getByRole("textbox").inputValue();
  assert.match(text, /finance lead/);
  assert.match(text, /do not send names or any information about individual patients/);
  await dialog.getByRole("button", { name: "Copy the question" }).click();
  await dialog.getByText("Copied.").waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text);
  assert.deepEqual(page.problems, []);
});

await check("route: a plan is kept only when asked, opens only when asked, and can be forgotten", async () => {
  const page = await open("/lab/route");
  const stored = () => page.evaluate(() => localStorage.getItem("diagnostic-odyssey.lab-plan.v1"));
  const places = page.getByRole("textbox", { name: "Places", exact: true });
  await places.fill("2500");
  assert.equal(await stored(), null, "editing stores nothing");
  await page.getByRole("button", { name: "Keep this plan on this device" }).click();
  assert.match(await stored(), /"places":2500/);
  await go(page, "/lab/route");
  assert.equal(await places.inputValue(), "3,000", "a kept plan does not open by itself");
  await page.getByRole("button", { name: "Open it" }).click();
  assert.equal(await places.inputValue(), "2,500");
  await page.getByRole("button", { name: "Forget it" }).click();
  assert.equal(await stored(), null);
  await go(page, "/pilot");
  await page.getByRole("button", { name: /Focused Clinic Pilot/ }).first().click();
  await page.getByRole("link", { name: "Route to a decision", exact: true }).click();
  assert.equal(await places.inputValue(), "600");
  await page.getByRole("button", { name: "Keep this plan on this device" }).click();
  await go(page, "/lab/route");
  await page.getByRole("button", { name: "Open it" }).click();
  assert.equal(await places.inputValue(), "600", "an unedited plan keeps its own numbers");
  await page.getByRole("button", { name: "Forget it" }).click();
  await page.evaluate(() => localStorage.setItem("diagnostic-odyssey.lab-plan.v1", '{"version":1,"on":"2026-12-31","state":{"edit":"<b>x</b>"}}'));
  await go(page, "/lab/route");
  assert.equal(await page.getByRole("button", { name: "Open it" }).count(), 0, "a damaged one is ignored");
  assert.deepEqual(page.problems, []);
});

await check("route: the folded tools state their answer and open in place", async () => {
  const page = await open("/lab/route");
  const row = name => page.locator(".lab-row", { hasText: name });
  assert.match(await row("Once it starts").locator("summary").innerText(), /Month 3: review if fewer than 375 or more than 937 people/);
  await row("Once it starts").locator("summary").click();
  await page.getByLabel("People who have come forward").fill("300");
  await page.getByText("75 below the corridor. Review the plan.").waitFor();
  await row("Or change the plan").locator("summary").click();
  await page.getByRole("slider", { name: "Places", exact: true }).focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.getByRole("textbox", { name: "Places", exact: true }).inputValue(), "3,050", "the map and the sentence are one plan");
  await row("Put it in writing").locator("summary").click();
  await page.getByRole("button", { name: "Download the draft" }).waitFor();
  assert.deepEqual(page.problems, []);
});

await check("designs: an ordinary visit is the released site", async () => {
  const page = await open("/");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.design ?? null), null);
  assert.equal(await page.locator(".design-bar").count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("diagnostic-odyssey.design")), null);
  await page.getByRole("heading", { level: 1, name: /What does chronic illness/ }).waitFor();
  await go(page, "/burden");
  // Approved for every design on 1 January 2027, so it does not wait for one to be chosen.
  assert.equal(await page.locator(".ledger-group-title button[aria-expanded=false]").count(), 0, "evidence is in view");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Strategy Lab/ }).click();
  await page.getByRole("heading", { level: 1, name: "Scope a feasible pilot" }).waitFor();
  assert.match(page.url(), /\/pilot$/, "Strategy Lab opens as released");
  assert.deepEqual(page.problems, []);
});

await check("designs: choosing, switching, sharing by link and stopping", async () => {
  const page = await open("/designs");
  await page.getByRole("button", { name: "Use Channel" }).click();
  await page.getByRole("heading", { level: 1, name: "Know what to ask before you spend." }).waitFor();
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Know what to ask before you spend." }).waitFor();
  await page.getByLabel("Design", { exact: true }).selectOption("sentence");
  await page.getByRole("heading", { level: 1, name: "A Long COVID pilot, in one sentence" }).waitFor();
  await page.getByRole("button", { name: "Stop comparing" }).click();
  await page.getByRole("heading", { level: 1, name: /What does chronic illness/ }).waitFor();
  assert.equal(await page.locator(".design-bar").count(), 0);
  await go(page, "/burden?design=clarity");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.design), "clarity");
  await go(page, "/?design=nonsense");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.design), "clarity", "an unknown name changes nothing");
  assert.deepEqual(page.problems, []);
});

await check("designs: every candidate shows its evidence without opening anything", async () => {
  const page = await open("/?design=midnight");
  for (const design of DESIGNS) {
    await go(page, `/burden?design=${design}`);
    assert.equal(await page.locator(".ledger-group-title button[aria-expanded=false]").count(), 0, `${design}: groups are open`);
    assert.ok(await page.locator(".burden-measure-row .measure-value .metric-visual-svg").count() >= 10, `${design}: intervals are drawn in the rows`);
    await go(page, "/local-context");
    assert.equal(await page.locator(".atlas-local-summary-tile").count(), 6, `${design}: six figures lead`);
  }
  assert.deepEqual(page.problems, []);
});

await check("designs: no design changes the Planning Brief that is exported", async () => {
  const exported = {};
  for (const design of ["current", ...DESIGNS]) {
    const page = await open(`/brief?design=${design}`);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export JSON companion/ }).click()]);
    const text = await readFile(await download.path(), "utf8");
    exported[design] = text.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "TIME");
    assert.ok(exported[design].length > 5000);
    await page.context().close();
  }
  for (const design of DESIGNS) assert.equal(exported[design], exported.current, `${design} exports the same Brief`);
});

for (const [design, eyebrow] of [["atlas", /Long COVID · U\.S\. Public-Health Planning/i], ["stage", /Decision intelligence for health-care burden & cost/i]]) {
  await check(`${design}: the November composition over today's page`, async () => {
    const page = await open(`/?design=${design}`);
    const first = page.locator(".atlas-hero-band");
    await first.getByText(eyebrow).waitFor();
    assert.equal(await first.locator("h1").innerText().then(text => text.replace(/\s+/g, " ")), "What does chronic illness really cost us?");
    const look = await first.evaluate(element => {
      const style = selector => window.getComputedStyle(element.querySelector(selector));
      return { align: style(".atlas-hero-header").textAlign, italic: style("h1 em").fontStyle, blue: style("h1 em").color, ink: style("h1").color, assumed: style(".nov-ribbon.is-assumption").strokeDasharray, known: style(".nov-ribbon.is-evidence").strokeDasharray };
    });
    assert.equal(look.align, "center");
    assert.equal(look.italic, "italic");
    assert.notEqual(look.blue, look.ink);
    assert.notEqual(look.assumed, "none", "an assumption is never drawn as solid as evidence");
    assert.equal(look.known, "none");
    const bottom = await first.locator(".atlas-hero-provenance").evaluate(element => element.getBoundingClientRect().bottom);
    assert.ok(bottom <= 900, `the whole composition is on the first screen (${bottom})`);
    await page.getByRole("link", { name: /Read the story/ }).click();
    await page.getByRole("heading", { name: /Money, time, and mental health/ }).waitFor();
    assert.equal(await page.getByRole("button", { name: /What comes next/ }).count(), design === "stage" ? 1 : 0);
    assert.deepEqual(page.problems, []);
  });
}

await check("Confluence: every line is a record that can be read, by button or by pointing", async () => {
  const page = await open("/?design=confluence");
  const reader = page.locator(".dh-reader"), record = page.locator(".dh-reader-record");
  assert.equal(await page.locator(".dh-strand-lines path").count(), 67);
  assert.match(await reader.locator(".dh-reader-kinds").innerText(), /21 national estimates\s+34 West Virginia indicators\s+8 pilot assumptions\s+4 open questions/);
  assert.match(await record.innerText(), /24\.5 hours[\s\S]*mean per person a year\. Half reported 3 hours or less\.[\s\S]*95% CI 12\.8–36\.2[\s\S]*1 of 21/);
  await reader.getByText("A thicker band means more records, not stronger evidence.").waitFor();
  const bottom = await reader.evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(bottom <= 900, `the picture and the record it opens on are on the first screen (${bottom})`);
  await page.getByRole("button", { name: "Next record" }).click();
  assert.match(await record.innerText(), /2 of 21/);
  await page.getByRole("button", { name: "8 pilot assumptions" }).click();
  assert.match(await record.innerText(), /12,000[\s\S]*Potentially eligible[\s\S]*Nothing in the evidence sets it[\s\S]*1 of 8/);
  await page.getByRole("button", { name: "4 open questions" }).click();
  assert.match(await record.innerText(), /Unknown[\s\S]*No measure of lost work has been released here/);
  // Point at the dot where the second national record starts.
  const dot = await page.locator(".dh-strand-starts circle").nth(1).boundingBox();
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await record.getByText("2 of 21").waitFor();
  await record.getByRole("link", { name: "Open the record" }).click();
  await page.locator("#burden-measure-meps24-current-long-covid-population").waitFor();
  assert.deepEqual(page.problems, []);
});

await check("Night voyage: each kind joins at its own stage, and Strategy Lab opens on the route", async () => {
  const page = await open("/?design=voyage");
  const stops = page.locator(".dh-stops a");
  assert.deepEqual((await stops.allInnerTexts()).map(text => text.replace(/\s+/g, " ").trim()), ["Burden 21 national estimates", "Local context 34 West Virginia indicators", "Strategy Lab 8 pilot assumptions", "Data requests 4 open questions", "Planning Brief One page, each kind marked"]);
  const boxes = await stops.evaluateAll(all => all.map(one => { const { left, right, top, bottom } = one.getBoundingClientRect(); return { left, right, top, bottom }; }));
  const bottom = await page.locator(".dh-reader").evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(bottom <= 900, `the route and the record it opens on are on the first screen (${bottom})`);
  for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, "no two labels overlap");
  await stops.nth(2).click();
  await page.getByRole("heading", { level: 1, name: "The route to a decision" }).waitFor();
  assert.deepEqual(page.problems, []);
});

for (const design of ["page", "confluence", "voyage"]) await check(`Marked page (${design}): covering the guesses leaves only what is known, and nothing else moves`, async () => {
  const page = await open(`/?design=${design}`);
  const claims = page.locator(".dh-claim");
  const state = () => claims.evaluateAll(all => all.map(one => ({ height: Math.round(one.getBoundingClientRect().height), shown: window.getComputedStyle(one.querySelector("p > span")).visibility })));
  const before = await state();
  // Reduced motion leaves a transition of a hundredth of a millisecond, and visibility flips when it ends.
  const covered = count => page.waitForFunction(wanted => [...document.querySelectorAll(".dh-claim p > span")].filter(one => window.getComputedStyle(one).visibility === "hidden").length === wanted, count);
  assert.deepEqual(before.map(item => item.shown), ["visible", "visible", "visible", "visible"]);
  await page.getByRole("button", { name: "Only what is known" }).click();
  await page.getByRole("status").getByText("Showing only what is known.").waitFor();
  await covered(2);
  const known = await state();
  assert.deepEqual(known.map(item => item.shown), ["visible", "visible", "hidden", "hidden"]);
  assert.deepEqual(known.map(item => item.height), before.map(item => item.height), "a covered claim keeps its place");
  await page.screenshot({ path: `${output}/${design}-known.png` });
  await page.getByRole("button", { name: "Only what is missing" }).click();
  await page.getByRole("status").getByText("Showing only the open questions.").waitFor();
  await covered(3);
  assert.deepEqual((await state()).map(item => item.shown), ["hidden", "hidden", "hidden", "visible"]);
  assert.match(await claims.nth(3).innerText(), /no reviewed figure[\s\S]*no reviewed evidence/);
  assert.deepEqual(page.problems, []);
});

await check("Strategy Lab in a candidate: the route first, the released controls beside it", async () => {
  const page = await open("/?design=confluence");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Strategy Lab/ }).click();
  await page.getByRole("heading", { level: 1, name: "The route to a decision" }).waitFor();
  const views = page.getByRole("navigation", { name: "Strategy Lab views" });
  await views.getByRole("link", { name: "Scenario controls" }).click();
  await page.getByRole("heading", { level: 1, name: "Scope a feasible pilot" }).waitFor();
  for (const name of ["Route to a decision", "Scenario controls", "Assumptions", "Outputs", "Sensitivity", "Compare", "Saved scenarios"]) assert.equal(await views.getByRole("link", { name, exact: true }).count(), 1, name);
  assert.deepEqual(page.problems, []);
});

await check("route: the same plan as ordinary scenario controls", async () => {
  const page = await open("/lab/route");
  await page.getByRole("button", { name: "Scenario controls" }).click();
  const totals = page.locator(".lab-controls-totals");
  assert.match(await totals.innerText(), /Served\s+3,000\s+Left without a place\s+0\s+Total cost\s+\$1,200,000\s+Cost per person served\s+\$400/);
  const share = page.getByRole("slider", { name: "Share who come forward, slider" });
  await share.focus();
  for (let step = 0; step < 10; step++) await page.keyboard.press("ArrowRight");
  assert.equal(await share.getAttribute("aria-valuetext"), "35%");
  assert.match(await totals.innerText(), /Left without a place\s+1,200/);
  await page.getByText(/^Change the plan first\./).waitFor();
  await page.getByRole("button", { name: "High-Demand Stress Test" }).click();
  assert.equal(await page.getByRole("button", { name: "High-Demand Stress Test" }).getAttribute("aria-pressed"), "true");
  await page.getByRole("textbox", { name: "Places", exact: true }).fill("20000");
  assert.equal(await page.getByRole("slider", { name: "Places, slider" }).inputValue(), "20000", "a number beyond the slider moves its end out");
  await page.getByRole("button", { name: "A sentence" }).click();
  assert.equal(await page.getByRole("textbox", { name: "Places", exact: true }).inputValue(), "20,000", "both are one plan");
  assert.deepEqual(page.problems, []);
});

await check("route: why this order says what is exact, what is a rule of thumb and how steady it is", async () => {
  const page = await open("/lab/route");
  await page.locator(".lab-stop", { hasText: "How many people are eligible?" }).getByText("That limit stands whatever the other answers are.").waitFor();
  await page.locator(".lab-stop", { hasText: "How many of the planned places" }).getByText(/^That limit moves with the other answers\./).waitFor();
  const row = page.locator(".lab-row", { hasText: "Why this order" });
  await row.locator("summary").click();
  await row.locator("tbody tr").first().waitFor();
  assert.equal(await row.locator("tbody tr").count(), 3);
  assert.match(await row.locator("tbody tr").first().innerText(), /People eligible[\s\S]*More than about 15,000[\s\S]*The same limit[\s\S]*24\.\d of 25 points/);
  await row.getByText(/Exact:/).waitFor();
  await row.getByText(/A rule of thumb:/).waitFor();
  await row.getByText(/small changes to your ranges/).waitFor();
  await page.screenshot({ path: `${output}/why.png`, fullPage: true });
  assert.deepEqual(page.problems, []);
});

await check("Channel: the first screen is a working plan", async () => {
  const page = await open("/?design=channel");
  await page.getByText(/With these answers, the plan holds while.*The best guess, 25%, fits\./).waitFor();
  const people = slider(page, "people eligible");
  await people.focus();
  await page.keyboard.press("End");
  assert.equal(await people.getAttribute("aria-valuetext"), "16,800");
  await page.getByText("The best guess, 25%, no longer fits.").waitFor();
  const bottom = await page.locator(".dh-live").evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(bottom <= 900, `the whole tool is on the first screen (${bottom})`);
  await page.getByRole("link", { name: "Try it with your plan" }).click();
  await page.getByRole("heading", { level: 1, name: "The route to a decision" }).waitFor();
  assert.deepEqual(page.problems, []);
});

await check("Plain sentence: the numbers can be typed over, and it says when the plan stops working", async () => {
  const page = await open("/?design=sentence");
  await page.getByRole("textbox", { name: "Share who come forward, percent" }).fill("40");
  await page.getByText("This plan breaks: too many left without a place. It needs 12.5% to 31.2% of eligible people to come forward.").waitFor();
  await page.getByRole("textbox", { name: "Places", exact: true }).fill("5000");
  await page.getByText(/^This plan breaks: over budget\./).waitFor();
  await page.getByRole("textbox", { name: "Share who come forward, percent" }).fill("30");
  await page.getByText(/^If your other guesses are right, this plan holds while .* Find out .* first: /).waitFor();
  await page.getByRole("link", { name: "See what to ask, and why" }).click();
  assert.equal(await page.getByRole("textbox", { name: "Places", exact: true }).inputValue(), "5,000", "the plan goes along");
  assert.deepEqual(page.problems, []);
});

for (const width of [320, 390, 768, 1440]) {
  await check(`every page fits in every design at ${width}`, async () => {
    const page = await open("/", { width });
    for (const design of DESIGNS) for (const path of [...PAGES, "/designs"]) {
      await go(page, `${path}?design=${design}`);
      const over = await overflow(page);
      assert.ok(over <= 1, `${design} ${path} overflows by ${over}px`);
      assert.equal(await page.locator(".dh [style], .lab-page [style], .designs-page [style]").count(), 0);
    }
    assert.deepEqual(page.problems, []);
  });
}

for (const design of DESIGNS) for (const theme of ["light", "dark"]) for (const width of [390, 1440]) {
  await check(`WCAG A and AA: ${design} ${theme} ${width}`, async () => {
    const page = await open(`/?design=${design}`, { width, theme });
    const found = [];
    for (const path of PAGES) { await go(page, path); found.push(...(await violations(page)).map(item => `${path} ${item}`)); }
    assert.deepEqual(found, []);
  });
}
await check("WCAG A and AA: the comparison page and the route in the released design", async () => {
  const found = [];
  for (const theme of ["light", "dark"]) for (const path of ["/designs", "/lab/route"]) {
    const page = await open(path, { theme });
    found.push(...(await violations(page)).map(item => `${theme} ${path} ${item}`));
    await page.context().close();
  }
  assert.deepEqual(found, []);
});

await browser.close();
const failed = results.filter(result => result.status === "FAIL");
console.log(JSON.stringify(results.map(({ name, status, error }) => ({ name, status, ...(error ? { error: error.slice(0, 900) } : {}) })), null, 1));
console.log(`checks=${results.length} fail=${failed.length}`);
if (failed.length > 0) process.exitCode = 1;
