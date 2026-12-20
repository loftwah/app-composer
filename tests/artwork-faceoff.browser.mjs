import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4472";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch(
    engine === webkit
      ? { executablePath: process.env.WEBKIT_PATH }
      : { channel: "chrome" },
  );
  try {
    const opts = {
      viewport: { width, height: 812 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
    };
    const p = await browser.newPage(opts);
    p.setDefaultTimeout(16000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await p.goto(base + "/share/face-off", { waitUntil: "domcontentloaded" });
    const ready = async (page) => page.waitForSelector(".pick:enabled");
    await ready(p);
    assert.equal(await p.locator(".match-sets a").count(), 10);
    await p.click("#zoom");
    await p.click("#swap");
    assert.equal(await p.textContent("#inspect-title"), "Artwork B");
    assert.equal(
      await p.getAttribute("#expanded img", "src"),
      await p.locator(".pick img").last().getAttribute("src"),
    );
    await p.keyboard.press("Escape");
    await p.waitForSelector("#inspect",{state:"hidden"});
    assert.equal(
      await p.locator("#zoom").evaluate((el) => el === document.activeElement),
      true,
    );
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll(".pick img")].every(
            (i) =>
              i.clientWidth <= i.parentElement.clientWidth + 1 &&
              i.clientHeight <= i.parentElement.clientHeight + 1,
          ),
      ),
    );
    if (process.env.CAPTURE)
      await p.screenshot({ path: process.env.CAPTURE + width + ".png" });
    await p.locator(".pick").first().press("Enter");
    await ready(p);
    const shown = await p.locator(".pick img").first().getAttribute("src");
    await p.reload({ waitUntil: "domcontentloaded" });
    await ready(p);
    assert.equal(
      await p.locator(".pick img").first().getAttribute("src"),
      shown,
    );
    assert.match(await p.textContent("#round"), /2 of 6/);
    await p.click("#undo");
    await ready(p);
    for (let i = 0; i < 6; i++) await p.click("#tie");
    assert.equal(await p.locator("#outcome li").count(), 4);
    assert.deepEqual(
      await p.locator("#outcome li strong").allTextContents(),
      Array(4).fill("#1"),
    );
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#export"),
    ]);
    const data = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.deepEqual(data.votes, Array(6).fill(null));
    await p.click("#copy");
    await p.waitForSelector("input[readonly]");
    const url = await p.inputValue("input[readonly]");
    assert.deepEqual(
      [...new URL(url).searchParams.keys()],
      ["board", "look", "v"],
    );
    const q = await browser.newPage(opts);
    q.setDefaultTimeout(16000);
    q.on("pageerror", (e) => errors.push(e.message));
    await q.goto(url, { waitUntil: "domcontentloaded" });
    await ready(q);
    assert.match(await q.textContent("#round"), /1 of 6/);
    for (let i = 0; i < 6; i++)
      await q.locator(".pick:enabled").first().click();
    const upload = q.locator("input[type=file]");
    await upload.setInputFiles(await download.path());
    await q.waitForSelector("#agreement h3");
    assert.match(await q.textContent("#agreement h3"), /0 of 6/);
    await upload.setInputFiles({
      name: "wrong.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...data, key: "other" })),
    });
    await q.waitForFunction(() =>
      document.querySelector("#agreement").textContent.includes("exact round"),
    );
    assert.equal(await q.locator("#outcome li").count(), 4);
    await q.click("#undo");
    await ready(q);
    assert.match(await q.textContent("#round"), /6 of 6/);
    await q.goto(url + "a", { waitUntil: "domcontentloaded" });
    await q.waitForSelector(".face [role=alert]");
    await q.goto(base + "/share", { waitUntil: "domcontentloaded" });
    for (let i = 0; i < 2; i++) await q.locator("[data-pin]").nth(i).click();
    await q.click(".open-board");
    await q.click("[data-face-off]");
    await ready(q);
    assert.match(await q.textContent("#round"), /1 of 1/);
    await q.click("#tie");
    assert.equal(await q.locator("#outcome li").count(), 2);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "six pairs, recovery, blank challenge, file comparison, revision refusal and gallery handoff passed",
    );
  } finally {
    await browser.close();
  }
}
