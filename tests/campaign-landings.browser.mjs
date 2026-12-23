// Public destination check only. No publishing, spin creation or paid calls.
import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { campaignDraft, shareCampaign } from "../src/lib/share-campaigns.ts";
import { publicShareArtwork } from "../src/lib/share-catalogue-asset.ts";

const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[webkit, 390], [chromium, 1366]]) {
  const browser = await engine.launch();
  try {
    const plan = shareCampaign("build-break");
    const { artwork } = await publicShareArtwork(plan.artworkId);
    const { link } = await campaignDraft(plan, plan.placements[0], artwork);
    const targets = [new URL(link).origin, link];
    if (width === 390) targets.reverse();
    for (const target of targets) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 500 });
      await page.route("**/*", route => ["GET", "HEAD"].includes(route.request().method()) ? route.continue() : route.abort());
      const response = await page.goto(target, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200);
      await page.getByRole("button", { name: "Edit wheel", exact: true }).waitFor({ timeout: 10000 });
      const correct = await page.getByText("5 choices · Tech on film", { exact: true }).isVisible();
      console.log({ width, treatment: target === link, correct });
      assert.equal(correct, target === link);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
