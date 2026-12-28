// Pass a local static server root. Optional third argument is the fictional
// Weekender WXR from the disposable lab. Never supply a customer export.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const target = new URL("/migration-map/", process.argv[2]);
if (!["localhost", "127.0.0.1"].includes(target.hostname))
  throw Error("Use a local server.");
for (const [engine, width, scheme, scale] of [
  [chromium, 1440, "light", 1],
  [webkit, 390, "dark", 1],
  [chromium, 320, "dark", 2],
  [webkit, 1280, "light", 2],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: width < 600,
      isMobile: width < 600,
      colorScheme: scheme,
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(4500);
    const dialogs = [],
      errors = [],
      requests = [];
    page.on("dialog", (d) =>
      dialogs.shift() === false ? d.dismiss() : d.accept(),
    );
    page.on("pageerror", (e) => errors.push(e.name));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.origin !== target.origin ||
        !url.pathname.startsWith(target.pathname) ||
        url.search ||
        route.request().method() !== "GET"
      ) {
        requests.push("unexpected");
        return route.abort();
      }
      requests.push(url.pathname);
      return route.continue();
    });
    await page.goto(target.href);
    const id = (name) => page.locator("#" + name);
    const act = async (locator) =>
      width < 600 ? locator.tap() : locator.press("Enter");
    const download = async (name) => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        act(id(name)),
      ]);
      return readFileSync(await file.path(), "utf8");
    };
    const upload = async (name, body) =>
      id("file").setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(body),
      });
    const fits = async () =>
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            [...document.querySelectorAll("#list button")].every(
              (button) => button.scrollHeight <= button.clientHeight + 1,
            ),
        ),
      );
    await id("list").getByRole("button").first().waitFor();
    assert(!requests.includes("unexpected"));
    const baseline = requests.length;
    await page.context().setOffline(true);
    if (scale === 2)
      await page.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
    await fits();
    assert(await id("bulk").isDisabled());
    if (process.env.REVIEW)
      await page.screenshot({
        path: process.env.REVIEW + width + "-before.png",
        fullPage: true,
      });
    await act(id("list").getByRole("button").nth(2));
    await id("to").fill("/about/editorial-policy/");
    assert(await id("to").evaluate((el) => el === document.activeElement));
    await act(id("list").getByRole("button").nth(3));
    await id("action").selectOption("exclude");
    await id("reason").fill("Handle the WordPress ID in the Worker.");
    await act(id("up"));
    assert(await id("bulk").isEnabled());
    const csv = await download("bulk");
    assert.equal(csv.split("\r\n").length, 3);
    assert(csv.includes("/about/editorial-policy/"));
    assert(!csv.includes("?p=123"));
    const saved = await download("plan");
    const report = JSON.parse(await download("report"));
    assert.equal(
      report.planSHA256,
      createHash("sha256").update(saved).digest("hex"),
    );
    assert.deepEqual(report.plan, JSON.parse(saved));
    assert.equal(report.review.counts.exclude, 1);
    assert.equal(report.plan.rows[2].id, 4);
    await id("import").locator("summary").click();
    await upload("bad.json", '{"version":"unsupported"}');
    await id("notice").filter({ hasText: "unchanged" }).waitFor();
    assert.equal(await download("plan"), saved);
    dialogs.push(false);
    await upload("declined.csv", "from,to\n/old,/new");
    await id("notice").filter({ hasText: "cancelled" }).waitFor();
    assert.equal(await download("plan"), saved);
    await upload("new.csv", "from,to\n/old,/new");
    await id("counts").filter({ hasText: "1 entry" }).waitFor();
    await id("import").locator("summary").click();
    await upload("plan.json", saved);
    await id("counts").filter({ hasText: "5 entries" }).waitFor();
    assert.equal(await download("bulk"), csv);
    await fits();
    if (process.env.REVIEW)
      await page.screenshot({
        path: process.env.REVIEW + width + "-after.png",
        fullPage: true,
      });
    if (process.argv[3]) {
      await id("import").locator("summary").click();
      await upload("invalid.xml", "<!DOCTYPE rss><rss/>");
      await id("notice").filter({ hasText: "unchanged" }).waitFor();
      assert.equal(await download("plan"), saved);
      await upload("weekender.xml", readFileSync(process.argv[3]));
      await id("origin").filter({ hasText: "WordPress links" }).waitFor();
      const inventory = JSON.parse(await download("plan"));
      assert.equal(inventory.rows.length, 7);
      assert(inventory.rows.every((row) => row.current.action === "review"));
      assert(await id("bulk").isDisabled());
      await fits();
    }
    const item = (type, status, slug, password = "") =>
      `<item><wp:post_type>${type}</wp:post_type><wp:status>${status}</wp:status><wp:post_password>${password}</wp:post_password><link>https://fiction.example/${slug}/</link></item>`;
    const custom = `<rss xmlns:wp="http://wordpress.org/export/1.2/"><channel><wp:wxr_version>1.2</wp:wxr_version><wp:base_blog_url>https://fiction.example</wp:base_blog_url>
    ${item("event", "publish", "festival")}${item("event", "private", "hidden")}${item("event", "publish", "secret", "locked")}${item("attachment", "inherit", "hidden-file")}
    </channel></rss>`;
    await id("reason").fill("Keep this unsaved edit");
    await id("import").locator("summary").click();
    for (const types of ["", "attachment", "event, missing"]) {
      await id("types").fill(types);
      await upload("events.xml", custom);
      await id("notice").filter({ hasText: "unchanged" }).waitFor();
      assert.equal(await id("reason").inputValue(), "Keep this unsaved edit");
    }
    await id("types").fill("event");
    await upload("events.xml", custom);
    await id("origin").filter({ hasText: "1 of 4 items selected" }).waitFor();
    assert.match(
      await id("origin").innerText(),
      /attachments 1 · private 1 · protected 1/,
    );
    const chosen = await download("plan");
    assert.doesNotMatch(chosen, /hidden|secret|locked/);
    assert.match(chosen, /published event link/);
    assert.equal(
      JSON.parse(chosen).rows[0].current.from,
      "https://fiction.example/festival/",
    );
    assert.equal(await id("types").inputValue(), "");
    await fits();
    if (process.env.REVIEW)
      await page.screenshot({
        path: process.env.REVIEW + width + "-custom.png",
      });
    assert.deepEqual(errors, []);
    assert.equal(requests.length, baseline);
    console.log(
      engine.name(),
      width,
      scheme,
      scale,
      "CSV, plan, hash, cancellation, restore, offline imports, no network after load",
      process.argv[3] ? "and 7 Weekender links" : "",
    );
  } finally {
    await browser.close();
  }
}
