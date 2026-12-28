import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const [origin, output] = process.argv.slice(2);
const start =
  "/share/library?source=published&project=spin&kind=image&q=Melbourne+tram";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(9000);
    await page.addInitScript(
      (theme) => localStorage.setItem("composer-theme", theme),
      width === 320 ? "light" : "dark",
    );
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    await page.goto(origin + start);
    const listing = await (
      await page.request.get(origin + start + "&format=json")
    ).json();
    assert.equal(listing.total, 1);
    const visual = listing.items[0].visual;
    const original = await (
      await page.request.get(origin + visual.json)
    ).json();
    assert.equal(original.original.id, listing.items[0].id);
    assert.equal(original.items.length, 6);
    assert.equal(
      new Set([original.original, ...original.items].map((i) => i.sha256)).size,
      7,
    );
    const shot = async (label) => {
      assert(
        await page.evaluate(
          () => innerWidth >= document.documentElement.scrollWidth,
        ),
        label,
      );
      if (output)
        await page.screenshot({
          path: output + "/visual-" + label + "-" + width + ".png",
        });
    };
    await page.locator(".preview").first().press("Enter");
    await page.locator("dialog[open] .similar").waitFor();
    await shot("modal");
    await page.locator("dialog .similar").click();
    await page.waitForURL(origin + visual.href);
    await page
      .locator(".pair img")
      .first()
      .evaluate((e) => e.decode());
    await shot("pair");
    assert.equal(
      await page.locator(".pair h2").last().innerText(),
      original.items[0].title,
    );
    assert.equal(
      await page.locator(".pick a").last().getAttribute("href"),
      original.items[0].href + "#artwork-feedback",
    );
    const panel = page.locator("[data-selection]");
    await page.locator(".pick button").last().click();
    await panel.locator("summary").click();
    await panel.locator("[data-picks] a").waitFor();
    assert.equal(
      await panel.locator("[data-picks] a").innerText(),
      original.items[0].title,
    );
    await panel.locator("textarea").fill("Fictional test caption");
    await shot("selection");
    await panel.locator("summary").click();
    await page.locator(".rail a").nth(2).click();
    await page.waitForURL(origin + original.items[2].compare + "#pair");
    assert.equal(
      await page.locator(".pair h2").last().innerText(),
      original.items[2].title,
    );
    await panel.locator("summary").click();
    await panel.locator("textarea").waitFor();
    assert.equal(
      await panel.locator("textarea").inputValue(),
      "Fictional test caption",
    );
    await panel.locator("summary").click();
    await page.getByRole("link", { name: "Colour", exact: true }).click();
    await page.waitForURL(origin + original.actions.colour);
    await page.getByRole("link", { name: "This project", exact: true }).click();
    await page.waitForURL(/scope=project/);
    await page.locator("[data-comparison] summary").click();
    await shot("explain");
    const current = await (
      await page.request.get(
        await page
          .locator("[data-comparison] details a")
          .evaluate((a) => a.href),
      )
    ).json();
    assert.equal(current.scope, "project");
    assert.equal(current.mode, "colour");
    assert(current.items.every((m) => m.project === "spin"));
    await page
      .getByRole("link", { name: "Use this match as the start" })
      .click();
    await page.waitForURL(origin + current.items[0].visual.href);
    await page.goBack();
    await page.waitForURL(/scope=project/);
    for (const suffix of [
      "?with=changed&format=json",
      "?scope=files&format=json",
      "?by=popularity&format=json",
    ]) {
      const bad = await page.request.get(origin + visual.href + suffix);
      assert.equal(bad.status(), 404);
      assert.match(bad.headers()["cache-control"], /no-store/);
      assert.equal((await bad.json()).error, "comparison_unavailable");
    }
    console.log(
      width,
      "preview, scope, comparison, evidence, pivot, Back and stale links passed",
    );
  } finally {
    await browser.close();
  }
}
