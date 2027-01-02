import { URL } from "node:url";

/** Existing analytical suites use the expanded workspace. The guided-workspace
 * suite separately checks each page's default state, discoverability and opening. */
export async function prepareWorkspace(page) {
  const local = page.locator(".local-ledger-page");
  const overview = local.getByRole("button", {name: "Overview", exact: true, pressed: false});
  if (await overview.isVisible()) await overview.click();
  for (const disclosure of await page.locator("details.workspace-disclosure").all()) {
    if (!await disclosure.evaluate(element => element.open) && await disclosure.locator(":scope > summary").isVisible()) {
      await disclosure.locator(":scope > summary").click();
    }
  }
}

/** Follow an in-app link to another route and wait until that route has rendered. Since react-router 7,
 * navigation completes asynchronously: reading or preparing the page straight after the click acts on
 * the page being left (for example, opening its disclosures instead of the destination's). */
export async function followRouteLink(page, link) {
  const destination = new URL(await link.getAttribute("href"), page.url()).pathname;
  const previousPath = new URL(page.url()).pathname;
  const previousHeading = await page.locator("main h1").elementHandle();
  await link.click();
  await page.waitForURL(url => url.pathname === destination);
  if (destination !== previousPath) await previousHeading?.waitForElementState("hidden");
  await page.locator("main h1").waitFor();
}

export async function navigateWorkspace(page, name) {
  const previousPath = new URL(page.url()).pathname;
  const previousHeading = await page.locator("main h1").elementHandle();
  const labelPattern =
    name === "Burden" || name === "Reviewed evidence"
      ? /^(?:01\s+)?(?:Burden|Reviewed evidence)$/
      : name === "Local context"
        ? /^(?:02\s+)?Local context$/
        : name === "Pilot planner" || name === "Strategy Lab"
          ? /^(?:03\s+)?(?:Strategy Lab|Pilot planner)$/
          : name === "Planning brief" || name === "Planning Brief"
            ? /^(?:04\s+)?Planning [Bb]rief$/
            : name === "Evidence" || name === "Intervention evidence & limits"
              ? "Evidence limits"
              : name;
  const primary = page.getByRole("navigation", {name: "Primary navigation"}).getByRole("link", {name: labelPattern, exact: true});
  let destination;
  if (await primary.isVisible()) {
    destination = await primary.getAttribute("href");
    await primary.click();
  }
  else {
    const toggle = page.getByRole("button", {name: "Menu", exact: true});
    if (await toggle.count() && await toggle.isVisible()) await toggle.click();
    const link = page.getByRole("navigation", {name: /Primary navigation|Supporting navigation/}).getByRole("link", {name: labelPattern, exact: true}).first();
    destination = await link.getAttribute("href");
    await link.click();
  }
  await page.waitForURL(url => url.pathname === new URL(destination, page.url()).pathname);
  if (new URL(destination, page.url()).pathname !== previousPath) await previousHeading?.waitForElementState("hidden");
  await page.locator("main h1").waitFor();
  await prepareWorkspace(page);
}

export async function setAppearance(page, value) {
  const control = page.getByLabel("Appearance", {exact: true});
  if (!await control.isVisible()) await page.getByRole("button", {name: "Menu", exact: true}).click();
  await control.selectOption(value);
  await page.keyboard.press("Escape");
}
