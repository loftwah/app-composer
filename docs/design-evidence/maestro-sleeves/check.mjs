import { launchLayoutBrowser } from "../../../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4924");
assert(["localhost", "127.0.0.1"].includes(base.hostname));
const browser = await launchLayoutBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(base.origin + "/share/compare/identity", {
    waitUntil: "networkidle",
  });
  await page
    .locator("[data-critique]")
    .filter({ hasText: "New study" })
    .waitFor();
  const one = (selector) => page.locator(selector);
  for (const [width, mark, theme, art] of [
    [390, "cue", "dark", "press"],
    [1440, "octave", "light", "echo"],
    [320, "downbeat", "light", "brass"],
  ]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    await one('input[value="' + mark + '"]').check();
    await one('input[value="' + theme + '"]').check();
    await one('[data-key="art"]').selectOption(art);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(200);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    for (const node of await one(".sk-print").all())
      assert(
        await node.evaluate(
          (n) => n.getBoundingClientRect().bottom <= innerHeight,
        ),
      );
    if (process.argv.includes("--capture"))
      await page.screenshot({ path: "sleeve-" + width + ".png" });
  }
  const input = one('[data-key="title"]');
  const title = "Draft <script> & ♫";
  await input.fill(title);
  await one("[data-beat]").click();
  assert(
    await one(".sk-profile img")
      .first()
      .evaluate((n) =>
        n
          .getAnimations()
          .every((a) => !a.effect.getKeyframes().some((k) => k.transform)),
      ),
  );
  const download = page.waitForEvent("download");
  await one("[data-save]").click();
  const file = await download;
  const bytes = readFileSync(await file.path());
  assert(!bytes.toString().includes("<script>"));
  page.once("dialog", (d) => d.dismiss());
  await one("[data-reset]").click();
  assert.equal(await input.inputValue(), title);
  page.once("dialog", (d) => d.accept());
  await one("[data-reset]").click();
  const open = (buffer) =>
    one("[data-file]").setInputFiles({
      name: "proof.svg",
      mimeType: "image/svg+xml",
      buffer,
    });
  await open(bytes);
  await one("[data-status]").filter({ hasText: "reopened" }).waitFor();
  assert.equal(await input.inputValue(), title);
  await open(Buffer.concat([bytes, Buffer.from("<script/>")]));
  await one("[data-status]").filter({ hasText: "unchanged" }).waitFor();
  assert.equal(await input.inputValue(), title);
  await one(".sk-device summary").click();
  await one("[data-keep]").click();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await input.inputValue(), "Side A");
  if (!(await one("[data-restore]").isVisible()))
    await one(".sk-device summary").click();
  await one("[data-restore]").click();
  assert.equal(await input.inputValue(), title);
  page.once("dialog", (d) => d.accept());
  await one("[data-erase]").click();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("maestro-sleeve-v1")),
    null,
  );
  assert(!requests.some((url) => url.includes("Draft")));
  console.log(
    "Sleeve comparison, export, reopen, draft recovery and erase passed",
  );
} finally {
  await browser.close();
}
