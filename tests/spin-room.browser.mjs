import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { qrMatrix } from "../src/lib/qr-code.ts";

const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4783/spin";
const out = process.env.QR_PROOF;
const draft = (entries) =>
  "#" +
  new URLSearchParams({
    wheel: JSON.stringify({ question: "Trip?", entries, bestOf: 5 }),
  });

for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch(
    engine === chromium ? { channel: "chrome" } : {},
  );
  try {
    const options = {
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "dark" : "light",
    };
    const page = await browser.newPage(options);
    page.setDefaultTimeout(11000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const get = (k) => page.locator("[data-" + k + "]");
    const act = (k) => (width < 500 ? get(k).tap() : get(k).press("Enter"));
    for (const [name, suffix] of [
      ["result", "?example=game-night"],
      ["food", "?preset=eat-sunbury&display=slots"],
      ["edit", draft(["Bus", "Train"])],
      [
        "large",
        draft(Array.from({ length: 28 }, (_, i) => "Destination " + i)),
      ],
    ]) {
      await page.goto("about:blank");
      await page.goto(base + suffix, { waitUntil: "domcontentloaded" });
      await page.locator("[data-spin-hub]:enabled").waitFor();
      await act("share");
      const link = await get("share-url").inputValue();
      if (name === "result" && out) {
        await get("preview-link").waitFor();
        await page.screenshot({ path: out + width + "-before.png" });
      }
      await act("show-qr");
      if (name === "large") {
        assert.match(await get("share-feedback").innerText(), /Copy the link/);
        assert(await get("room").isHidden());
        assert(await get("copy-link").isVisible());
        continue;
      }
      await get("room").waitFor();
      assert(await get("copy-link").isHidden());
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector("[data-share-content]").scrollWidth <=
              document.querySelector("[data-share-content]").clientWidth,
        ),
      );
      const qr = qrMatrix(link);
      const cells = await get("room-code")
        .locator("canvas")
        .evaluate((c) => {
          const pixels = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
          const count = c.width / 12 - 8;
          return Array.from({ length: count }, (_, y) =>
            Array.from(
              { length: count },
              (_, x) =>
                pixels[((y * 12 + 54) * c.width + x * 12 + 54) * 4] < 128,
            ),
          );
        });
      assert.deepEqual(cells, qr.modules);
      if (out)
        await page.screenshot({ path: out + width + "-" + name + ".png" });
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        act("save-qr"),
      ]);
      const bytes = await readFile(await file.path());
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(bytes.readUInt32BE(16), (qr.size + 8) * 12);
      if (out) await file.saveAs(out + width + "-" + name + "-code.png");
      await act("show-qr");
      assert(await get("copy-link").isVisible());
      await act("show-qr");
      await page.keyboard.press("Escape");
      await act("share");
      assert(await get("room").isHidden());
      console.log(width, name, link);
      const recipient = await browser.newPage(options);
      await recipient.goto(link, { waitUntil: "domcontentloaded" });
      await recipient
        .locator("[data-spin-hub]:enabled")
        .waitFor({ timeout: 20000 });
      if (name === "result") {
        assert.equal(
          await recipient.locator("[data-result]").innerText(),
          "Mario Kart",
        );
        await recipient.locator("[data-edit-copy]").click();
        await recipient
          .locator("[name=question]:visible")
          .waitFor({ timeout: 26000 });
      } else if (name === "edit") {
        assert.equal(
          await recipient.locator("[name=question]").inputValue(),
          "Trip?",
        );
        assert.equal(
          await recipient.locator("[name=bestOf]").inputValue(),
          "5",
        );
      } else assert.match(recipient.url(), /eat-sunbury/);
      await recipient.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
