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

const field = (scope, name) => scope.getByRole("textbox", { name, exact: true });
const pick = (page, text) => page.locator(".lab-choice label", { hasText: text }).click();

await check("the overview answers move with the plan, and nothing outside the lab does", async () => {
  const page = await open("/brief");
  await page.locator("#brief-national-burden h2").waitFor();
  const brief = async () => (await page.locator("main").innerText()).replace(/\s+/g, " ");
  const before = await brief();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Strategy Lab/ }).click();
  await page.getByRole("link", { name: "Route to a decision", exact: true }).click();
  await heading(page, "The route to a decision");
  await page.getByRole("link", { name: "The six experiments this page grew out of" }).click();
  await heading(page, "Before you commit");
  const limits = page.locator(".lab-home-map .lab-answer");
  assert.match(await limits.innerText(), /fewer than 12\.5% or more than 31\.3%/);
  assert.match(await page.locator(".lab-home aside .lab-examples").innerText(), /Still example numbers: the promise, the ranges, the timing and how running cost splits/);
  assert.match(await page.locator(".lab-home-map .lab-lead").innerText(), /^Your best guess keeps the promise, but it is broken in \d+ of every 100 combinations inside your ranges\. That is a count, not a chance\.$/);
  await field(page, "Places").fill("2000");
  await limits.getByText(/more than 20\.8%/).waitFor();
  assert.equal(await field(page, "Running cost").inputValue(), "250000", "part of running cost moves with places");
  assert.match(await page.locator(".lab-home aside .lab-source").innerText(), /still uses the scenario applied in Strategy Lab/);
  // An unusable number is refused in place and the last good one stays in force.
  await field(page, "Places").fill("lots");
  assert.match(await page.locator(".lab-field-error").innerText(), /Enter a number from 0 to [\d,]+\. Still using 2,000\./);
  assert.match(await limits.innerText(), /20\.8%/);
  // The other answers follow the same plan.
  const waiting = page.locator(".lab-questions li", { hasText: "Will people have to wait?" });
  assert.match(await waiting.innerText(), /1,000 people still waiting/);
  // Examples are kept one at a time.
  const keeps = page.locator(".lab-home aside").getByRole("button", { name: /^Keep the example for/ });
  // The less common inputs are folded away until they are wanted.
  assert.equal(await page.locator(".lab-home aside").getByLabel("Places are").isVisible(), false);
  for (const fold of await page.locator(".lab-home aside .lab-fold summary").all()) await fold.click();
  assert.equal(await keeps.count(), 8);
  while (await keeps.count()) await keeps.first().click();
  assert.equal(await page.locator(".lab-home aside .lab-examples").count(), 0);
  // How places open is part of the plan, and every answer follows it.
  await page.locator(".lab-home aside").getByLabel("Places are").selectOption("late-opening");
  await waiting.getByText(/1,500 people still waiting/).waitFor();
  await page.locator(".lab-home aside").getByLabel("Places are").selectOption("even");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Planning Brief/ }).click();
  // Navigation finishes asynchronously; wait for the Brief itself, not just for a heading.
  await page.locator("#brief-national-burden h2").waitFor();
  assert.equal(await brief(), before, "the Brief is untouched by lab edits");
  await page.goBack();
  await heading(page, "Before you commit");
  assert.equal(await field(page, "Places").inputValue(), "2000", "the lab remembers its plan within the tab");
  assert.deepEqual(await page.evaluate(() => [Object.keys(window.localStorage).filter(key => /lab/i.test(key)), Object.keys(window.sessionStorage).filter(key => /lab/i.test(key))]), [[], []]);
  assert.deepEqual(page.problems, []);
});

await check("a phone gets the plan above the answers", async () => {
  const page = await open("/lab", { width: 390 });
  assert.equal(await page.locator(".lab-home aside").isVisible(), false);
  await page.getByRole("button", { name: "Change the plan" }).click();
  await field(page.getByRole("dialog"), "Places").fill("2000");
  await page.keyboard.press("Escape");
  assert.match(await page.locator(".lab-home-map .lab-answer").innerText(), /more than 20\.8%/);
});

await check("limits: the map works by keyboard and by dragging", async () => {
  const page = await open("/lab/limits");
  const places = page.getByRole("slider", { name: "Places" });
  await places.focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await places.getAttribute("aria-valuetext"), "3,050 places");
  assert.match(await page.locator(".lab-plan-line").innerText(), /3,050 places over 12 months, all open from day one\. \$302,500 to run/);
  const low = page.getByRole("slider", { name: /^Lowest: share who come forward/ });
  await low.scrollIntoViewIfNeeded();
  const box = await low.locator(".lab-grip").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const text = await low.getAttribute("aria-valuetext");
  assert.ok(Number.parseFloat(text) >= 13, `dragged to ${text}`);
  assert.match(await page.getByRole("row", { name: /Share who come forward/ }).innerText(), /breaks at the high end/);
  for (const unknown of ["People eligible", "Places actually staffed", "Cost per person"]) {
    await pick(page, unknown);
    assert.match(await answer(page), /^It stops working if|^No value of this unknown/);
    assert.ok((await page.locator(".lab-map-hold").getAttribute("d")).length > 20, `${unknown} draws an area`);
  }
  assert.deepEqual(page.problems, []);
  return { low: text };
});

await check("limits: a best guess far from the working stretch still finds it", async () => {
  const page = await open("/lab/limits");
  await page.getByRole("button", { name: "Change the plan" }).click();
  const row = page.getByRole("dialog").getByRole("group", { name: "Share who come forward" });
  await field(row, "Best guess").fill("5");
  await page.keyboard.press("Escape");
  assert.match(await answer(page), /fewer than 12\.5% or more than 31\.3%/);
});

await check("find out first: request, answer, and what the answer changed", async () => {
  const page = await open("/lab/first-question");
  const values = await page.locator(".lab-stair-value").allInnerTexts();
  const numbers = values.map(value => (value === "Settled" ? 0 : Number.parseInt(value, 10)));
  assert.deepEqual(numbers, [...numbers].sort((a, b) => b - a), values.join(", "));
  const turnout = page.locator(".lab-asks > li", { hasText: "What share of eligible people will come forward?" });
  await turnout.getByRole("button", { name: "Create a data request" }).click();
  await turnout.getByText(/The request is in the Planning Brief/).waitFor();
  await turnout.getByRole("link", { name: "See the data request" }).click();
  await page.getByText(/What share of the eligible population can the pilot realistically/).first().waitFor();
  await page.goBack();
  await heading(page, "What should we find out first?");

  const eligible = page.locator(".lab-asks > li", { hasText: "How many people are eligible?" });
  await eligible.getByRole("button", { name: "I have an answer" }).click();
  await field(eligible, "Lowest").fill("13000");
  await eligible.getByText(/has to lie between/).waitFor();
  assert.equal(await eligible.getByRole("button", { name: "Use this answer" }).isDisabled(), true);
  await field(eligible, "Lowest").fill("11000");
  await field(eligible, "Highest").fill("13000");
  await eligible.getByRole("button", { name: "Use this answer" }).click();
  await eligible.getByText("Say where the answer comes from first.").waitFor();
  await eligible.getByLabel("Where it comes from").selectOption("similar");
  await field(eligible, "Lowest").fill("eleven");
  await field(eligible, "Lowest").press("Enter");
  await eligible.getByText("Fix the number marked above first.").waitFor();
  await field(eligible, "Lowest").fill("11000");
  await eligible.getByRole("button", { name: "Use this answer" }).click();
  assert.match(await eligible.innerText(), /11,000 to 13,000, from results from a similar program/);
  assert.match(await page.locator(".lab-changes").innerText(), /People eligible was 7,200 to 16,800 and is now 11,000 to 13,000, based on results from a similar program/);
  assert.match(await page.locator(".lab-changes").innerText(), /By itself it can no longer break the plan\. When it came in, the doubt over all four together went from \d+ to \d+ of 100/);

  const spread = await page.locator(".lab-lead").first().innerText();
  assert.equal(await page.locator(".is-options").count(), 0, "nothing is compared until a rule is chosen");
  await pick(page, "the one serving most people");
  assert.equal(await page.locator(".is-options tbody tr").count(), 3);
  const [own] = spread.match(/\d+ of every 100/);
  await page.getByRole("navigation", { name: "Strategy Lab concepts" }).getByRole("link", { name: /^Before you commit/ }).click();
  await heading(page, "Before you commit");
  assert.match(await page.locator(".lab-home-map .lab-lead").innerText(), new RegExp(own), "comparing options does not change what is said about the plan");
  await page.goBack();
  await heading(page, "What should we find out first?");
  await page.getByRole("button", { name: "Stop comparing" }).click();
  assert.equal(await page.locator(".is-options").count(), 0);
  assert.deepEqual(page.problems, []);
  return values;
});

await check("calendar: opening late leaves a line, moves the limits and the commitment, and can be cleared", async () => {
  const page = await open("/lab/calendar");
  assert.equal(await answer(page), "No. Every month has room for everyone who comes forward.");
  assert.match(await page.locator(".has-effects").innerText(), /everyone starts[\s\S]*375 still waiting[\s\S]*750 still waiting/);
  await pick(page, "Built up over four months");
  assert.match(await answer(page), /^Yes\. The line reaches 375 people by month 3/);
  assert.match(await page.locator(".lab-compare").innerText(), /Everyone fits\.[\s\S]*until 31\.3%[\s\S]*375 are still waiting[\s\S]*until 27\.3%/);
  await bar(page, "Commitment");
  await heading(page, "What exactly are we agreeing to?");
  assert.match(await page.locator(".lab-terms").innerText(), /2,625 are served and 375 are left without a place/);
  assert.match(await answer(page), /between 375 and 820 people/);
  await bar(page, "Month by month");
  await heading(page, "Will people have to wait?");
  // After a route change the shell moves focus to the heading; act only once that has happened.
  await page.waitForFunction(() => document.activeElement?.tagName === "H1");
  const month = page.getByRole("slider", { name: "Places in month 1", exact: true });
  await month.focus();
  await page.keyboard.press("PageUp");
  assert.equal(await page.locator(".lab-choice-note").innerText(), "Set by hand");
  assert.match(await page.locator(".lab-suggest").innerText(), /more places a month from month \d+ .*That is a program of [\d,]+ places, not 3,000, and running cost becomes \$3\d\d,\d\d\d/s);
  await page.getByRole("button", { name: "Add them to the plan" }).click();
  assert.match(await answer(page), /clears by the end/);
  assert.doesNotMatch(await page.locator(".lab-plan-line").innerText(), /\$300,000 to run/);
  await pick(page, "All open from day one");
  assert.match(await answer(page), /^No\./);
  await page.getByText("Month by month as a table").click();
  assert.equal(await page.locator("#lab-calendar-table tbody tr").count(), 12);
  assert.deepEqual(page.problems, []);
});

await check("challenge: rounds, resting point, commitment, and what goes stale when the plan changes", async () => {
  const page = await open("/lab/challenge");
  assert.equal(await answer(page), "One thing going wrong is enough.");
  let rounds = 0;
  while (await page.locator(".lab-reply").count()) {
    rounds += 1;
    assert.ok(rounds < 12);
    await page.locator(".lab-reply", { hasText: /^(?:Find out before you start|Watch for it)/ }).click();
    await page.waitForFunction(() => document.activeElement?.id === "challenge-round");
  }
  const arena = page.locator(".lab-arena");
  assert.match(await arena.innerText(), /it takes two things at once[\s\S]*Until then, nothing has changed: one thing going wrong is enough/);
  assert.equal(await page.locator(".lab-log li").count(), rounds);
  await page.getByRole("button", { name: "Keep these decisions" }).click();
  // Playing on after keeping must offer to keep again, not pretend the new rounds are already in.
  await page.getByRole("button", { name: "Try two things at once" }).click();
  await page.locator(".lab-reply", { hasText: "Accept the risk" }).click();
  await bar(page, "Commitment");
  await heading(page, "What exactly are we agreeing to?");
  const term = name => page.locator(".lab-terms > div", { has: page.locator("dt", { hasText: name }) });
  assert.match(await term("Before we start").innerText(), /Confirm that at least 80% of the places can be staffed/);
  assert.match(await term("While it runs").innerText(), /Review the plan if turnout is heading below 12\.5%/);
  assert.match(await term("How sturdy it is").innerText(), /^How sturdy it is\s+As things stand, one thing going wrong is enough\. If /);
  assert.match(await term("What we know").innerText(), /95% CI[\s\S]*not the number eligible here/);
  await pick(page, "go ahead only if the conditions are met");
  await page.getByRole("button", { name: "Change the plan" }).click();
  await field(page.getByRole("dialog"), "Places").fill("3900");
  await page.keyboard.press("Escape");
  await page.getByText(/plan has changed since your decision and challenge/).waitFor();
  assert.match(await term("Before we start").innerText(), /No conditions set/);
  assert.equal(await page.locator('input[name="lab-decision"]:checked').count(), 0, "the old decision is not carried over");
  assert.deepEqual(page.problems, []);
  return { rounds };
});

await check("learning: people, sites and today’s share all move the blur, and trying a size stays on the page", async () => {
  const page = await open("/lab/learning");
  assert.match(await answer(page), /^A true rise of about 13 points would be found four times in five, if 6 similar sites/);
  await field(page, "Sites with the program").fill("12");
  assert.match(await answer(page), /^A true rise of about 9 points would be found four times in five, if 12 similar sites/);
  await field(page, "Sites with the program").fill("1");
  assert.match(await answer(page), /With one site, any difference could be the site itself/);
  await field(page, "Sites with the program").fill("6");
  const people = page.getByRole("slider", { name: "People in the pilot" });
  await people.focus();
  await page.keyboard.press("Home");
  assert.match(await answer(page), /^Very little/);
  await page.getByRole("button", { name: "Go back to the plan" }).click();
  assert.match(await page.getByRole("row", { name: /Twice as many people/ }).innerText(), /about \$1,050,000 more/, "more people need more places too");
  await people.focus();
  await page.keyboard.press("Home");
  await bar(page, "Commitment");
  await heading(page, "What exactly are we agreeing to?");
  assert.match(await page.locator(".lab-terms").innerText(), /A true rise of about 13 points/);
  await page.goBack();
  await page.getByRole("button", { name: "Go back to the plan" }).click();
  assert.match(await answer(page), /13 points/);
  assert.deepEqual(page.problems, []);
});

await check("commitment: check-in, downloads, and the one deliberate way into Strategy Lab and the Brief", async () => {
  const page = await open("/lab/commitment");
  await field(page, "People who have come forward").fill("300");
  await page.getByText("75 below the corridor. Review the plan.").waitFor();
  await field(page, "People who have come forward").fill("800");
  await page.getByText("Inside the corridor, at your best guess for staffing and cost.").waitFor();
  await pick(page, "do not start yet");
  const save = async name => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]);
    const path = `${output}/${download.suggestedFilename()}`;
    await download.saveAs(path);
    return readFile(path, "utf8");
  };
  const markdown = await save("Download the draft");
  assert.match(markdown, /^# Pilot commitment \(draft\)/);
  assert.match(markdown, /\*\*Decision:\*\* Do not start yet/);
  assert.match(markdown, /Serve at least 500 people \(example\)/);
  assert.match(markdown, /not part of the Planning Brief/);
  const json = JSON.parse(await save("Download as JSON"));
  assert.equal(json.kind, "planning_assumptions_not_evidence");

  await page.getByRole("button", { name: "Change the plan" }).click();
  await field(page.getByRole("dialog"), "Places").fill("3400");
  await page.getByRole("dialog").getByRole("button", { name: "Use this plan in Strategy Lab" }).click();
  await page.keyboard.press("Escape");
  await bar(page, "Strategy Lab");
  await heading(page, "Scope a feasible pilot");
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "3400");
  assert.equal(await page.locator("#pilot-reach").inputValue(), "25");
  // Changing Strategy Lab afterwards is noticed, and the lab does not mix the two plans.
  await page.getByRole("button", { name: /^Focused Clinic Pilot/ }).click();
  await page.getByRole("link", { name: "Route to a decision", exact: true }).click();
  await heading(page, "The route to a decision");
  await page.getByRole("link", { name: "The six experiments this page grew out of" }).click();
  await heading(page, "Before you commit");
  await bar(page, "Limits");
  await page.getByText(/scenario in Strategy Lab has changed since you edited this plan/).waitFor();
  assert.match(await page.locator(".lab-plan-line").innerText(), /3,400 places/);
  await page.getByRole("button", { name: "Use the new scenario" }).click();
  assert.match(await page.locator(".lab-plan-line").innerText(), /600 places/);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: /Planning Brief/ }).click();
  await page.locator("#brief-national-burden h2").waitFor();
  assert.deepEqual(page.problems, []);
});

await browser.close();
const failed = results.filter(item => item.status === "FAIL");
console.log(JSON.stringify(results.map(({ name, status, error }) => ({ name, status, error: error?.split("\n").slice(0, 3).join(" ") })), null, 1));
process.exit(failed.length ? 1 : 0);
