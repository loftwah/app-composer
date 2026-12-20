import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { validateSpec } from "../src/lib/spec.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4417";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch(
    engine === chromium
      ? { channel: "chrome" }
      : { executablePath: process.env.WEBKIT_PATH },
  );
  try {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    const snap = async (name) => {
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name,
      );
      if (process.env.CAPTURE)
        await p.screenshot({
          path: process.env.CAPTURE + name + width + ".png",
        });
    };
    const download = async (selector) => {
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        p.click(selector),
      ]);
      return readFile(await d.path());
    };
    await p.goto(base + "/play", { waitUntil: "domcontentloaded" });
    assert.equal(await p.locator("[data-play]").count(), 20);
    await p.click("[data-play=arcade-wars]");
    await p.waitForSelector("#pads button:enabled");
    await snap("pick");
    await p.click("#pads button");
    await p.click("#back");
    for (let i = 0; i < 10; i++)
      await p.locator("#pads button").first().click();
    await p.click("#pass");
    assert(await p.isHidden("#back"));
    for (let i = 0; i < 10; i++)
      await p
        .locator("#pads button")
        .nth(i % 2)
        .click();
    assert.match(await p.textContent("#scene"), /Player 1 wins/);
    assert.equal(await p.locator("#recap li").count(), 5);
    const png = await download("#picture");
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);
    await p.click("#wars summary");
    const first = p.locator("#wars select").first();
    await first.selectOption("b");
    await p.click("#invite");
    assert.match(await p.textContent("#wars [role=status]"), /different/);
    await first.selectOption("l");
    await p.click("#invite");
    const link = await p.inputValue("#wars input");
    assert.equal(link, new URL(p.url()).origin + "/play/arcade-wars?v1=lbcde");
    await p.goto(link, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#pads button:enabled");
    assert.match(await p.textContent("#scene"), /extra feature/);
    await p.goto(base + "/play/million-question?v1=2", {
      waitUntil: "domcontentloaded",
    });
    await p.waitForSelector("#idea:not(:empty)");
    await p.click("[data-mode=time]");
    for (const [i, n] of [3, 5, 2].entries())
      for (let k = 0; k < n; k++)
        await p.locator(".track button:last-child").nth(i).click();
    assert.equal(
      await p.evaluate(() =>
        document.activeElement.getAttribute("aria-describedby"),
      ),
      "lesson receipt",
    );
    assert.match(await p.textContent("#receipt"), /15 weeks/);
    await p.click("[data-mode=money]");
    assert.match(await p.textContent("#receipt"), /300,000/);
    await snap("offer");
    await p.click("#take");
    await p.waitForSelector(".press input[name=plan]");
    await p.waitForFunction(() =>
      document.querySelector("input[name=plan]").value.includes("300,000"),
    );
    for (const theme of ["light", "dark"]) {
      await p.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      assert.ok(
        await p
          .locator(".pitch form input")
          .first()
          .evaluate(
            (el) =>
              getComputedStyle(el).backgroundColor === "rgb(255, 255, 255)",
          ),
      );
      await snap("press" + theme);
    }
    await p.fill("input[name=title]", "Friday Games");
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForFunction(
      () =>
        document.querySelector("input[name=title]")?.value === "Friday Games",
    );
    await p.goBack({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#receipt:not(:empty)");
    assert.match(await p.textContent("#receipt"), /300,000/);
    await p.goForward({ waitUntil: "domcontentloaded" });
    await p.waitForFunction(
      () =>
        document.querySelector("input[name=title]")?.value === "Friday Games",
    );
    await p.click(".press form button");
    await p.waitForSelector("#brief");
    await p.click("#copy");
    assert.match(await p.inputValue("#brief textarea"), /Friday Games/);
    assert.match((await download("#save")).toString(), /300,000/);
    const spec = validateSpec(JSON.parse(await download("#spec")));
    assert.equal(spec.config.title, "Friday Games");
    assert.equal(spec.deployment.mode, "preview");
    assert.match(spec.projectDirection.references[1].decision, /300,000/);
    await p.fill("[name=title]", "Changed title");
    assert(await p.isHidden("#brief"));
    await p.click(".press form button");
    await p.click("#load");
    await p.waitForSelector("#replace-import");
    assert.match(await p.textContent("#import-summary"), /Changed title/);
    assert(!p.url().includes("Changed"));
    await p.click("#replace-import");
    assert.equal(
      await p.inputValue("#init-form [name=title]"),
      "Changed title",
    );
    const exported = validateSpec(JSON.parse(await download("#download")));
    assert.deepEqual(exported.projectDirection, spec.projectDirection);
    await p.goBack({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#brief");
    assert.match(await p.textContent("#brief pre"), /Changed title/);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "two turns, PNG, challenge, budget, brief, spec, Init review and re-export passed",
    );
  } finally {
    await browser.close();
  }
}
