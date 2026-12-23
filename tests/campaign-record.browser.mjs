import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { shareCampaigns } from "../src/lib/share-campaigns.ts";

const base = process.argv[2] || "http://127.0.0.1:4783";
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch(
    engine === chromium ? { channel: "chrome" } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: width < 500,
      hasTouch: width < 500,
      colorScheme: width === 390 ? "dark" : "light",
    });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw Error("Denied");
          },
        },
      }),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/cloudflareinsights|analytics|\/api\/usage/, (route) =>
      route.abort(),
    );
    for (const plan of shareCampaigns) {
      if (width < 500 && plan.id !== "top-nine") continue;
      for (const placement of plan.placements) {
        const route =
          "/share/campaigns/" + plan.id + "?placement=" + placement.id;
        await page.goto(base + route, { waitUntil: "domcontentloaded" });
        await page.locator("[data-caption-editor]").waitFor();
        await page.locator("[data-campaign-record] summary").press("Enter");
        const api = await page
          .locator("[data-record-api]")
          .getAttribute("href");
        const record = await (await page.request.get(base + api)).json();
        assert.equal(record.placement, placement.id);
        assert.equal(record.campaign, plan.id);
        assert.equal(
          await page.locator(".campaign-header .button").getAttribute("href"),
          plan.landing.url,
        );
        assert.equal(
          await page.inputValue("[data-direct-link]"),
          record.direct,
        );
        assert.equal(
          await page.inputValue("[data-managed-link]"),
          record.managed,
        );
        await page.locator("[data-copy-direct]").press("Enter");
        assert(
          await page
            .locator("[data-direct-link]")
            .evaluate(
              (field) =>
                document.activeElement === field &&
                field.selectionEnd === field.value.length &&
                field.selectionStart === 0,
            ),
        );
        await page.locator("[data-copy-short]").press("Enter");
        assert(
          await page
            .locator("[data-managed-link]")
            .evaluate(
              (field) =>
                document.activeElement === field &&
                field.selectionEnd === field.value.length &&
                field.selectionStart === 0,
            ),
        );
        const before = await page.inputValue("#campaign-draft");
        assert(before.endsWith(record.link));
        await page.fill(
          "[data-check-campaign]",
          record.direct + "&utm_source=x",
        );
        assert.match(
          await page.locator("[data-campaign-match]").innerText(),
          /Different link/,
        );
        await page.fill("[data-check-campaign]", record.managed);
        assert.match(
          await page.locator("[data-campaign-match]").innerText(),
          /Exact match/,
        );
        assert.equal(await page.inputValue("#campaign-draft"), before);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          page.locator("[data-link-record]").click(),
        ]);
        assert.deepEqual(
          JSON.parse(await readFile(await file.path(), "utf8")),
          record,
        );
        const path = new URL(record.managed).pathname;
        const resolve = (target) =>
          page.request.get(base + target, { maxRedirects: 0 });
        const response = await resolve(path);
        assert.equal(response.status(), 302);
        assert.match(response.headers()["cache-control"], /no-store/);
        assert.equal(
          response.headers().location.replace(/#$/, ""),
          record.direct,
        );
        if (plan.id === "top-nine" && placement.id === "bluesky") {
          assert.equal(
            (await resolve(path + "?url=https://elsewhere.example")).status(),
            404,
          );
          assert.equal(
            (
              await resolve(path.replace(record.stamp, "0".repeat(32)))
            ).status(),
            410,
          );
          if (process.env.QR_PROOF)
            await page.locator("[data-campaign-record]").screenshot({
              path: process.env.QR_PROOF + "/record-" + width + ".png",
            });
        }
        console.log(width, plan.id, placement.id, record.stamp);
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
