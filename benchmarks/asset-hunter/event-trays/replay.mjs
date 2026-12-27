import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
// Run in the Dock Drop checkout with its locked Playwright installation.
const { chromium } = createRequire(resolve("package.json"))("playwright");
const out = process.env.DOCK_PROOF_DIR
  ? resolve(process.env.DOCK_PROOF_DIR) + "/"
  : (await fs.mkdtemp(resolve(tmpdir(), "event-trays-"))) + "/";
await fs.mkdir(out, { recursive: true });
const studio = "https://maestro.loftwah.com",
  game = "https://composer-dock-drop.loftwah.workers.dev";
const digest = (b) => createHash("sha256").update(b).digest("hex");
const data = async (url) => {
  const r = await fetch(url);
  assert.equal(r.status, 200);
  return r.json();
};
const ids = async () =>
  Promise.all(
    [studio, game].map(
      async (origin) => (await data(origin + "/build.json")).commit,
    ),
  );
const builds = await ids();
assert.ok(builds.every((s) => /^[a-f0-9]{40}$/.test(s)));
if (process.argv[2]) assert.equal(builds[0], process.argv[2]);
if (process.argv[3]) assert.equal(builds[1], process.argv[3]);
const recipe = await data(studio + "/diagrams/event-trays/recipe.json");
assert.equal(recipe.id, "event-trays");
assert.equal(recipe.revision, 1);
const report = {
  builds,
  recipe: [recipe.id, recipe.revision],
  started: new Date().toISOString(),
  runs: [],
};
const browser = await chromium.launch();
report.browser = browser.version();
const main = {
  title: "Moss · Load A",
  intro:
    "Fern landed A. Now land Moss’s A on its own barge. Drop when the edges line up.",
  sound: "silent",
  credit: "Maestro · event-trays v1",
  score: "points",
};
const cases = {
  freight: {
    ...main,
    theme: "sunset",
    layout: "freight",
    pace: "steady",
    rescue: "three",
  },
  ice: { ...main, theme: "polar", layout: "ice", pace: "rush", rescue: "two" },
};
async function download(page, selector, file) {
  const [save] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(selector).click(),
  ]);
  await save.saveAs(out + file);
  return fs.readFile(out + file);
}
const shot = (page, name) =>
  page.screenshot({ path: out + name + ".png", animations: "disabled" });
const route = (s) => ({ version: 1, app: "dock-drop", settings: s });
const damaged = {
  name: "bad.json",
  mimeType: "application/json",
  buffer: Buffer.from('{"version":1,"app":"dock-drop","settings":{}}'),
};
try {
  for (const w of [390, 1366]) {
    const phone = w === 390,
      options = {
        viewport: { width: w, height: phone ? 844 : 830 },
        hasTouch: phone,
        isMobile: phone,
      };
    for (const [id, spec] of Object.entries(cases)) {
      const key = id + "-" + w;
      console.log(key, builds);
      const edit = await browser.newPage(options);
      edit.setDefaultTimeout(12000);
      await edit.goto(studio + "/init/dock-drop");
      await edit.locator('[data-route="' + spec.theme + '"]').click();
      const field = (n) => edit.locator('#route [name="' + n + '"]');
      for (const [n, v] of Object.entries(spec)) {
        if (["title", "intro", "credit"].includes(n)) await field(n).fill(v);
        else await field(n).selectOption(v);
      }
      const link = async () =>
        new URL(await edit.locator("#try").getAttribute("href"));
      const url = await link();
      assert.equal(url.origin, game);
      assert.deepEqual(
        JSON.parse(decodeURIComponent(url.hash.slice(1))),
        route(spec),
      );
      const file = id + ".json";
      const bytes = await download(edit, "#save", file);
      assert.deepEqual(JSON.parse(bytes), route(spec));
      const rules = await edit.locator("#rules").innerText();
      await shot(edit, key + "-init");
      await field("title").fill("Fern · Load A");
      await edit.locator("#open-route").setInputFiles(damaged);
      await edit.getByText(/Your route is unchanged/).waitFor();
      assert.equal(await field("title").inputValue(), "Fern · Load A");
      await edit.locator("#open-route").setInputFiles(out + file);
      await edit.locator("#undo-route").click();
      assert.equal(await field("title").inputValue(), "Fern · Load A");
      await edit.locator("#open-route").setInputFiles(out + file);
      await edit.locator("#undo-route").waitFor();
      assert.equal((await link()).href, url.href);
      const [handoff] = await Promise.all([
        edit.waitForEvent("popup"),
        edit.locator("#try").click(),
      ]);
      await handoff
        .locator("h1")
        .getByText(spec.title, { exact: true })
        .waitFor();
      assert.equal(await handoff.locator("#intro").innerText(), spec.intro);
      await shot(handoff, key + "-arrival");
      await handoff.close();
      await edit.close();
      const p = await browser.newPage(options);
      p.setDefaultTimeout(12000);
      await p.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
      await p.clock.pauseAt(new Date("2026-01-01T00:00:30Z"));
      await p.addInitScript(() => {
        window.results = [];
        addEventListener("dock-drop:result", (e) =>
          window.results.push(e.detail),
        );
      });
      await p.goto(game);
      await p.clock.runFor(48);
      const press = (sel) =>
        phone ? p.locator(sel).tap() : p.locator(sel).click();
      const load = async (f) => {
        const [chooser] = await Promise.all([
          p.waitForEvent("filechooser"),
          press("#import"),
        ]);
        await chooser.setFiles(f);
      };
      await press("#remix");
      await load(out + file);
      await p.getByText(/Route loaded/).waitFor();
      await load(damaged);
      await p.getByText(/Your settings are unchanged/).waitFor();
      assert.deepEqual(
        JSON.parse(await download(p, "#export", key + "-roundtrip.json")),
        route(spec),
      );
      const title = p.locator("#editor [name=title]");
      await title.fill("Moss · Load B");
      const revised = JSON.parse(
        await download(p, "#export", key + "-revision.json"),
      );
      assert.deepEqual(revised, route({ ...spec, title: "Moss · Load B" }));
      await load(out + file);
      await p.getByText(/Route loaded/).waitFor();
      assert.equal(await title.inputValue(), spec.title);
      await press("#editor button.main");
      assert.equal(await p.title(), spec.title + " · " + spec.credit);
      await press("#drop");
      await p.clock.runFor(id === "ice" ? 528 : 752);
      if (phone) await p.touchscreen.tap(195, 360);
      else await p.keyboard.press("Space");
      await p.clock.runFor(304);
      assert.equal(await p.locator("#count").innerText(), "25");
      await shot(p, key + "-landing");
      await press("#pause");
      await p.clock.runFor(1000);
      await press("#resume");
      await press("#drop");
      await p.clock.runFor(320);
      await press("#drop");
      await p.clock.runFor(800);
      await p.locator("#share").waitFor();
      const [result] = await p.evaluate(() => window.results);
      assert.deepEqual(result.settings, spec);
      assert.equal(result.perfect, 1);
      assert.equal(result.height, 2);
      const card = await download(p, "#card", key + "-card.png");
      assert.deepEqual(
        [card.readUInt32BE(16), card.readUInt32BE(20)],
        [1200, 630],
      );
      report.runs.push({
        key,
        rules,
        url: url.href,
        settingsSha256: digest(bytes),
        result,
        cardSha256: digest(card),
        correction: revised.settings.title,
      });
      await p.close();
    }
  }
  assert.deepEqual(await ids(), builds);
  await fs.writeFile(
    out + "results.json",
    JSON.stringify(report, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
