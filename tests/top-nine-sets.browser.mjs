// Signed-out manual input benchmark. No live search, uploads or publication.
// node tests/top-nine-sets.browser.mjs http://127.0.0.1:4959 [outputDirectory]
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { unzip } from "../lib/launch-kit/archive.mjs";

const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2]).origin;
const out = process.argv[3];
if (out) await mkdir(out, { recursive: true });
const sha = (data) => createHash("sha256").update(data).digest("hex");
const fixture = async (name) =>
  (await readFile("tests/fixtures/top-nine-" + name + ".tsv", "utf8"))
    .trim()
    .split("\n");
const pc = await fixture("pc-games"),
  consoleGames = await fixture("console-games");
const cases = {
  "PC games": pc,
  "Console games": consoleGames,
  "Video games": [...pc.slice(0, 5), ...consoleGames.slice(0, 4)],
  "TV shows": await fixture("tv"),
  Films: [
    ...(await fixture("films-and-series")).filter(
      (row) => !row.includes("TV series"),
    ),
    "Arrival (2016)",
  ],
  Books: await fixture("books"),
  "Programming textbooks": await fixture("technical-books"),
  Albums: await fixture("albums"),
  Songs: await fixture("songs"),
  Foods: await fixture("foods"),
  Apps: await fixture("apps"),
  "Programming languages": await fixture("languages"),
  Anything: await fixture("anything"),
  Mixed: await fixture("mixed"),
};
async function drill(engine, width, height, names) {
  const browser = await engine.launch();
  const records = [];
  const blocked = { beacon: 0, challenge: 0 };
  try {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 900,
      isMobile: width < 900,
      colorScheme: width === 390 ? "dark" : "light",
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) => {
      const req = r.request();
      const target = new URL(req.url());
      // Block the production performance beacon as well. Fail if the board
      // enters an attempted request, even when the browser never sends it.
      const challenge =
        target.origin === origin &&
        target.pathname.startsWith("/cdn-cgi/challenge-platform/");
      if (
        challenge ||
        target.hostname === "static.cloudflareinsights.com" ||
        (target.origin === origin && target.pathname.startsWith("/cdn-cgi/rum"))
      ) {
        blocked[challenge ? "challenge" : "beacon"]++;
        const body = decodeURIComponent(req.url()) + (req.postData() || "");
        if (
          /example_reader|revised_example|My nine|top-nine-story.png/.test(body)
        )
          errors.push("board in beacon");
        return r.abort();
      }
      if (target.origin !== origin || req.method() !== "GET") {
        errors.push(req.method() + " " + new URL(req.url()).hostname);
        return r.abort();
      }
      return r.continue();
    });
    const el = (name) => p.locator("[data-" + name + "]");
    const titles = () =>
      el("object").evaluateAll((items) => items.map((i) => i.value));
    const file = async (button) => {
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        el(button).click(),
      ]).catch(async (error) => {
        console.error(
          engine.name(),
          button,
          await el("nine-caption-status").textContent(),
          errors,
          await el(button).isDisabled(),
        );
        throw error;
      });
      return readFile(await download.path());
    };
    for (const name of names) {
      const lines = cases[name],
        labels = lines.map((line) => line.split("\t")[0]);
      const key = width + "-" + name.replaceAll(" ", "-");
      const title = "My nine · " + name;
      const skin = String(Object.keys(cases).indexOf(name) % 3);
      await p.goto(origin + "/top-nine");
      await el("nine-preview").waitFor();
      const start = Date.now();
      await el("nine-paste-shortcut").click();
      await el("list-text").fill(lines.join("\n"));
      await el("list-fill").click();
      assert.deepEqual(await titles(), labels);
      const pasteMs = Date.now() - start;
      await el("list-view").click();
      await el("exhibition-title").fill(title);
      assert.equal(
        await p.locator("[data-nine-preview-rank]:visible").count(),
        0,
      );
      await el("nine-arrange").click();
      await el("nine-ranked").press("Space");
      assert.equal(
        await p.locator("[data-nine-preview-rank]:visible").count(),
        9,
      );
      await el("order-index").selectOption("0");
      await el("swap-target").selectOption("8");
      assert(
        (
          await el("swap-target").locator("option").last().textContent()
        ).includes(labels[8]),
      );
      await el("swap-slots").click();
      assert.deepEqual(await titles(), [
        labels[8],
        ...labels.slice(1, 8),
        labels[0],
      ]);
      await el("undo-move").press("Enter");
      assert.deepEqual(await titles(), labels);
      assert(
        await el("order-index").evaluate(
          (node) => node === document.activeElement,
        ),
      );
      await el("nine-back").click();
      await el("nine-options-jump").click();
      await el("byline").fill("@example_reader");
      await el("skin-select").selectOption(skin);
      await p.locator(".nine-drafts summary").click();
      const draft = await file("draft-file-save");
      const saved = JSON.parse(draft);
      assert.deepEqual(saved.items, labels);
      await p.reload();
      await el("nine-preview").waitFor();
      await el("draft-file").setInputFiles({
        name: "review.json",
        mimeType: "application/json",
        buffer: draft,
      });
      await p.waitForFunction(
        (t) => document.querySelector("[data-exhibition-title]").value === t,
        title,
      );
      assert.deepEqual(await titles(), labels);
      assert.equal(await el("byline").inputValue(), "@example_reader");
      assert.equal(await el("skin-select").inputValue(), skin);
      assert(await el("nine-ranked").isChecked());
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await el("nine-options-jump").click();
      const zip = unzip(await file("nine-set"));
      const printableMs = Date.now() - start;
      const text = (name) => Buffer.from(zip.get(name)).toString();
      const manifest = JSON.parse(text("manifest.json"));
      assert.equal(manifest.schema, "composer.top-nine-set/v1");
      assert.deepEqual(
        manifest.images.map((i) => i.format),
        ["square", "portrait", "story"],
      );
      const alt = text("image-description.txt");
      assert(alt.includes(title) && alt.includes("@example_reader"));
      labels.forEach((label, i) =>
        assert(alt.includes("#" + (i + 1) + " " + label)),
      );
      assert(
        text("caption.txt").includes(origin + "/share/experiences/top-nine"),
      );
      assert(!alt.includes("https://"));
      assert.equal(zip.size, 6);
      for (const item of manifest.images) {
        await el("format").selectOption(item.format);
        const png = await file("download");
        assert.equal(png.readUInt32BE(16), 1080);
        assert.equal(
          png.readUInt32BE(20),
          { square: 1080, portrait: 1350, story: 1920 }[item.format],
        );
        assert.equal(sha(png), item.sha256);
        assert(png.equals(zip.get(item.name)));
        if (out)
          await writeFile(out + "/" + key + "-" + item.format + ".png", png);
      }
      if (out)
        await writeFile(
          out + "/" + key + ".json",
          JSON.stringify(
            {
              title,
              skin,
              pasteMs,
              printableMs,
              fixture: sha(lines.join("\n")),
              manifest,
              alt,
            },
            null,
            2,
          ),
        );
      if (name === "PC games") {
        await el("nine-png-preview-button").click();
        const image = el("nine-png-preview-image").locator("img");
        await image.waitFor();
        assert.equal(await image.getAttribute("alt"), alt);
        const preview = await file("nine-png-preview-save");
        assert(preview.equals(zip.get("top-nine-story.png")));
        if (out) await p.screenshot({ path: out + "/" + key + "-preview.png" });
        await el("byline").fill("");
        assert((await image.count()) === 0);
        await el("nine-arrange").click();
        if (out) await p.screenshot({ path: out + "/" + key + "-arrange.png" });
        await el("nine-ranked").uncheck();
        const plain = unzip(await file("nine-set"));
        const description = Buffer.from(
          plain.get("image-description.txt"),
        ).toString();
        assert(
          !description.includes("#1") &&
            !description.includes("@example_reader"),
        );
        assert(!Buffer.from(plain.get("top-nine-story.png")).equals(preview));
        const unexpected = [];
        const late = () => unexpected.push(true);
        p.on("download", late);
        await p.evaluate(() => {
          const original = HTMLCanvasElement.prototype.toBlob;
          HTMLCanvasElement.prototype.toBlob = function (...args) {
            HTMLCanvasElement.prototype.toBlob = original;
            window.finishExport = () => original.apply(this, args);
          };
        });
        await el("nine-set").click();
        await p.waitForFunction(
          () => typeof window.finishExport === "function",
        );
        await el("byline").fill("@revised_example");
        await p.evaluate(() => window.finishExport());
        await el("nine-caption-status")
          .filter({ hasText: "changed" })
          .waitFor();
        p.off("download", late);
        assert.deepEqual(unexpected, []);
        await p.evaluate(
          () => (document.documentElement.style.fontSize = "200%"),
        );
        await el("nine-arrange").click();
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
      }
      assert.deepEqual(errors, []);
      console.log(engine.name(), key, pasteMs, printableMs);
      records.push(printableMs);
    }
  } finally {
    await browser.close();
  }
  console.log(engine.name(), width, "blocked", blocked);
  return records;
}
const names = Object.keys(cases);
await Promise.all([
  drill(webkit, 390, 844, names),
  drill(chromium, 1440, 960, names),
]);
await drill(chromium, 844, 390, [
  "PC games",
  "Programming textbooks",
  "Anything",
]);
