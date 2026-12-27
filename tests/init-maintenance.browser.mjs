import assert from "node:assert/strict";
import { promptModule } from "../src/lib/prompt-library.ts";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 890 },
      hasTouch: width < 500,
      isMobile: width < 500,
      ...(width === 1440
        ? { permissions: ["clipboard-read", "clipboard-write"] }
        : {}),
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (width < 500)
      await page.addInitScript(() =>
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: () => Promise.reject(new Error("Denied")) },
        }),
      );
    await page.goto(new URL("/init?agent=codex", process.argv[2]).href);
    await page.waitForSelector("#init-form:not([inert])");
    const field = (name) => page.locator('[name="' + name + '"]');
    const copy = page.locator("[data-maintenance-copy]");
    const preview = page.locator("[data-maintenance-preview]");
    const status = page.locator("[data-maintenance-status]");
    const note = page.locator("#maintenance-focus");
    const title = "Fictional lanterns";
    const focus = "The ferry booking button opens on a phone.";
    await field("title").fill(title);
    await field("intro").fill("Private detail omitted from task");
    await page.locator('a[href="#maintenance-field"]').click();
    for (const id of [
      "health",
      "accessibility",
      "updates",
      "costs",
      "verify",
    ]) {
      await field("maintenanceTask").selectOption(id);
      if (id === "health") {
        await field("maintenanceJourney").selectOption("enquiry/v1");
        assert.match(await preview.textContent(), /notification acceptance/);
        await field("maintenanceJourney").selectOption("postcard-form/v1");
        assert.match(await preview.textContent(), /missing form even on HTTP 200/);
      } else assert.equal(await field("maintenanceJourney").isVisible(), false);
      const item = promptModule(id);
      const period = page.locator("#maintenance-period");
      assert.equal(await period.isVisible(), id === "costs");
      if (id === "costs") {
        await note.fill("Storage grew after the festival");
        await period.fill("Last two full months");
        await copy.click();
        const request = await preview.textContent();
        assert.match(request, /Storage grew after the festival/);
        assert.match(request, /Last two full months/);
        assert.match(request, /Never invent savings/);
        if (width === 1440) {
          await status.filter({ hasText: "Task copied" }).waitFor();
          assert.equal(
            await page.evaluate(() => navigator.clipboard.readText()),
            request,
          );
        } else {
          await status.filter({ hasText: "Select and copy" }).waitFor();
          await page.locator("#maintenance-once summary").click();
        }
      } else
        assert.doesNotMatch(
          await preview.textContent(),
          /Last two full months/,
        );
      const text = await preview.textContent();
      assert.ok(text.includes(item.task));
      assert.ok(text.includes("Codex"));
      assert.ok(text.includes(title));
      assert.doesNotMatch(
        text,
        /Private detail|Build and deploy|Specification \(version/,
      );
      assert.equal(
        await page.locator("#maintenance-task-link").getAttribute("href"),
        "/prompts#" + id,
      );
      assert.equal(
        await page.locator("#maintenance-task-link").getAttribute("target"),
        "_blank",
      );
    }
    await copy.click();
    assert.ok(await note.evaluate((e) => e === document.activeElement));
    await note.fill(focus);
    await page.locator("#save-draft").click();
    assert.equal(
      JSON.parse(await page.locator("#spec").textContent()).maintenance.scope,
      "assess",
    );
    assert.ok(!(await page.locator("#prompt").textContent()).includes(focus));
    assert.ok(
      !(await page.evaluate(() => JSON.stringify(localStorage))).includes(
        focus,
      ),
    );
    await page.locator("#draft-status").filter({hasText:"Saved on this device"}).waitFor();
    await note.fill(focus + " Test twice.");
    assert.equal(
      await page.locator("#draft-status").innerText(),
      "Saved on this device",
    );
    await note.fill(focus);
    await field("maintenanceTask").selectOption("health");
    assert.equal(await note.inputValue(), "");
    await field("maintenanceTask").selectOption("verify");
    assert.equal(await note.inputValue(), focus);
    await field("maintenanceScope").selectOption("prepare");
    const text = await preview.textContent();
    assert.ok(text.includes(focus));
    assert.match(text, /Draft the smallest fixes.*Do not apply/);
    if (process.env.REVIEW)
      await page
        .locator("#maintenance-field")
        .screenshot({ path: process.env.REVIEW + width + ".png" });
    if (width < 500) {
      await copy.tap();
      await status.filter({ hasText: "Select and copy" }).waitFor();
      assert.equal(await page.evaluate(() => getSelection().toString()), text);
    } else {
      await copy.click();
      await status.filter({ hasText: "Task copied" }).waitFor();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        text,
      );
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: () =>
              new Promise((resolve) => {
                window.done = resolve;
              }),
          },
        }),
      );
      await note.fill("One more check");
      await copy.click();
      await note.fill("Later edit");
      await page.evaluate(() => window.done());
      assert.equal(await status.innerText(), "");
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await page.reload();
    await page.waitForSelector("#init-form:not([inert])");
    assert.equal(await note.inputValue(), "");
    assert.equal(await field("maintenanceTask").inputValue(), "verify");
    await field("maintenanceTask").selectOption("health");
    await field("maintenanceJourney").selectOption("enquiry/v1");
    await page.click("#save-draft");
    await page.locator("#draft-status").filter({hasText:"Saved on this device"}).waitFor();
    await page.reload();
    await page.waitForSelector("#init-form:not([inert])");
    assert.equal(await field("maintenanceJourney").inputValue(), "enquiry/v1");
    assert.match(await page.locator("#prompt").textContent(), /notification acceptance/);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "5 tasks, copy scope, temporary notes, re-open and",
      width < 500 ? "manual copy" : "native clipboard + stale response",
      "passed",
    );
  } finally {
    await browser.close();
  }
}
