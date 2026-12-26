const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
import assert from "node:assert/strict";
const url = process.argv[2];
for (const [engine, w] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({
      viewport: { width: w, height: 800 },
      hasTouch: w < 500,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(6800);
    const edit = () => p.click("[data-edit-choices]");
    const rows = () =>
      p
        .locator("[data-choices-list] input[type=checkbox]")
        .evaluateAll((es) => es.map((e) => e.checked));
    const search = p.locator("[data-choice-search]");
    const resume = p.locator("[data-resume-draft]");
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await p.locator("[data-spin-hub]:enabled").waitFor();
    await edit();
    // In a light editor the wheel’s white play controls disappear on the list.
    for (const colorScheme of ["light", "dark"]) {
      await p.emulateMedia({ colorScheme });
      const remove = p.locator(".choice-list li > button:visible").first();
      await remove.waitFor();
      assert.ok(
        await remove.evaluate(
          (button) =>
            getComputedStyle(button).color ===
            getComputedStyle(button.parentElement).color,
        ),
        colorScheme + " choice controls inherit the row colour",
      );
    }
    await p.click(".choice-editor summary");
    await p.fill(
      "textarea[name=paste]",
      Array.from(
        { length: 16 },
        (_, i) => (i < 9 ? "Soup " : "Salad ") + i,
      ).join("\n"),
    );
    await p.click("[data-replace-choices]");
    await p.click(".choice-editor summary");
    // Editing only the heading must not redraw an unchanged dial. Count
    // synchronous clears so a late icon load is free to paint between edits.
    const edits = await p.evaluate(() => {
      const question = document.querySelector('[name="question"]');
      const ctx = document.querySelector("[data-wheel]").getContext("2d");
      const clear = ctx.clearRect;
      let paints = 0;
      ctx.clearRect = function (...args) {
        paints++;
        return clear.apply(this, args);
      };
      try {
        return ["", "Which dish?"].map((text) => {
          question.value = text;
          question.dispatchEvent(new Event("input", { bubbles: true }));
          return [
            paints,
            document.querySelector("[data-spin-now]").disabled,
            document.querySelector("[data-spin-heading]").textContent,
          ];
        });
      } finally {
        ctx.clearRect = clear;
      }
    });
    assert.deepEqual(edits, [
      [0, true, "What should we pick?"],
      [0, false, "Which dish?"],
    ]);
    const first = p.locator("[data-choices-list] li").first();
    const original = await first.elementHandle();
    await search.fill("s");
    assert(await original.evaluate((row) => row.isConnected));
    assert(await p.locator("[data-filter-count]").isVisible());
    await search.press("a");
    const salad = await first.elementHandle();
    await search.press("l");
    assert(await salad.evaluate((row) => row.isConnected));
    assert(await search.evaluate((field) => field === document.activeElement));

    // Equal counts can still refer to different choices.
    await search.fill("soup 1");
    await search.fill("soup 2");
    await first.getByRole("checkbox", { name: "Include Soup 2" }).press("Space");
    await search.fill("");
    assert.deepEqual(await rows(), Array.from({ length: 16 }, (_, i) => i !== 2));
    await p.getByRole("checkbox", { name: "Include Soup 2" }).press("Space");
    // Filtering hides the soups, but they still occupy the first nine numbers.
    await search.fill("salad");
    const toggle = first.getByRole("checkbox", { name: "Include Salad 9" });
    const held = await toggle.elementHandle();
    const ranks = () =>
      p.locator("[data-choices-list] li label span").allTextContents();
    await toggle.press("Space");
    assert(await held.evaluate((el) => el === document.activeElement));
    assert.equal(await first.getAttribute("data-enabled"), "false");
    assert.deepEqual(await ranks(), ["–", "10", "11", "12", "13", "14", "15"]);
    await toggle.press("Space");
    assert.deepEqual(await ranks(), ["10", "11", "12", "13", "14", "15", "16"]);

    // Editing a match can remove it from the next filtered render.
    await first.getByRole("textbox").fill("Greens");
    await p.getByRole("checkbox", { name: "Include Greens" }).press("Space");
    assert.equal((await rows()).length, 6);
    await search.fill("");
    await p.getByRole("checkbox", { name: "Include Greens" }).press("Space");
    await p.locator('[data-choices-list] li[data-index="9"] input[type="text"]').fill("Salad 9");
    await search.fill("salad");
    await p.click("[data-enable=none]");
    await search.fill("");
    console.log(w, "after deselect", (await rows()).filter(Boolean).length);

    assert.equal((await rows()).filter(Boolean).length, 9);
    await p.click("[data-undo-roster]");
    assert.equal((await rows()).filter(Boolean).length, 16);
    await search.fill("soup");
    await p.click("[data-sample]");
    assert.equal((await rows()).filter(Boolean).length, 6);
    assert(
      await p
        .locator(".wheel-editor")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await search.fill("");
    assert.equal((await rows()).filter(Boolean).length, 13);
    await p.click("[data-undo-roster]");
    await search.fill("unknown");
    assert(await p.locator("[data-enable=none]").isDisabled());
    await search.fill("");
    await p.click(
      "[data-choices-list] li:first-child button[aria-label^=Remove]",
    );
    assert.equal((await rows()).length, 15);
    await p.click("[data-undo-roster]");
    assert.equal((await rows()).length, 16);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("[data-spin-hub]:enabled").waitFor();
    await edit();
    console.log(w, "resume", await resume.isVisible());
    if (await resume.isVisible()) {
      await resume.click();
      console.log(
        "restored",
        (await rows()).length,
        (await rows()).filter(Boolean).length,
      );
    }
    assert.equal((await rows()).filter(Boolean).length, 16);
  } finally {
    await b.close();
  }
}
