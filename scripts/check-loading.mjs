import assert from "node:assert/strict";
import { launchLayoutBrowser } from "./lib/playwright.mjs";

const baseURL = process.argv[2] || "http://127.0.0.1:4321";
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1440]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: 844 },
      reducedMotion: mobile ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(30000);
    await page.route(
      "**/composer-members/read?action=session",
      async (route) => {
        const response = mobile ? 403 : 500;
        await route.fulfill({
          status: response,
          json: { error: "Unavailable" },
        });
      },
    );
    for (const path of ["/me", "/people"]) {
      const gate = Promise.withResolvers();
      const request = page.waitForRequest(
        "**/composer-members/read?action=session",
      );
      await page.route(
        "**/composer-members/read?action=session",
        async (route) => {
          await gate.promise;
          await route.fallback();
        },
        { times: 1 },
      );
      await Promise.all([
        request,
        page.goto(path, { waitUntil: "domcontentloaded" }),
      ]);
      const pending = page.locator(".member-workbench [data-skeleton]");
      await pending.waitFor();
      if (path === "/people")
        await page.evaluate(
          () => (document.documentElement.dataset.theme = "light"),
        );
      assert.equal(
        await page.locator('.member-workbench a[href*="/login"]').count(),
        0,
      );
      const metrics = await pending.evaluate((el) => {
        const style = getComputedStyle(el, "::after");
        return [
          style.animationName,
          parseFloat(style.height),
          document.documentElement.scrollWidth,
        ];
      });
      assert.equal(metrics[0], mobile ? "none" : "composer-loading");
      assert.ok(metrics[1] > 0 && metrics[2] <= width);
      if (process.env.LOADING_SCREENSHOTS) {
        await page.waitForTimeout(800);
        await page.screenshot({
          path:
            "output/playwright/loading-" +
            width +
            path.replace("/", "-") +
            ".png",
        });
      }
      gate.resolve();
      await pending.waitFor({ state: "detached" });
      await page.locator('.member-workbench a[href*="/login"]').waitFor();
      if (!mobile)
        await page.locator(".member-workbench [role=alert]").waitFor();
      console.log(path, width, "passed");
    }
    await page.route("**/composer-members/read?action=session", (route) =>
      route.fulfill({
        json: {
          data: {
            ok: true,
            actor: { issuer: "example", subject: "test", name: "Example" },
            workspaces: [],
            incoming: [],
            grants: [],
            operator: false,
          },
        },
      }),
    );
    await page.goto("/me");
    await page.getByText("Example, choose what you want to work on.").waitFor();
    assert.equal(
      await page
        .locator(
          ".member-workbench [data-skeleton], .member-workbench [role=alert]",
        )
        .count(),
      0,
    );
    const artwork = Promise.withResolvers();
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() !== "image") return route.fallback();
      await artwork.promise;
      if (mobile) return route.abort();
      await route.continue();
    });
    await page.goto("/projects", { waitUntil: "domcontentloaded" });
    const image = page.locator(".project-reel img").first();
    await page
      .locator(".project-reel img[data-image-pending]")
      .first()
      .waitFor({ state: "attached" });
    const before = await image.boundingBox();
    assert.ok(before && before.height > 0);
    artwork.resolve();
    await page
      .locator(".project-reel img[data-image-pending]")
      .first()
      .waitFor({ state: "detached" });
    assert.equal(await image.evaluate((el) => el.naturalWidth > 0), !mobile);
    assert.equal((await image.boundingBox()).height, before.height);
    console.log("Signed-in session and artwork", width, "passed");
    const records = Promise.withResolvers();
    await page.route("**/_server-islands/**", async (route) => {
      await records.promise;
      await route.continue();
    });
    await page.goto("/release", { waitUntil: "commit" });
    const summary = page
      .locator("summary")
      .filter({ hasText: "Recent source reviews" });
    await summary.focus();
    await summary.press("Enter");
    const history = page.locator("details[open] [data-skeleton]").first();
    await history.waitFor();
    await history.scrollIntoViewIfNeeded();
    assert.equal(await page.locator("summary:focus-visible").count(), 1);
    assert.equal(await page.locator("main [data-skeleton]").count(), 2);
    if (process.env.LOADING_SCREENSHOTS) {
      await page.waitForTimeout(900);
      await page.screenshot({
        path: "output/playwright/release-" + width + ".png",
      });
    }
    records.resolve();
    await page
      .locator("main [data-skeleton]")
      .first()
      .waitFor({ state: "detached" });
    console.log("Release records", width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
