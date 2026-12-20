import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const address = process.argv[2] + "/share/experiences/this-or-that";
for (const [engine, width, count] of [[webkit, 390, 5], [chromium, 320, 9], [chromium, 1440, 11]]) {
  const browser = await engine.launch();
  const errors = [];
  const visit = async () => {
    const page = await browser.newPage({
      viewport: { width, height: 820 }, isMobile: width < 500, hasTouch: width < 500,
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(address);
    await page.waitForSelector("[data-choice]:enabled");
    return page;
  };
  const play = async (page, side) => {
    for (let i = 0; i < count; i++) await page.click('[data-choice="' + side + '"]:visible');
    await page.waitForSelector("[data-tot-save-quiz]:visible");
    assert(await page.locator("[data-tot-blank-copy]").isHidden());
    assert.equal(new URL(page.url()).hash, "");
  };
  try {
    const author = await visit();
    await author.click("[data-tot-custom] summary");
    await author.selectOption("[data-tot-length]", "11");
    const draft = author.locator("[data-tot-custom-prompt]");
    await draft.last().fill("Hidden draft");
    const rows = Array.from({length: count}, (_, i) => ["Trip " + (i+1) + "?", "Window seat", "Aisle seat"]);
    rows[0][0] = "Choose <b>one</b> 🌊";
    await author.click(".tot-paste summary");
    await author.fill("[data-tot-list]", rows.map(row => row.join(" | ")).join("\n"));
    if (count === 11) author.once("dialog", d => d.accept());
    await author.click("[data-tot-fill]");
    await author.locator("[data-tot-custom-photo]").first().setInputFiles({
      name: "private-image.png", mimeType: "image/png",
      buffer: await readFile(new URL("../public/brand/composer-icon-20261022b-32.png", import.meta.url)),
    });
    await author.locator("[data-tot-custom-photo-alt]").first().fill("Private description");
    await author.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async text => { window.message = text; } }, configurable: true,
      });
    });
    await author.click("[data-tot-copy-invite]");
    const message = await author.evaluate(() => window.message);
    assert.equal(message.split("\n")[0], address + "#open-quiz");
    assert.doesNotMatch(message, /Private|Hidden|private-image/);
    // The first request can fail while the newer one is still waiting.
    const stale = await author.evaluate(async () => {
      const jobs = [];
      navigator.clipboard.writeText = () => new Promise((resolve, reject) => jobs.push({resolve, reject}));
      const copy = document.querySelector("[data-tot-copy-invite]");
      const prompt = document.querySelector("[data-tot-custom-prompt]");
      const original = prompt.value;
      prompt.value = "Private revision";
      copy.click();
      prompt.value = original;
      copy.click();
      jobs[0].reject();
      await Promise.resolve();
      jobs[1].resolve();
      await Promise.resolve();
      return Boolean(document.querySelector("[data-tot-custom-form] [data-custom-status] textarea"));
    });
    assert.equal(stale, false);
    const [direct] = await Promise.all([
      author.waitForEvent("download"), author.click("[data-tot-export-quiz]"),
    ]);
    await author.click("[data-tot-custom-form] [type=submit]");
    await play(author, 0);
    // Editing the draft after playing must not change the file a friend gets.
    await author.click("[data-tot-custom] summary");
    await draft.first().fill("Private revision");
    const [download] = await Promise.all([
      author.waitForEvent("download"), author.click("[data-tot-save-quiz]"),
    ]);
    const file = await readFile(await download.path());
    assert.deepEqual(await readFile(await direct.path()), file);
    const blank = JSON.parse(file);
    assert.deepEqual(blank, {
      schema: "composer.this-or-that-draft/2", length: count,
      rows: [...rows, ...Array.from({length: 11-count}, () => ["", "", ""])],
    });

    await author.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error("blocked"); }; });
    await author.click("[data-tot-message]");
    assert.equal(await author.inputValue("[data-tot-quiz-note] textarea"), message);
    const player = await visit();
    await player.goto(address + "#open-quiz");
    await player.reload();
    const paste = player.locator("[data-tot-invite]");
    await paste.fill(message);
    await player.waitForSelector("[data-tot-quiz-start]");
    assert.equal(await player.locator("[data-tot-quiz-preview] b").count(), 0);
    await paste.fill(message.slice(0, message.lastIndexOf("B.")));
    assert(await player.locator("[data-tot-quiz-start]").isHidden());
    await paste.fill(message);
    if (process.env.REVIEW) await player.locator("[data-tot-open]").screenshot({path:process.env.REVIEW + width + "-invite.jpg"});
    await player.click("[data-tot-quiz-start]");
    await play(player, 1);
    assert.deepEqual(await player.locator("[data-reveal-picks] strong").allTextContents(), rows.map(row => row[2]));
    await player.close();
    const friend = await visit();
    await friend.click("[data-choice]:visible");
    const progress = await friend.innerText("[data-tot-progress]");
    await friend.click("[data-tot-custom] summary");
    const ownDraft = friend.locator("[data-tot-custom-prompt]").first();
    await ownDraft.fill("My draft");
    await friend.click("[data-tot-open] summary");
    const open = buffer => friend.setInputFiles("[data-tot-quiz-file]", {
      name: download.suggestedFilename(), mimeType: "application/json", buffer,
    });
    for (const bad of [Buffer.alloc(8193), Buffer.from(JSON.stringify({...blank, picks: [0]}))]) {
      await open(bad);
      await friend.getByText(/Choose a complete This or That quiz/).waitFor();
      assert(await friend.locator("[data-tot-quiz-start]").isHidden());
    }
    await open(file);
    await friend.click("[data-tot-quiz-cancel]");
    assert.equal(await friend.innerText("[data-tot-progress]"), progress);
    await open(file);
    await friend.waitForSelector("[data-tot-quiz-start]");
    assert((await friend.innerText("[data-tot-quiz-preview]")).includes(rows[0][0]));
    assert.equal(await friend.locator("[data-tot-quiz-preview] b").count(), 0);
    assert(await friend.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (process.env.REVIEW) {
      await friend.locator("[data-tot-open]").screenshot({ path: process.env.REVIEW + width + ".jpg" });
      await author.locator("[data-tot-result]").screenshot({ path: process.env.REVIEW + width + "-result.jpg" });
    }
    await friend.locator("[data-tot-quiz-start]").press("Enter");
    await friend.waitForSelector("[data-choice]:focus");
    assert.equal(await ownDraft.inputValue(), "My draft");
    await play(friend, 1);
    assert.deepEqual(await friend.locator("[data-reveal-picks] strong").allTextContents(), rows.map(row => row[2]));
    await friend.click("[data-tot-open] summary");
    await open(file);
    friend.once("dialog", d => d.accept());
    await friend.click("[data-tot-quiz-edit]");
    assert.equal(await ownDraft.inputValue(), rows[0][0]);
    assert.equal(await friend.locator("[data-reveal-picks] li").count(), count);
    assert.deepEqual(errors, []);
    console.log(width, count, "question-only chat and file transfer, invalid files, cancel, keyboard and independent replay passed");
  } finally {
    await browser.close();
  }
}
