import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { chromium, webkit } = await loadPlaywright();
const controls =
  "<div data-page-share hidden><button data-page-copy hidden>Copy</button><button data-page-native hidden>Share</button><p data-share-status></p><label hidden data-share-fallback><input readonly></label></div>";
const html =
  '<title>Example</title><link rel="canonical" href="https://example.test/public/?private=1#hash"><meta name="description" content="Public">' +
  controls.replace("<input readonly>", "") +
  controls +
  '<script type="module" src="/page-share.mjs"></script>';
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: engine === webkit ? 390 : 1280, height: 844 },
    });
    p.setDefaultTimeout(3000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("https://example.test/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      if (["/page-share.mjs", "/page-share-url.mjs"].includes(path))
        return r.fulfill({
          contentType: "text/javascript",
          body: readFileSync("public/brand" + path),
        });
      return r.fulfill({ contentType: "text/html", body: html });
    });
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            if (window.deny) throw Error();
            window.copied = text;
          },
        },
      });
      Object.defineProperty(navigator, "share", {
        value: async (value) => {
          if (window.cancel) throw new DOMException("Cancelled", "AbortError");
          window.sent = value;
        },
      });
    });
    await p.goto("https://example.test/?draft=private");
    await p.locator("[data-page-share]").last().waitFor({ state: "visible" });
    assert.deepEqual(errors, []);
    assert.equal(
      await p.locator("[data-page-share]").first().isVisible(),
      false,
    );
    const group = p.locator("[data-page-share]").last();
    assert(await group.isVisible());
    const successes = [];
    await p.exposeFunction("trackSuccess", (data) => successes.push(data));
    await p.evaluate(() => document.addEventListener("page-share:success", e => window.trackSuccess(e.detail)));
    await group.getByText("Copy", { exact: true }).click();
    assert.deepEqual(successes, []);
    await group.evaluate(el => el.setAttribute("data-share-events", ""));
    await group.getByText("Copy", { exact: true }).click();
    const link = await p.evaluate(() => window.copied);
    assert.match(
      link,
      /^https:\/\/example.test\/public\/\?share=[a-f0-9]{16}$/,
    );
    await group.getByText("Share", { exact: true }).click();
    assert.deepEqual(await p.evaluate(() => window.sent), {
      url: link,
      title: "Example",
      text: "Public",
    });
    await p.evaluate(() => (window.cancel = true));
    await group.getByText("Share", { exact: true }).click();
    assert(!(await group.locator("input").isVisible()));
    await p.evaluate(() => (window.deny = true));
    await group.getByText("Copy", { exact: true }).click();
    assert.equal(await group.locator("input").inputValue(), link);
    assert(await group.locator("input").isVisible());
    assert.deepEqual(errors, []);
    assert.deepEqual(successes, [{method:"copy"}, {method:"native"}]);
    console.log(
      engine.name(),
      link,
      "malformed first control skipped, copy/share/cancel/denied passed",
    );
  } finally {
    await browser.close();
  }
}
