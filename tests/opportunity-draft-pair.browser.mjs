import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin = process.argv[2] || "http://127.0.0.1:4321";
await Promise.all(
  [
    [chromium, 1366],
    [webkit, 390],
    [chromium, 320],
  ].map(async ([engine, width]) => {
    const b = await engine.launch();
    try {
      const p = await b.newPage({ viewport: { width, height: 870 } });
      p.setDefaultTimeout(18000);
      const open = async () => {
        await p.goto(origin + "/opportunities/twilio-voice-ai?qa=round-seven", {
          waitUntil: "domcontentloaded",
        });
        await p.locator("article details:has(#plan) summary").press("Enter");
        await p.locator("#download-plan").waitFor();
      };
      await open();
      const draft = p.locator("#plan"),
        other = p.locator("#other-plan");
      const read = async (id) => {
        const [d] = await Promise.all([
          p.waitForEvent("download"),
          p.locator(id).press("Enter"),
        ]);
        return JSON.parse(await readFile(await d.path()));
      };
      const load = async (obj) => {
        await p
          .locator("#open-plan")
          .setInputFiles({
            name: "private.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(obj)),
          });
        await p.waitForFunction(
          () => !document.querySelector("#open-plan").disabled,
        );
      };
      const response = await p.request.get(origin + "/opportunities/data.json?id=twilio-voice-ai&show=all");
      const [listing] = (await response.json()).items;
      assert.deepEqual(listing.draft, await read("#download-plan"));
      await load({ ...listing.draft, text: "Agent suggestion for a fictional pitch" });
      assert.equal(await other.inputValue(), "Agent suggestion for a fictional pitch");
      assert.equal(await draft.inputValue(), listing.draft.text);
      await open();
      const old = {
        ...(await read("#download-plan")),
        text: "Fictional first pitch",
        checked: "2026-01-02",
      };
      await draft.fill("Second take");
      await load(old);
      await p.locator("#swap-plan").click();
      await draft.fill("First pitch revised");
      const single = await read("#download-plan");
      assert.equal(single.checked, old.checked);
      assert.equal(single.text, "First pitch revised");
      assert.equal(await other.inputValue(), "Second take");
      const warning = (
        await p.locator("article details:has(#plan)").innerText()
      ).includes("2026-01-02");
      assert(warning);
      const pair = await read("#download-both");
      await open();
      await draft.fill("Unsaved third take");
      p.once("dialog", (d) => d.dismiss());
      await load(pair);
      assert.equal(await draft.inputValue(), "Unsaved third take");
      p.once("dialog", (d) => d.accept());
      await load(pair);
      assert.equal(await draft.inputValue(), single.text);
      assert.equal(await other.inputValue(), "Second take");
      assert.deepEqual(await read("#download-both"), pair);
      for (const wrong of [
        { ...pair, listing: "other" },
        { ...pair, other: { checked: "2026-02-30", text: "broken" } },
        { ...pair, other: null },
      ]) {
        await load(wrong);
        assert.deepEqual(await read("#download-both"), pair);
      }
      await p.locator("#swap-plan").click();
      assert.equal(await draft.inputValue(), "Second take");
      assert.equal(await other.inputValue(), single.text);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await p.locator("#download-both").scrollIntoViewIfNeeded();
      console.log(
        width,
        "two versions, dates, cancel, reload, three refusals, swap, single compatible",
      );
    } finally {
      await b.close();
    }
  }),
);
