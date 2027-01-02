/* global process, document, window, Event, requestAnimationFrame, console, getComputedStyle */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {navigateWorkspace} from "./workspace-helpers.mjs";
const require = createRequire(process.env.PLAYWRIGHT_RUNNER ?? import.meta.url);
const {chromium} = require("playwright");
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4186";
const output = process.env.QA_OUTPUT ?? "/tmp/guided-workspace";
await mkdir(output, {recursive: true});
const browser = await chromium.launch(process.env.QA_CHROME ? {executablePath: process.env.QA_CHROME} : {channel: "chrome"});
const results = [], errors = [];
async function check(name, body) {
  try { results.push({name, status: "PASS", details: await body()}); }
  catch (error) { results.push({name, status: "FAIL", error: String(error.stack)}); }
  for (const context of browser.contexts()) await context.close();
  await writeFile(`${output}/results.json`, JSON.stringify({results, errors}, null, 2));
}
async function pageAt(path, width = 390, theme = "light") {
  const context = await browser.newContext({viewport: {width, height: 900}, colorScheme: theme, reducedMotion: "reduce"});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(base + path); await page.locator("main h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function overflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `overflow at ${page.url()}`);
}
await check("reviewed OpenGraph preview is a served, valid 1200x630 PNG", async () => {
  const page = await pageAt("/");
  const imageUrl = await page.locator('meta[property="og:image"]').getAttribute("content");
  assert.equal(imageUrl, "https://diagnostic-odyssey-psi.vercel.app/og-image.png");
  const ogAlt = await page.locator('meta[property="og:image:alt"]').getAttribute("content");
  const twitterAlt = await page.locator('meta[name="twitter:image:alt"]').getAttribute("content");
  assert.equal(ogAlt, twitterAlt);
  assert.match(ogAlt, /reviewed national burden.*local implementation.*transparent pilot plans/i);
  assert.doesNotMatch(ogAlt, /confidence intervals?|\\bCI\\b/i);
  const response = await page.request.get(base + "/og-image.png");
  assert.equal(response.status(), 200);
  assert.match(response.headers()["content-type"] ?? "", /image\/png/);
  const bytes = await response.body();
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
  await writeFile(`${output}/reviewed-og-image.png`, bytes);
  return {width: 1200, height: 630, bytes: bytes.length};
});
await check("Burden charts expose numeric confidence bounds and distinguish descriptive IQR",async()=>{
 const page=await pageAt("/burden",390);
 const tracks=page.locator('.burden-domain-stack .metric-visual-svg[role="img"]');
 // Since 1 January 2027 every interval is on the page on arrival. Focus still clears them all.
 const row=name=>page.locator(".burden-measure-row").filter({has:page.getByRole("heading",{name})});
 assert.equal(await page.locator(".burden-measure-row:visible").count(),21,"every measure is on the page on arrival");
 const labels=await tracks.evaluateAll(all=>all.map(one=>one.getAttribute("aria-label")));
 assert.equal(labels.length,16,"one bar for each measure that shares a scale with another");
 assert.ok(labels.every(label=>/(?:95% CI|IQR \(25th–75th percentile\)) [^;]+ to /.test(label)),"every bar says which interval it draws, in numbers");
 assert.equal(labels.filter(label=>/IQR/.test(label)).length,1,"only the skewed spending mean draws the spread of responses");
 for(const time of [/own medical visits/,/managing medical bills/,/paperwork \/ navigation/]) {
  assert.equal(await row(time).locator(".metric-visual-svg").count(),0,"time questions have different respondents, so they share no scale");
  assert.match(await row(time).locator(".measure-interval").innerText(),/95% CI/);
 }
 await page.getByRole("button",{name:"Focus",exact:true}).click();
 assert.equal(await page.locator(".burden-measure-row:visible").count(),0,"Focus leaves the headings alone");
 await page.getByRole("button",{name:"Overview",exact:true}).click();
 await page.getByRole("button",{name:/Show details for Serious nonspecific psychological distress/}).click();
 const distress=row(/Serious nonspecific psychological distress/);
 const confidenceLabel=await distress.locator(".metric-visual-svg").getAttribute("aria-label");
 assert.match(confidenceLabel,/(?:95% CI|95% confidence interval).*to/i,"numeric sampling CI is accessible");
 const normal=distress.locator('.metric-svg-interval');
 assert.ok(await normal.isVisible());
 const xAttr = Number(await normal.getAttribute("x"));
 const wAttr = Number(await normal.getAttribute("width"));
 assert.ok(Number.isFinite(xAttr) && Number.isFinite(wAttr) && wAttr > 0);
 await page.getByRole("button",{name:/Show details for Mean annual all-cause medical spending/}).click();
 const distributionLabel=await row(/Mean annual all-cause medical spending/).locator(".metric-visual-svg").getAttribute("aria-label");
 assert.match(distributionLabel,/IQR.*25th–75th percentile.*to/i,"IQR is distinguished from sampling CI");
 await overflow(page);
 return {confidenceLabel,distributionLabel,firstInterval:{x:xAttr,width:wAttr}};
});
for (const width of [390, 1440]) await check(`paperwork time leads and bills and insurance stay a separate measure ${width}`, async () => {
  const page = await pageAt("/burden", width);
  const card = page.locator(".atlas-bento-card").filter({hasText: "paperwork and navigation"});
  assert.equal(await card.locator("strong").innerText(), "24.5");
  assert.match(await card.innerText(), /annualized mean hours per person[\s\S]*95% CI 12\.8–36\.2[\s\S]*Half reported 3 hours or fewer; the middle half, 0 to 12\./);
  assert.doesNotMatch(await page.locator(".atlas-hero-bento").innerText(), /27\.5/, "the other measure is not a headline");
  const separate = page.locator(".burden-separate-time");
  assert.match(await separate.innerText(), /separate measure: a mean of 27\.5 hours per person a year \(95% CI 13\.5–41\.5 hours\/person\/year\)[\s\S]*cannot be added/);
  await separate.getByRole("link").click();
  await page.locator("#burden-measure-meps24-medical-bills-insurance-time-mean").waitFor();
  assert.match(page.url(), /#burden-measure-meps24-medical-bills-insurance-time-mean$/);
  await overflow(page);
});
for (const width of [390, 1440]) await check(`local context leads with six figures, each with its own universe ${width}`, async () => {
  const page = await pageAt("/local-context", width);
  const tiles = page.locator(".atlas-local-summary-tile");
  assert.deepEqual(await tiles.locator("strong").allInnerTexts(), ["123", "119", "6.0%", "8.0%", "86.1%", "16.7%"]);
  const census = (await tiles.allInnerTexts()).slice(2);
  for (const text of census) assert.match(text, /±0\.\d percentage points · 90% confidence level\. .+, statewide, 2020-2024 ACS 5-year estimates/);
  assert.ok(new Set(census.map(text => text.split("confidence level. ")[1])).size > 1, "the universes differ and each is named");
  await overflow(page);
});
for (const width of [320, 360, 390, 768, 1024, 1440]) for (const theme of ["light", "dark"]) {
  await check(`default guided layouts ${width} ${theme}`, async () => {
    const page = await pageAt("/", width, theme);
    const layouts = [];
    for (const route of ["/", "/burden", "/local-context", "/pilot", "/data-requests", "/brief"]) {
      await page.goto(base + route); await page.locator("main h1").waitFor();
      await overflow(page);
      const header = await page.locator(".site-header").boundingBox();
      assert.ok(header.height <= 88, `${route}: collapsed or single-row header stays compact at ${width}px`);
      const navigation = page.getByRole("navigation", {name: "Primary navigation"});
      const menuToggle = page.getByRole("button", {name: "Menu", exact: true});
      if (await menuToggle.isVisible()) await menuToggle.click();
      assert.equal(await navigation.getByRole("link").count(), 5);
      assert.deepEqual(await navigation.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href"))),
        ["/burden", "/local-context", "/pilot", "/brief", "/data-requests"]);
      if (route === "/data-requests") {
        const current = navigation.getByRole("link", {name: "Data requests", exact: true});
        assert.equal(await current.getAttribute("aria-current"), "page");
        assert.ok(await page.getByRole("navigation", {name: "Supporting navigation"}).getByRole("link", {name: "Data requests", exact: true}).isVisible());
      }
      assert.equal(await navigation.getByRole("link", {name: /^(?:01\s+)?Burden$/}).getAttribute("href"), "/burden");
      const rect = await navigation.boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1);
      const targets = await navigation.locator("a").evaluateAll(links => links.map(link => ({w: link.getBoundingClientRect().width, h: link.getBoundingClientRect().height})));
      assert.ok(targets.every(target => target.w >= 44 && target.h >= 44));
      if (width < 1024) assert.ok(rect.y + rect.height <= 901);
      if (await menuToggle.isVisible() && await navigation.isVisible()) await menuToggle.click();
      if (route === "/pilot") {
        assert.equal(await page.locator(".pilot-headlines > div").count(), 4);
        assert.equal(await page.getByRole("button", {name: /More parameters/}).getAttribute("aria-expanded"), "false");
        assert.equal(await page.locator("#pilot-capacity").inputValue(), "3000");
        assert.equal(await page.locator(".decision-visual").count(), 3);
      }
      if (route === "/brief") {
        assert.ok(await page.locator("#brief-national-burden h2").isVisible());
        assert.ok(await page.getByRole("button", {name: "Analyze with AI", exact: true}).isVisible());
        assert.ok(await page.getByRole("link", {name: /(?:Explore future AI concept|Open Strategy AI Studio)/}).first().isVisible());
        assert.equal(await page.locator(".insight-finding").count(), 3);
      }
      layouts.push({route, navigation: rect, height: await page.evaluate(() => document.documentElement.scrollHeight)});
    }
    return layouts;
  });
}
for (const width of [390, 1440]) for (const theme of ["light", "dark"]) {
  await check(`applied resource basis and tab-only decision path ${width} ${theme}`, async () => {
    const page = await pageAt("/pilot", width, theme);
    // Session scope is stated once, in the Scope disclosure of the bar under the header.
    const scope = page.locator("details.workspace-context-session");
    await scope.locator("summary").click();
    const panel = scope.getByRole("complementary", {name: "Workspace scope and session state"});
    assert.match(await panel.innerText(), /lives in this browser tab/);
    assert.match(await panel.innerText(), /new tab starts from the defaults/);
    await scope.locator("summary").click();
    await page.locator("#pilot-reach").fill("40");
    const pilotBasis = await page.locator("#pilot-resource-basis").innerText();
    assert.match(pilotBasis, /Covers the 3,000 participants served within capacity, not all 4,800 intended\./);
    assert.match(pilotBasis, /The 1,800 beyond capacity are excluded from this figure\./);
    const kpi = page.locator(".pilot-headlines dd[aria-describedby='pilot-resource-basis']");
    assert.equal(await kpi.innerText(), "$1,200,000");

    const create = page.getByRole("button", {name: "Add to data requests", exact: true});
    assert.equal(await create.getAttribute("aria-describedby"), "sensitivity-brief-coverage");
    assert.match(await page.locator("#sensitivity-brief-coverage").innerText(),
      /Stays in Strategy Lab:.*not part of the Planning Brief, its JSON\s+companion or the AI handoff/s);
    await create.press("Enter");

    const navigation = page.getByRole("navigation", {name: "Primary navigation"});
    const requestLink = navigation.getByRole("link", {name: "Data requests", exact: true});
    if (await requestLink.isVisible()) {
      await page.getByRole("link", {name: "Diagnostic Odyssey, Overview"}).focus();
    } else {
      await page.getByRole("button", {name: "Menu", exact: true}).press("Enter");
    }
    // Keyboard order follows the header: four stages, then the Data requests companion.
    for (const label of [/^(?:01\s+)?Burden$/, /^(?:02\s+)?Local context$/, /^(?:03\s+)?Strategy Lab$/, /^(?:04\s+)?Planning Brief$/]) {
      await page.keyboard.press("Tab");
      assert.equal(await navigation.getByRole("link", {name: label}).evaluate(link => link === document.activeElement), true, String(label));
    }
    await page.keyboard.press("Tab");
    assert.equal(await requestLink.evaluate(link => link === document.activeElement), true);
    await page.keyboard.press("Enter");
    await page.waitForURL(base + "/data-requests");
    await page.waitForFunction(() => document.activeElement?.id === "data-requests-heading");
    const request = page.locator(".data-request-sheet");
    await request.waitFor();
    assert.equal(await request.getByRole("checkbox").isChecked(), true);

    const requestScope = page.locator("details.workspace-context-session");
    await requestScope.locator("summary").click();
    await requestScope.getByRole("link", {name: /Go to the Planning Brief to export/}).click();
    await page.waitForURL(base + "/brief#brief-export-actions");
    await page.locator("#brief-export-actions").waitFor();
    const download = page.waitForEvent("download");
    await page.getByRole("button", {name: "Export JSON companion", exact: true}).click();
    const companion = JSON.parse(await readFile(await (await download).path(), "utf8"));
    assert.equal(companion.scenario.result.program_resource_requirement, 1200000);
    assert.equal(companion.scenario.result.capacity_gap, 1800);
    assert.equal(companion.data_requests.length, 1);
    assert.equal(companion.data_requests[0].request_id, "session.sensitivity.capacity");
    assert.equal(companion.sensitivity, undefined);
    assert.ok(Array.isArray(companion.evidence_freshness) && companion.evidence_freshness.length > 0, "Brief JSON carries source timing");
    assert.match(await page.locator("#brief-resource-basis").textContent(), /The 1,800 beyond capacity are excluded from this figure\./);
    const briefResource = page.locator("#brief-scenario-outputs dd[aria-describedby='brief-resource-basis']");
    assert.equal(await briefResource.textContent(), "$1,200,000");
    await overflow(page);

    const freshTab = await page.context().newPage();
    await freshTab.goto(base + "/pilot");
    await freshTab.locator("#pilot-reach").waitFor();
    assert.equal(await freshTab.locator("#pilot-reach").inputValue(), "25");
    await freshTab.goto(base + "/data-requests");
    await freshTab.getByRole("link", {name: "Open sensitivity explorer", exact: true}).waitFor();
    assert.equal(await freshTab.locator(".data-request-sheet").count(), 0);
    return {pilotBasis, primaryRequestsLink: true, exportFromScope: true, exportMatchesAppliedResults: true, freshTabStartsWithDefaults: true};
  });
}
await check("bulk local selections default to all, respect individual overrides and remain separate from Pilot", async () => {
  const page = await pageAt("/local-context");
  const inputs = page.locator('input[id^="select-local-context-"]');
  assert.equal(await inputs.count(), 34);
  assert.equal(await inputs.evaluateAll(elements => elements.filter(input => input.checked).length), 34);
  assert.match(await page.locator("#local-selection-summary").innerText(), /34 of 34 in Brief/);
  await page.getByRole("button", {name: "Select none", exact: true}).first().click();
  assert.equal(await inputs.evaluateAll(elements => elements.filter(input => input.checked).length), 0);
  await page.getByRole("button", {name: /^Primary Care HPSA/}).click();
  await page.getByRole("button", {name: "Include filtered group", exact: true}).click();
  const selectedInCategory = await page.locator('input[id^="select-local-context-"]:checked').count();
  assert.ok(selectedInCategory >= 2, "category bulk action selects eligible records");
  await page.getByRole("button", {name: "Clear filtered group", exact: true}).click();
  assert.equal(await page.locator('input[id^="select-local-context-"]:checked').count(), 0);
  await page.getByRole("button", {name: /^All \(/}).click();
  await page.getByRole("button", {name: "Select all", exact: true}).first().click();
  assert.equal(await inputs.evaluateAll(elements => elements.filter(input => input.checked).length), 34);
  assert.match(await page.locator("#local-selection-summary").innerText(), /34 of 34 in Brief/);
  assert.ok(await page.getByRole("button", {name: /^Use .* in Strategy Lab$/}).first().isVisible());
});
await check("multiple data requests default selected and support reversible bulk choices", async () => {
  const page = await pageAt("/pilot");
  const sensitivity = page.locator("#sensitivity");
  await page.getByLabel("Test assumption").selectOption("capacity");
  await sensitivity.getByRole("button", {name: "Add to data requests", exact: true}).click();
  await page.getByLabel("Test assumption").selectOption("reach");
  await sensitivity.getByRole("button", {name: "Add to data requests", exact: true}).click();
  await sensitivity.getByRole("link", {name: "Review data request", exact: true}).click();
  const checks = page.locator(".data-request-sheet input[type='checkbox']");
  await checks.first().waitFor();
  assert.equal(await checks.count(), 2);
  assert.equal(await checks.evaluateAll(elements => elements.filter(input => input.checked).length), 2);
  await page.getByRole("button", {name: "Select none", exact: true}).click();
  assert.equal(await checks.evaluateAll(elements => elements.filter(input => input.checked).length), 0);
  await page.getByRole("button", {name: "Select all", exact: true}).click();
  assert.equal(await checks.evaluateAll(elements => elements.filter(input => input.checked).length), 2);
  await checks.first().uncheck();
  assert.equal(await checks.evaluateAll(elements => elements.filter(input => input.checked).length), 1);
});
for (const width of [390, 1440]) await check(`national finding starts a local data request by keyboard and reaches the Brief ${width}`, async () => {
  const requestId = "session.national-finding.meps24-prior-approval-denied-delayed";
  const page = await pageAt("/burden", width);
  const contextual = page.getByRole("link", {name: "Plan a local data request from this finding", exact: true});
  assert.equal(await contextual.count(), 0, "the contextual link is quiet: absent until an eligible finding is expanded");
  await page.getByRole("button", {name: "Overview", exact: true}).click();
  await page.getByRole("button", {name: /Show details for Mean annual all-cause medical spending/}).click();
  assert.equal(await contextual.count(), 0, "spending is never eligible");
  await page.getByRole("button", {name: /Show details for Prior approval denied or delayed/}).click();
  assert.equal(await contextual.count(), 1);
  await contextual.click();
  // Router navigation completes asynchronously: wait for the destination before asserting on it.
  await page.waitForFunction(() => document.activeElement?.id === "national-finding-picker");
  assert.match(page.url(), /\/data-requests\?finding=meps24-prior-approval-denied-delayed#national-finding-picker$/);
  assert.equal(await page.locator(".data-request-sheet").count(), 0, "arriving preselects; it never creates a request");
  const picker = page.getByRole("group", {name: "Eligible national findings", exact: true});
  assert.equal(await picker.getByRole("radio").count(), 3);
  assert.equal(await picker.getByRole("radio", {name: /^Prior approval/}).isChecked(), true);
  // textContent, not innerText: the label is uppercased by CSS.
  assert.match(await page.locator(".national-finding-context").textContent() ?? "", /National context · not a local value[\s\S]*not a West Virginia or local value/);

  // Keyboard only: into the radio group, arrow to another finding and back, then create.
  await page.keyboard.press("Tab");
  assert.equal(await picker.getByRole("radio", {name: /^Prior approval/}).evaluate(input => input === document.activeElement), true);
  await page.keyboard.press("ArrowDown");
  assert.match(await page.locator("#national-finding-preview-heading").innerText(), /Navigation and paperwork help/);
  await page.keyboard.press("ArrowUp");
  assert.match(await page.locator("#national-finding-preview-heading").innerText(), /Prior approval/);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Create data request");
  await page.keyboard.press("Enter");
  await page.waitForFunction(id => document.activeElement?.id === `request-title-${id}`, requestId);
  const card = page.locator(".data-request-sheet").filter({hasText: "FROM A NATIONAL FINDING"});
  assert.equal(await card.count(), 1);
  assert.equal(await card.getByRole("checkbox").isChecked(), true, "new requests start included in the Brief");
  const cardText = await card.textContent() ?? "";
  assert.match(cardText, /Current for reviewed release/);
  assert.match(cardText, /National context · not a local value/);
  assert.match(cardText, /not a West Virginia or local value, does not scale to any state or locality/);
  assert.match(cardText, /Availability is unconfirmed/);
  assert.ok(await page.getByRole("button", {name: "Go to this request", exact: true}).isVisible(), "no duplicate request");
  await overflow(page);

  await page.getByRole("link", {name: /Open Planning Brief/}).click();
  await page.locator("#brief-data-requests li").first().waitFor();
  const briefRequests = await page.locator("#brief-data-requests").innerText();
  assert.match(briefRequests, /How often are prior-approval requests/);
  assert.match(briefRequests, /Cites national finding: Prior approval denied or delayed[^\n]*national context, not a local value/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", {name: "Export JSON companion", exact: true}).click();
  const companion = JSON.parse(await readFile(await (await download).path(), "utf8"));
  const exported = companion.data_requests.find(request => request.request_id === requestId);
  assert.ok(exported, "the request is in the JSON companion");
  assert.match(exported.rationale, /^National context only \(United States national evidence, 2024\)/);
  assert.match(exported.rationale, /reviewed artifact meps-2024-long-covid-candidate-20260926T011343Z/);
  assert.equal(exported.target_mechanism, null);
  assert.equal(Object.hasOwn(exported, "acquisition_hint"), false);
  await overflow(page);
  return {width, exported: exported.request_id};
});
for (const width of [390, 1440]) await check(`a flag is saved in place, listed once, traced when resolved and kept out of the Brief ${width}`, async () => {
  const page = await pageAt("/pilot", width);
  await page.getByRole("button", {name: "Flag a mismatch", exact: true}).click();
  const drawer = page.getByRole("dialog", {name: "Flag a mismatch"});
  await drawer.getByLabel("Planning input").selectOption("capacity");
  await drawer.getByRole("button", {name: "Save flag"}).click();
  assert.match(await drawer.getByRole("alert").innerText(), /Choose what doesn.t match/);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("type")), "radio", "focus goes to the problem");
  await drawer.getByRole("radio", {name: /isn.t realistic/}).check();
  await drawer.getByRole("textbox").fill("Call 304-555-0100");
  await drawer.getByRole("button", {name: "Save flag"}).click();
  assert.match(await drawer.getByRole("alert").innerText(), /Remove the contact detail/);
  await drawer.getByRole("textbox").fill("Two navigators cannot see this many people.");
  await page.screenshot({path: `${output}/flag-drawer-${width}.png`});
  await drawer.getByRole("button", {name: "Save flag"}).click();
  await page.waitForFunction(() => document.activeElement?.textContent?.startsWith("Flag saved."));
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "3000", "flagging changes no input");
  await drawer.getByRole("link", {name: "See your flags"}).click();
  await page.waitForFunction(() => document.activeElement?.id === "flagged-mismatches");
  const open = page.getByRole("list", {name: "Open flags"}).getByRole("listitem");
  assert.equal(await open.count(), 1);
  assert.match(await open.innerText(), /Program capacity[\s\S]*Two navigators cannot see this many people\.[\s\S]*Shown when flagged: 3,000/);
  const outcomes = () => open.getByLabel("What came of it").locator("option").allInnerTexts();
  assert.ok(!(await outcomes()).some(text => /assumption was changed|request was created/.test(text)), "nothing has changed yet");
  assert.equal(await page.locator(".data-request-sheet").count(), 0, "a flag never creates a request by itself");
  await open.getByRole("button", {name: "Create a data request"}).click();
  await page.locator(".data-request-sheet").waitFor();
  assert.ok((await outcomes()).includes("A data request was created"));
  await overflow(page);
  await page.locator(".flagged-mismatches").screenshot({path: `${output}/flags-open-${width}.png`});
  await open.getByLabel("What came of it").selectOption("request-created");
  await open.getByRole("button", {name: "Resolve flag on Program capacity"}).click();
  const resolved = page.getByRole("list", {name: "Resolved flags"}).getByRole("listitem");
  assert.match(await resolved.innerText(), /A data request was created\.[\s\S]*No reviewed figure changed\./);
  await page.locator(".flagged-mismatches").screenshot({path: `${output}/flags-resolved-${width}.png`});
  const download = page.waitForEvent("download");
  await page.getByRole("button", {name: "Download flags (JSON)"}).click();
  const exported = JSON.parse(await readFile(await (await download).path(), "utf8"));
  assert.equal(exported.kind, "demand_signal_not_evidence");
  assert.equal(exported.flags[0].resolution.outcome, "request-created");
  await page.getByRole("link", {name: /Open Planning Brief/}).click();
  await page.locator("#brief-data-requests li").first().waitFor();
  assert.doesNotMatch(await page.locator("main").textContent() ?? "", /Two navigators|Flag saved|mismatch/i, "flags stay out of the Brief");
  const briefDownload = page.waitForEvent("download");
  await page.getByRole("button", {name: "Export JSON companion", exact: true}).click();
  assert.doesNotMatch(await readFile(await (await briefDownload).path(), "utf8"), /Two navigators|session\.flag/);
  return {width};
});
for (const [path, open] of [["/burden", /^Provenance/], ["/local-context", /^Provenance for/]]) await check(`provenance drawer offers the flag form ${path}`, async () => {
  const page = await pageAt(path);
  await page.getByRole("button", {name: "Overview", exact: true}).click();
  if (path === "/burden") await page.getByRole("button", {name: /Show details for Prior approval denied or delayed/}).click();
  await page.getByRole("button", {name: open}).first().click();
  const drawer = page.getByRole("dialog");
  await drawer.getByText("Flag a mismatch", {exact: true}).click();
  await drawer.getByRole("radio", {name: /out of date/}).check();
  await drawer.getByRole("button", {name: "Save flag"}).click();
  await drawer.getByText("Flag saved.").waitFor();
  await overflow(page);
});
await check("visible selections, collapsed category state and unchanged Pilot inputs", async () => {
  const page = await pageAt("/local-context");
  await page.getByRole("button", {name: /^Primary Care HPSA/}).click();
  const row = page.locator(".ledger-indicator-row").first();
  assert.equal(await row.getByRole("checkbox").isChecked(), true, "reviewed indicator starts checked");
  await page.getByRole("button", {name: "Select none", exact: true}).first().click();
  await row.getByRole("checkbox").check();
  await row.getByRole("button", {name: /Use .* in (?:Pilot planning|Strategy Lab)/}).click();
  assert.match(await page.locator("#local-selection-summary").innerText(), /1 of 34 in Brief/);
  await navigateWorkspace(page, "Pilot planner");
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "3000");
  await page.getByRole("button", {name: "Show inspector", exact: true}).click();
  assert.match(await page.locator(".atlas-decision-inspector").innerText(), /never changes the arithmetic/);
  await page.locator("#pilot-capacity").fill("2345");
  await page.locator("#pilot-capacity").fill("2e");
  assert.match(await page.locator(".atlas-studio-output").innerText(), /Draft not applied/);
  assert.ok(await page.getByRole("button", {name: "Open Brief", exact: true}).isDisabled());
  await page.locator("#pilot-capacity").fill("2000");
  await page.locator('a[href="#sensitivity"]').click();
  assert.equal(await page.locator(":focus").getAttribute("id"), "sensitivity-title");
  await page.locator("#sensitivity").getByRole("button", {name: "Add to data requests", exact: true}).click();
  await page.getByRole("link", {name: /(?:Review unresolved data needs|Review data request)/}).first().click();
  // Router navigation completes asynchronously, so wait for the destination before asserting on it.
  await page.getByRole("checkbox", {name: /Include in (?:Planning )?Brief/}).waitFor();
  assert.ok(await page.getByRole("checkbox", {name: /Include in (?:Planning )?Brief/}).isVisible());
});
await check("collapsed report links, print completeness, exact restoration and AI dialog", async () => {
  const page = await pageAt("/brief");
  // Compact 7–8-page contract uses an explicit none-selected Local Context state.
  // The all-reviewed default is checked in a separate native PDF below.
  await navigateWorkspace(page, "Local context");
  await page.getByRole("button", {name: "Select none", exact: true}).first().click();
  await navigateWorkspace(page, "Planning brief");
  await page.locator(".insight-finding summary").first().click();
  const before = await page.locator("main details").evaluateAll(elements => elements.map(e => e.open));
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event("beforeprint")); });
  await page.getByRole("button", {name: "Print / save PDF", exact: true}).evaluate(button => button.click());
  await page.emulateMedia({media: "print"});
  assert.equal(await page.locator(".brief-print-footer").isVisible(), false, "Footer is rendered in the real PDF page margin, not a fixed-position overlay");
  await page.pdf({path: `${output}/collapsed-report.pdf`, format: "A4", printBackground: true});
  await page.emulateMedia({media: "screen"});
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.deepEqual(await page.locator("main details").evaluateAll(elements => elements.map(e => e.open)), before);
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
  assert.equal(await page.locator(".insights-print-summary").count(), 0, "Insights remains print opt-in");
  await page.getByRole("button", {name: "Analyze with AI", exact: true}).click();
  assert.ok(await page.getByRole("dialog").isVisible());
  await page.getByRole("navigation", {name: "Primary navigation"}).waitFor({state: "hidden"});
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(":focus").innerText(), "Analyze with AI");
  await page.goto(base + "/brief#brief-national-burden");
  await page.waitForFunction(() => document.activeElement?.textContent === "Reviewed national burden findings");
  assert.ok(await page.locator("#brief-national-burden h2").isVisible());
});
await check("all-reviewed default prints a concise PDF with 34 canonical selections", async () => {
  const page = await pageAt("/local-context");
  const inputs = page.locator('input[id^="select-local-context-"]');
  assert.equal(await inputs.count(), 34);
  assert.equal(await inputs.evaluateAll(elements => elements.filter(input => input.checked).length), 34);
  await navigateWorkspace(page, "Planning brief");
  const before = await page.locator("main details").evaluateAll(elements => elements.map(e => e.open));
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event("beforeprint")); });
  await page.getByRole("button", {name: "Print / save PDF", exact: true}).evaluate(button => button.click());
  await page.emulateMedia({media: "print"});
  assert.equal(await page.locator(".brief-print-footer").isVisible(), false, "Footer is rendered in the real PDF page margin, not a fixed-position overlay");
  await page.pdf({path: `${output}/all-context-report.pdf`, format: "A4", printBackground: true});
  await page.emulateMedia({media: "screen"});
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.deepEqual(await page.locator("main details").evaluateAll(elements => elements.map(e => e.open)), before);
  assert.equal(await page.locator(".insights-print-summary").count(), 0);
});
for (const width of [390, 1440]) await check(`cross-route history reveals fragments and preserves ordinary scroll ${width}`, async () => {
  const page = await pageAt("/brief", width);
  const navigate = async name => {
    const label = name === "Pilot planner" ? /^(?:03\s+)?Strategy Lab$/ : /^(?:04\s+)?Planning Brief$/;
    const link = page.getByRole("navigation", {name: "Primary navigation"}).getByRole("link", {name: label});
    if (!await link.isVisible()) await page.getByRole("button", {name: "Menu", exact: true}).click();
    await link.click();
    await page.locator("main h1").waitFor();
  };
  const settleScroll = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const expectBurdenFocus = () => page.waitForFunction(() => document.activeElement?.textContent === "Reviewed national burden findings", null, {timeout: 6000});
  await page.getByRole("link", {name: "Inspect all 21 findings →", exact: true}).click();
  await expectBurdenFocus();
  await settleScroll();
  const fragmentScroll = await page.evaluate(() => window.scrollY);
  await navigate("Pilot planner");
  await navigate("Planning brief");
  await navigate("Pilot planner");
  await page.goBack();
  await page.waitForURL(base + "/brief");
  await page.goBack();
  await page.waitForURL(base + "/pilot");
  await page.goBack();
  await page.waitForURL(base + "/brief#brief-national-burden");
  await expectBurdenFocus();
  assert.ok(await page.locator("#brief-national-burden h2").isVisible());
  await settleScroll();
  await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 4, fragmentScroll);

  // Forward to an ordinary entry, then verify its saved position on return.
  await page.goForward();
  await page.waitForURL(base + "/pilot");
  await settleScroll();
  await page.evaluate(() => window.scrollTo(0, 300));
  await settleScroll();
  const ordinaryScroll = await page.evaluate(() => window.scrollY);
  await page.goForward();
  await page.waitForURL(base + "/brief");
  await page.goBack();
  await page.waitForURL(base + "/pilot");
  await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 4, ordinaryScroll);

  // A real cross-route link must also regain fragment focus on Forward.
  await page.goto(base + "/data-requests");
  await page.getByRole("link", {name: "Open sensitivity explorer", exact: true}).click();
  await page.waitForFunction(() => document.activeElement?.id === "sensitivity-title");
  await settleScroll();
  const sensitivityScroll = await page.evaluate(() => window.scrollY);
  await page.goBack();
  await page.waitForURL(base + "/data-requests");
  await page.goForward();
  await page.waitForURL(base + "/pilot#sensitivity");
  await page.waitForFunction(() => document.activeElement?.id === "sensitivity-title");
  await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 4, sensitivityScroll);
});
await check("text enlargement and keyboard-height simulation keep controls reachable", async () => {
  const page = await pageAt("/pilot", 390);
  await page.addStyleTag({content: "html {font-size: 200% !important;}"});
  await overflow(page);
  await page.locator("#pilot-capacity").focus();
  await page.setViewportSize({width: 390, height: 480});
  await page.locator("#pilot-capacity").scrollIntoViewIfNeeded();
  const box = await page.locator("#pilot-capacity").boundingBox();
  const header = await page.locator("header.site-header").boundingBox();
  assert.ok(box.y >= header.y + header.height - 1 && box.y + box.height <= 480, "focused input clears header and viewport");
  await overflow(page);
});
await check("200% text enlargement across all widths and themes", async () => {
  for (const width of [320, 360, 390, 768, 1024, 1440]) for (const theme of ["light", "dark"]) {
    const page = await pageAt("/pilot", width, theme);
    await page.addStyleTag({content: "html {font-size: 200% !important;}"});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await overflow(page);
    await page.close();
  }
});
await check("extreme headline values retain every digit at 320px", async () => {
  for (const theme of ["light", "dark"]) {
    const page = await pageAt("/pilot", 320, theme);
    await page.getByRole("button", {name: /More parameters/}).click();
    for (const [field, value] of Object.entries({fixed_cost: "0", per_participant_cost: "0", baseline_window_months: "0", alternative_window_months: "0", horizon_months: "0", reach: "100", capacity: String(Number.MAX_VALUE), eligible_population: String(Number.MAX_VALUE)})) {
      await page.locator(`#pilot-${field}`).fill(value);
    }
    const headline = page.locator(".pilot-headlines .scientific-value");
    await headline.scrollIntoViewIfNeeded();
    await overflow(page);
    assert.equal(await headline.innerText(), Number.MAX_VALUE.toExponential());
    assert.ok(await headline.evaluate(el => {const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1;}));
  }
});
for (const width of [390, 1280]) await check(`stage links reopen analysis panels and focus their headings at ${width}px`, async () => {
  const page = await pageAt("/pilot", width);
  const sections = page.getByRole("navigation", {name: "Strategy Lab sections"});
  for (const [label, tab, heading] of [
    ["Compare", "compare", "compare-strategies-title"],
    ["Saved scenarios", "saved", "saved-scenarios-title"],
    ["Sensitivity", "sensitivity", "sensitivity-title"]
  ]) {
    await sections.getByRole("link", {name: label, exact: true}).click();
    await page.waitForFunction(id => document.activeElement?.id === id, heading);
    assert.equal(await page.locator(`#pilot-tab-${tab}`).getAttribute("aria-selected"), "true");
    // Keep the URL fragment but close its target panel, then revisit the same link.
    await page.getByRole("tab", {name: "All Quantities", exact: true}).click();
    await sections.getByRole("link", {name: label, exact: true}).click();
    await page.waitForFunction(id => document.activeElement?.id === id, heading);
    assert.ok(await page.locator(`#${heading}`).isVisible());
  }
  await overflow(page);
});
await check("restoring an older scenario retains its revision in the workspace and presentation", async () => {
  const page = await pageAt("/pilot#pilot-saved", 1024);
  await page.getByLabel("Name for a new saved scenario").fill("Revision regression");
  await page.getByRole("button", {name: "Save as new scenario", exact: true}).click();
  await page.getByText("Saved as a new scenario.", {exact: true}).waitFor();
  await page.locator("#pilot-capacity").fill("4000");
  await page.getByRole("button", {name: "Save new version of Revision regression", exact: true}).click();
  await page.getByText(/Saved version 2 of Revision regression/).waitFor();
  await page.locator(".saved-version-list > li").last().getByRole("button", {name: "Restore", exact: true}).click();
  await page.getByText(/Restored. Results were recalculated/).waitFor();
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "3000");
  assert.match(await page.locator(".saved-scenarios-status").textContent(), /Revision regression · v1 · saved/);
  assert.match(await page.locator(".workspace-context .is-assumption").textContent(), /Revision regression · v1/);
  await navigateWorkspace(page, "Planning Brief");
  await page.getByRole("link", {name: "Present", exact: true}).click();
  await page.locator(".boardroom-slide h1").waitFor();
  assert.match(await page.locator(".boardroom-footer-facts").textContent(), /Revision regression · v1/);
});
await check("saved scenarios refuse saves of an unapplied draft, keep focus on delete and recover the compare limit", async () => {
  const page = await pageAt("/pilot#pilot-saved", 1024);
  const focusedId = () => page.evaluate(() => document.activeElement?.id ?? "");
  for (const name of ["Focus one", "Focus two", "Focus three"]) {
    await page.getByLabel("Name for a new saved scenario").fill(name);
    await page.getByRole("button", {name: "Save as new scenario", exact: true}).click();
    await page.locator(".saved-family h4", {hasText: name}).waitFor();
  }
  // An invalid edit is not applied: saving must refuse rather than store the earlier values and drop the edit.
  await page.locator("#pilot-capacity").fill("abc");
  await page.getByLabel("Name for a new saved scenario").fill("Should not exist");
  await page.getByRole("button", {name: "Save as new scenario", exact: true}).click();
  await page.getByText(/Nothing was saved: an edited input above is not valid/).waitFor();
  assert.equal(await page.locator("#pilot-capacity").inputValue(), "abc", "the draft edit is kept");
  assert.equal(await page.locator(".saved-family h4", {hasText: "Should not exist"}).count(), 0);
  await page.locator("#pilot-capacity").fill("3000");
  // Tick three versions, then delete one of them: its tick must stop counting toward the limit of three.
  const toggles = page.locator(".saved-compare-toggle input");
  for (let index = 0; index < 3; index++) await toggles.nth(index).check();
  const family = page.locator(".saved-family").filter({has: page.locator("h4", {hasText: "Focus one"})});
  await family.getByRole("button", {name: "Delete", exact: true}).focus();
  await page.keyboard.press("Enter");
  assert.match(await focusedId(), /^saved-confirm-/, "focus moves to Confirm delete");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.match(await focusedId(), /^saved-delete-/, "Keep returns focus to Delete");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "saved-scenarios-title");
  assert.equal(await page.locator(".saved-family h4", {hasText: "Focus one"}).count(), 0);
  assert.equal(await page.locator(".saved-comparison-table").count(), 1, "the two surviving ticks still compare");
  // A freed slot can be used again: tick a fourth version saved after the delete.
  await page.getByLabel("Name for a new saved scenario").fill("Focus four");
  await page.getByRole("button", {name: "Save as new scenario", exact: true}).click();
  await page.locator(".saved-family h4", {hasText: "Focus four"}).waitFor();
  const fresh = page.locator(".saved-family").filter({has: page.locator("h4", {hasText: "Focus four"})}).locator(".saved-compare-toggle input");
  assert.equal(await fresh.isDisabled(), false);
  await fresh.check();
  assert.equal(await page.locator(".saved-comparison-table thead th").count(), 4, "three versions are compared");
  await overflow(page);
});
for (const width of [390, 1440]) await check(`uncertainty lens leads skewed measures with the interval of the mean at ${width}px`, async () => {
  const page = await pageAt("/burden/admin", width);
  // The measure's own article; the domain section that contains it is an <article> too.
  const row = page.locator('article[aria-labelledby="burden-measure-meps24-healthcare-paperwork-time-mean"]');
  const figure = row.locator(".atlas-measure-figure");
  // Lens off: mean, typical range and median, as before.
  assert.match(await figure.innerText(), /Mean:[\s\S]*Typical Range \(25th–75th percentile\)[\s\S]*Median:/);
  await row.screenshot({path: `${output}/lens-off-paperwork-${width}.png`});
  const toggle = page.getByRole("button", {name: "Uncertainty lens", exact: true});
  if (!await toggle.isVisible()) await page.getByRole("button", {name: "Menu", exact: true}).click();
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  // Lens on: the published 95% interval of the mean leads; the spread follows, labelled as descriptive.
  const lead = figure.locator(".lens-distribution > .lens-figure .lens-range");
  assert.equal(await lead.innerText(), "12.8–36.2");
  const order = await figure.evaluate(element => [...element.querySelectorAll(".lens-range, .distribution-descriptive")].map(node => node.className));
  assert.deepEqual(order, ["lens-range", "distribution-descriptive"]);
  assert.match(await figure.locator(".distribution-descriptive").innerText(), /descriptive, not uncertainty in the mean\): median [\d.]+ hours\/person\/year · 25th–75th percentile [\d.]+ hours\/person\/year–[\d.]+ hours\/person\/year/);
  assert.equal(await figure.locator(".distribution-mean").count(), 0);
  // Primary emphasis: the interval is set larger than the descriptive spread, and is not repeated beneath.
  const sizes = await figure.evaluate(element => ({
    range: parseFloat(getComputedStyle(element.querySelector(".lens-range")).fontSize),
    spread: parseFloat(getComputedStyle(element.querySelector(".distribution-descriptive")).fontSize)
  }));
  assert.ok(sizes.range > sizes.spread, JSON.stringify(sizes));
  assert.equal(await row.locator(".measure-value > .measure-interval").isVisible(), false);
  await row.screenshot({path: `${output}/lens-on-paperwork-${width}.png`});
  await overflow(page);
});
await browser.close();
console.log(JSON.stringify({results, errors}));
if (errors.length || results.some(row => row.status !== "PASS")) process.exitCode = 1;
