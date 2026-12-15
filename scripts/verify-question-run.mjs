import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const url = new URL(
  "/share/experiences/twenty-one-questions",
  process.argv[2] ?? "http://127.0.0.1:4321",
).href;
for (const [engine, width] of [
  [chromium, 1360],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    const errors = [],
      leaked = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (request) => {
      if ((request.url() + request.postData()).includes("PineappleSecret"))
        leaked.push(request.method());
    });
    page.setDefaultTimeout(12000);
    const at = (key) => page.locator("[data-tq-" + key + "]");
    const click = (key) => at(key).filter({ visible: true }).first().click();
    async function download(locator) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        locator.click(),
      ]);
      return readFile(await file.path());
    }
    await page.goto(url);
    await at("answer").fill("PineappleSecret");
    await click("next");
    await click("skip");
    await at("answer").fill("Late night walks");
    await click("finish");
    const first = at("list").locator("input").first();
    await first.uncheck();
    const text = (await download(at("save-answers"))).toString();
    assert.match(text, /Late night walks/);
    assert.doesNotMatch(text, /PineappleSecret/);
    await page.locator("[data-download]").click();
    const card = at("downloads").locator("a[download$='.png']").first();
    const png = await download(card);
    assert.equal(png.readUInt32BE(16), 1080);
    if (process.env.QUESTION_PROOF)
      await import("node:fs/promises").then((fs) =>
        fs.writeFile(process.env.QUESTION_PROOF + "-" + width + ".png", png),
      );
    await first.check();
    assert.equal(await at("downloads").locator("a").count(), 0);
    await click("toggle");
    assert(await at("save-answers").isDisabled());
    assert(await page.locator("[data-download]").isDisabled());
    await click("toggle");
    await first.uncheck();
    await at("draft").locator("summary").click();
    const buffer = await download(at("save-run"));
    const data = JSON.parse(buffer);
    assert.equal(data.current, 2);
    assert.equal(data.answers[0], "PineappleSecret");
    assert.equal(data.included[0], false);
    assert.equal(page.url(), url);
    assert(
      !(await page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage]).includes(
          "PineappleSecret",
        ),
      )),
    );
    await page.reload();
    await at("answer").fill("Keep me");
    await at("draft").evaluate((el) => (el.open = true));
    const load = (bytes) =>
      at("open-run").setInputFiles({
        name: "run.json",
        mimeType: "application/json",
        buffer: bytes,
      });
    await load(Buffer.from("{}"));
    await at("run-status").filter({ hasText: "unchanged" }).waitFor();
    await load(buffer);
    await click("cancel");
    assert.equal(await at("answer").inputValue(), "Keep me");
    await load(buffer);
    await click("restore");
    assert.equal(await at("answer").inputValue(), "Late night walks");
    await click("finish");
    assert(!(await first.isChecked()));
    await at("jump").locator("summary").click();
    await at("numbers").scrollIntoViewIfNeeded();
    if (process.env.QUESTION_PROOF)
      await page.screenshot({
        path: process.env.QUESTION_PROOF + "-jump-" + width + ".png",
      });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await at("numbers").locator("button").first().click();
    assert.equal(await at("answer").inputValue(), "PineappleSecret");
    await at("jump").locator("summary").click();
    await click("gap");
    assert.match(await at("progress").innerText(), /Question 2 of 21/);
    await at("jump").locator("summary").click();
    await at("numbers").locator("button").last().click();
    await click("next");
    assert.match(await at("done-note").innerText(), /19 unanswered/);
    await click("finish");
    await at("summary").locator("[data-restart]").click();
    assert.equal(await at("list").textContent(), "");
    assert.equal(await at("answer").inputValue(), "");
    await click("next");
    await click("skip");
    await at("answer").fill("Late night walks");
    await click("finish");
    await page.locator("[data-download]").click();
    const withoutPrivateAnswer = await download(card);
    assert(
      png.equals(withoutPrivateAnswer),
      "Excluding a private answer must render the same PNG as leaving it blank",
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(leaked, []);
    console.log(
      engine.name(),
      width,
      "private draft, recovery, selection, card and navigation passed",
    );
  } finally {
    await browser.close();
  }
}
