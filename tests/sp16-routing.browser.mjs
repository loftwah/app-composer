import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { readFileSync } from "node:fs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4321";
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const input = { name: "Return", id: "return" };
      window.events = [];
      const port = {
        name: "Send",
        id: "send",
        send: (data, time) => events.push([data, time]),
      };
      let denied = true;
      window.receive = (...data) => input.onmidimessage({ data });
      Object.defineProperty(navigator, "requestMIDIAccess", {
        value: async () => {
          if (denied) {
            denied = false;
            throw Error("Denied");
          }
          return {
            inputs: new Map([[input.id, input]]),
            outputs: new Map([
              [port.id, port],
              ["same", { ...port, id: "same", name: "Return" }],
            ]),
          };
        },
      });
    });
    await page.goto(new URL("/sp16/", base).href);
    const el = (k) => page.locator("#sp-" + k),
      cmd = (k) =>
        page
          .locator('[data-do="' + k + '"]')
          .first()
          .click();
    await page.locator("[data-view=midi]").first().click();
    await cmd("connect");
    await page.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("access"),
    );
    await cmd("connect");
    await el("out").selectOption("send");
    assert.equal(await el("out").locator("option").count(), 2);
    await el("mode").selectOption("Both");
    await el("sync").selectOption("Send");
    assert.equal(await el("thru").isChecked(), false);
    await el("smf").setInputFiles("public/drum-machines/daw/Four-bars.mid");
    await el("commitBeat").click();
    await page.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("loaded"),
    );
    assert.match(
      await el("report").textContent(),
      /48 notes · 4 bars · 92 BPM · 0 skipped/,
    );
    await el("smf").setInputFiles({
      name: "bad.mid",
      mimeType: "audio/midi",
      buffer: readFileSync("public/drum-machines/daw/Four-bars.mid").slice(
        0,
        -4,
      ),
    });
    await page.waitForFunction(() =>
      document
        .querySelector("#sp-report")
        .textContent.includes("Check the file"),
    );
    assert(await el("commitBeat").isDisabled());
    await page.evaluate(() => {
      events.length = 0;
      document.querySelector('[data-do="play"]').click();
    });
    await page.waitForFunction(() => events.some(([d]) => d[0] === 248));
    await page.evaluate(() =>
      document.querySelector('[data-do="stop"]').click(),
    );
    const sent = await page.evaluate(() => events.map(([d]) => d));
    assert(sent.some((d) => d[0] === 250));
    assert(sent.some((d) => d[0] === 252));
    assert.equal(sent.filter((d) => d[0] === 248).length % 6, 0);
    assert(sent.some((d) => d.join() === "153,36,110"));
    assert(sent.some((d) => d.join() === "137,36,0"));
    await el("sync").selectOption("Follow");
    await page.evaluate(() => {
      events.length = 0;
      receive(242, 4, 0);
      receive(251);
      receive(248);
    });
    await page.waitForFunction(() =>
      events.some(([d]) => d.join() === "153,38,102"),
    );
    await page.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("Clock lost"),
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    await el("sync").selectOption("Internal");
    await page.evaluate(() => {
      events.length = 0;
    });
    await el("once").click();
    await page.waitForFunction(
      () => document.querySelector("#sp-lcd span").textContent.includes("STOP"),
      null,
      { timeout: 17000 },
    );
    const hits = await page.evaluate(() =>
      events.filter(([d]) => d[0] === 153),
    );
    assert.equal(hits.length, 48);
    assert.deepEqual(hits.at(-1)[0], [153, 38, 102]);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "denial, channel, maps, bad file, send, seek, follow and timeout passed",
    );
  } finally {
    await browser.close();
  }
}
