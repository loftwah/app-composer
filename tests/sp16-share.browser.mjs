import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { skins } from "../public/sp16/skins.js";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4378/spin";
const dir = process.env.SP16_PROOF;
if (dir) await mkdir(dir, { recursive: true });
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({
      viewport: { width: 1366, height: 900 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (t) => (window.copied = t) },
      });
      Object.defineProperty(navigator, "share", {
        value: async (data) => {
          window.lastShare = data;
        },
      });
      Object.defineProperty(navigator, "canShare", { value: () => true });
    });
    await p.goto(base + "?sp16=1", { waitUntil: "domcontentloaded" });
    const r = p.locator("#sp16[open]");
    const tab = (v) => r.locator('[data-view="' + v + '"]').click();
    const act = (v) => r.locator('[data-do="' + v + '"]').click();
    const photo = async (name) => {
      if (dir)
        await p.screenshot({
          path: dir + "/" + engine.name() + "-" + name + ".png",
        });
    };
    await tab("skins");
    await p.evaluate(() => document.fonts.ready);
    const bounds = () =>
      r.evaluate((root) =>
        [root, ...root.querySelectorAll("[data-hit],.sp-mix,.sp-top")].map(
          (n) => {
            const { x, y, width, height } = n.getBoundingClientRect();
            return [x, y, width, height];
          },
        ),
      );
    assert.equal(
      await r.locator(".sp-head [data-view=beats] + [data-view=share]").count(),
      1,
    );
    assert.equal(
      await r
        .locator("[data-page=skins]")
        .getByRole("button", { name: /share|copy|export/i })
        .count(),
      0,
    );
    assert.equal(
      await r.locator("[data-page=share] [data-do=share]").count(),
      1,
    );
    const thumbnails = await r
      .locator("#sp-wraps button")
      .evaluateAll((nodes) =>
        nodes.map((n) => {
          const s = getComputedStyle(n);
          return s.backgroundImage.includes("url(")
            ? s.backgroundImage + s.backgroundPosition
            : "";
        }),
      );
    assert.ok(thumbnails.every(Boolean));
    assert.equal(new Set(thumbnails).size, skins.length);
    const before = await bounds();
    for (const s of skins) {
      await r.locator("#sp-finish").selectOption(s.name);
      if (s.index >= 0)
        await p.evaluate(async (i) => {
          const img = new Image();
          img.src = "/sp16/skin-" + i + ".webp";
          await img.decode();
        }, s.index);
      assert.deepEqual(await bounds(), before, "Case moved " + s.name);
      assert.equal(await r.getAttribute("data-finish"), s.name);
      await photo(s.slug);
    }
    await r.locator("#sp-finish").selectOption("Protektahz");
    await tab("share");
    await act("share");
    await p.waitForFunction(() => window.copied);
    const short = await p.evaluate(() => window.copied);
    assert.ok(short.includes("skin=protektahz") && short.length < 100);
    await r.locator("#sp-kit").selectOption("17");
    await tab("pads");
    await act("copy");
    await r.locator("#sp-song").fill("ABBA");
    await act("chain");
    await r.locator('[data-var="drumVolume"]').evaluate((n) => {
      n.value = 0.37;
      n.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await tab("fx");
    await r.locator('[data-fx="echo"]').click();
    await tab("beats");
    await r.locator("#sp-name").fill("PrivateName");
    await tab("share");
    await r.locator("#sp-cover:visible").waitFor();
    await act("native");
    const data = await p.evaluate(() => window.lastShare);
    assert.ok(
      data.url.includes("#beat=") && data.url.includes("skin=protektahz"),
    );
    await act("caption");
    const caption = await p.evaluate(() => window.copied);
    assert.ok(caption.endsWith(data.url) && !caption.includes("PrivateName"));
    for (const [format, w, h] of [
      ["square", 1080, 1080],
      ["story", 1080, 1920],
      ["wide", 1200, 630],
    ]) {
      await r.locator("#sp-format").selectOption(format);
      await p.waitForFunction(
        ([width, height]) => {
          const img = document.querySelector("#sp-cover");
          return img?.naturalWidth === width && img.naturalHeight === height;
        },
        [w, h],
      );
      const pending = p.waitForEvent("download");
      await act("poster");
      const d = await pending;
      assert.equal(d.suggestedFilename(), "SP-16-" + format + ".png");
      const bytes = await readFile(await d.path());
      assert.equal(bytes.readUInt32BE(16), w);
      assert.equal(bytes.readUInt32BE(20), h);
      if (dir)
        await d.saveAs(dir + "/" + engine.name() + "-share-" + format + ".png");
    }
    await act("sendCard");
    assert.equal(
      await p.evaluate(() => window.lastShare.files[0].type),
      "image/png",
    );
    await photo("social");
    const q = await b.newPage({ viewport: { width: 390, height: 844 } });
    q.setDefaultTimeout(10000);
    await q.goto(data.url, { waitUntil: "domcontentloaded" });
    await q.locator("#sp16[open]").waitFor();
    assert.equal(
      await q.locator("#sp16").getAttribute("data-finish"),
      "Protektahz",
    );
    assert.equal(await q.locator("#sp-kit").inputValue(), "17");
    assert.equal(await q.locator("#sp-song").inputValue(), "ABBA");
    assert.equal(
      await q.locator('[data-var="drumVolume"]').inputValue(),
      "0.37",
    );
    assert.match(await q.locator("#sp-lcd").innerText(), /echo/);
    assert.match(
      await q
        .locator('meta[property="og:image"]')
        .first()
        .getAttribute("content"),
      /protektahz.jpg/,
    );
    if (dir)
      await q.screenshot({
        path: dir + "/" + engine.name() + "-shared-phone.png",
      });
    await q.locator('#sp16 [data-do="play"]').click();
    assert.equal(
      await q.locator('#sp16 [data-do="play"]').getAttribute("aria-pressed"),
      "true",
    );
    await q.close();
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      short,
      data.url.length,
      "edited link, fresh phone receiver, 11 finishes, 3 PNGs, mock share and clipboard passed",
    );
  } finally {
    await b.close();
  }
}
