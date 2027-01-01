import assert from "node:assert/strict";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const url = process.argv[2] || "http://127.0.0.1:4321/spin";
const browser = await launchLayoutBrowser();
try {
  const width = process.env.WEBKIT_PATH ? 390 : 1280;
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const other = await context.newPage();
  await Promise.all(
    [page, other].map((tab) =>
      tab.goto(url, { waitUntil: "domcontentloaded" }),
    ),
  );
  const id = "12345678-aaaa-bbbb-cccc-123456789012";
  const add = (key) =>
    other.evaluate((key) => {
      localStorage.setItem(
        "composer-spin-kept:" + key,
        JSON.stringify({
          question: "Dinner?",
          result: "Soup",
          until: Date.now() + 86400000,
        }),
      );
    }, key);
  await add(id);
  await page.locator("[data-open-kept]").click();
  const row = page.locator("[data-kept-list] li").filter({
    has: page.locator('a[href*="' + id + '"]'),
  });
  const focused = (locator) =>
    locator.evaluate((node) => node === document.activeElement);
  await row.locator("button").focus();
  await add(id.replace("aaaa", "bbbb"));
  await page.locator("[data-kept-list] button").nth(1).waitFor();
  assert(
    await focused(row.locator("button")),
    "Forget remains focused on the same draw",
  );
  await row.locator("a").focus();
  await add(id.replace("aaaa", "cccc"));
  await page.locator("[data-kept-list] button").nth(2).waitFor();
  assert(await focused(row.locator("a")), "Draw link remains focused");
  if (process.env.SPIN_PROOF)
    await page.screenshot({
      path: process.env.SPIN_PROOF + "/kept-" + width + ".jpg",
    });
  await other.evaluate(
    (key) => localStorage.removeItem("composer-spin-kept:" + key),
    id,
  );
  await row.waitFor({ state: "detached" });
  assert(
    await focused(page.locator("[data-kept] summary")),
    "Forgotten draw returns focus to summary",
  );
  const forget = page.locator("[data-kept-list] button").first();
  await forget.click();
  assert(await focused(page.locator("[data-kept] summary")));
  await forget.click();
  assert(await focused(page.locator("[data-spin-now]")));
  console.log("Saved results kept keyboard focus at", width);
} finally {
  await browser.close();
}
