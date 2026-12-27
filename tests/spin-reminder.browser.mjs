import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { campaignReminder } from "../src/lib/campaign-reminder.ts";

const event = {
  title: "Spin",
  zone: "America/New_York",
  page: "https://example.test",
};
for (const local of [
  "2030-03-10T02:30",
  "2030-11-03T01:30",
  "2030-02-30T12:00",
]) {
  assert.throws(
    () => campaignReminder({ ...event, local }, new Date("2029-01-01")),
    /Choose|twice/,
  );
}
const root = process.argv[2] || "http://127.0.0.1:4584";
const browser = await launchLayoutBrowser();
try {
  for (const [width, timezoneId, instant] of [
    [320, "Australia/Melbourne", "001500"],
    [390, "Asia/Kolkata", "054500"],
    [1440, "America/New_York", "161500"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 850 },
      timezoneId,
    });
    p.setDefaultTimeout(12000);
    const get = (name) => p.locator("[data-post-" + name + "]");
    await p.goto(
      root + "/share/spin?poster=slots&private=discard#local-wheels",
      { waitUntil: "domcontentloaded" },
    );
    await get("text").fill("Check, it; now🧩\nBEGIN:VEVENT");
    await get("alt").fill("Private image description");
    await get("reminder").locator("summary").press("Enter");
    assert.equal(
      await get("zone").textContent(),
      await p.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    );
    await get("time").fill("2001-01-01T10:00");
    await get("calendar").click();
    await get("reminder-status").filter({ hasText: "future" }).waitFor();
    await get("time").fill("2030-01-08T11:15");
    await get("time").scrollIntoViewIfNeeded();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: "/tmp/spin-remind-" + width + ".png" });
    for (const include of [false, true]) {
      if (include) await get("include").check();
      const pending = p.waitForEvent("download");
      await get("calendar").click();
      const raw = readFileSync(await (await pending).path(), "utf8");
      assert(raw.split("\r\n").every((s) => Buffer.byteLength(s) <= 75));
      const text = raw.replaceAll("\r\n ", "");
      assert(text.includes("DTSTART:20300108T" + instant + "Z"));
      assert(text.includes("/share/spin?poster=slots#local-wheels"));
      assert(!text.includes("private=discard"));
      assert.equal(text.split("\r\nBEGIN:VEVENT").length, 2);
      assert.equal(text.split("\r\nBEGIN:VALARM").length, 2);
      assert(text.includes("CLASS:PRIVATE"));
      assert.equal(text.includes("Private image description"), include);
      assert.equal(
        text.includes("Check\\, it\\; now🧩\\nBEGIN:VEVENT"),
        include,
      );
    }
    await p.locator('[data-prepare="eat-sunbury"]').press("Enter");
    assert.equal(await get("include").isChecked(), false);
    await p.close();
    console.log(width, timezoneId, "private and optional reminders passed");
  }
} finally {
  await browser.close();
}
