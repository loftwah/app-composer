import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const [site, browserModule] = process.argv.slice(2);
const origin = site && URL.canParse(site) ? new URL(site) : null;
if (
  process.argv.length !== 4 ||
  !origin ||
  origin.protocol !== "http:" ||
  origin.hostname !== "localhost" ||
  origin.href !== origin.origin + "/" ||
  !browserModule ||
  !isAbsolute(browserModule)
) {
  throw new Error(
    "Usage: node tests/title-search.browser.mjs http://localhost:PORT /absolute/path/to/playwright/index.mjs",
  );
}

const { chromium } = await import(pathToFileURL(browserModule).href);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const firstQuery = randomUUID().replaceAll("-", "");
  const otherQuery = randomUUID().replaceAll("-", "");
  const search = new URL("/search", origin);
  search.searchParams.set("q", firstQuery);
  const response = await page.goto(search.href);
  assert.equal(
    response?.status(),
    200,
    "Use a generated model with title search",
  );

  const main = page.getByRole("main");
  const actions = main.locator(
    'button:visible, a[href]:visible, [role="button"]:visible, [role="link"]:visible',
  );
  const rendered = (await actions.allTextContents())
    .map((name) => name.trim())
    .sort();
  assert.deepEqual(
    rendered,
    ["Browse all entries", "Search published entries"],
    "/search has a visible action without a corresponding driver and outcome check",
  );

  const query = main.getByRole("searchbox", { name: "Words in the title" });
  assert.equal(await query.inputValue(), firstQuery);
  const empty = main.getByText(
    "No published titles match. Try a different word.",
    {
      exact: true,
    },
  );
  await empty.waitFor();

  await query.fill(otherQuery);
  await main
    .getByRole("button", { name: "Search published entries", exact: true })
    .click();
  assert.equal(new URL(page.url()).searchParams.get("q"), otherQuery);
  assert.equal(await query.inputValue(), otherQuery);
  await empty.waitFor();

  await main
    .getByRole("link", { name: "Browse all entries", exact: true })
    .press("Enter");
  assert.equal(new URL(page.url()).pathname, "/");
  await main.getByRole("heading", { level: 1 }).waitFor();
  console.log(
    "Title search submitted a second query and recovered to the collection.",
  );
} finally {
  await browser.close();
}
