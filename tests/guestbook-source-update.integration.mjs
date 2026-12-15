// Run explicitly against two reviewed Git objects. Never execute the selected remote head.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository =
  process.env.GUESTBOOK_ROOT || resolve(root, "../app-composer-guestbook");
const before = "94b910c0ed4af3861537e5c11fd191f8ceffe7ce";
const after = "0e14d3e8db5f643424f583655710efa4d4347a1f";
const origin = "https://fictional.example.test";
const brand = {
  title: "Lantern & Tide",
  intro: "A fictional harbour guestbook for the winter lights festival.",
  theme: "midnight",
  layout: "editorial",
  guestAccess: "postcards",
};

function loadSource(dir, revision) {
  const path = resolve(dir, revision);
  mkdirSync(path);
  const input = execFileSync(
    "git",
    [
      "--no-replace-objects",
      "-C",
      repository,
      "archive",
      revision,
      "src",
      "public",
      "package.json",
      "app.manifest.json",
      "migrations",
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  execFileSync("tar", ["-xf", "-", "-C", path], { input });
  const manifest = JSON.parse(readFileSync(resolve(path, "app.manifest.json")));
  const migrations = readdirSync(resolve(path, "migrations"))
    .sort()
    .map((name) => readFileSync(resolve(path, "migrations", name), "utf8"));
  return { revision, path, manifest, migrations };
}

function storage(sqlite) {
  return {
    prepare(sql, params = []) {
      return {
        bind: (...values) => storage(sqlite).prepare(sql, values),
        first: async () => sqlite.prepare(sql).get(...params) ?? null,
        all: async () => ({ results: sqlite.prepare(sql).all(...params) }),
        run: async () => sqlite.prepare(sql).run(...params),
      };
    },
  };
}

async function visitors(browser, width, worker, source, phase) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    hasTouch: width < 500,
    serviceWorkers: "block",
  });
  try {
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== "GET")
        return route.abort();
      const asset = url.pathname.match(
        /^\/(?:guestbook\/)?brand\/([a-zA-Z0-9._-]+)$/,
      );
      if (asset)
        return route.fulfill({
          path: resolve(source.path, "public/brand", asset[1]),
        });
      const response = await worker(url.pathname);
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    assert.equal((await page.goto(origin + "/guestbook/")).status(), 200);
    assert.equal(
      await page.locator(".guestbook-brand strong").innerText(),
      brand.title,
    );
    const title = page.getByRole("heading", {
      level: 1,
      name: brand.title,
      exact: true,
    });
    assert.ok(await title.isVisible());
    assert.ok(await page.getByText(brand.intro, { exact: true }).isVisible());
    assert.ok(await page.locator(".gallery.editorial").isVisible());
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    assert.ok(
      await page
        .locator(".collection-art")
        .evaluate((img) => img.naturalWidth > 0),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.evaluate(() => document.fonts.ready.then(() => true));
    if (process.env.REVIEW)
      await page.screenshot({
        path: resolve(
          source.path,
          "..",
          phase + "-" + source.revision.slice(0, 8) + "-" + width + ".png",
        ),
      });
    await page.getByRole("link", { name: "Leave the first message" }).click();
    await page.waitForURL(origin + "/guestbook/contribute");
    assert.ok(await page.locator("textarea").first().isVisible());
  } finally {
    await page.close();
  }
}

test("Guestbook retains an existing creator's settings through update and rollback", async (t) => {
  const { chromium, webkit } = await import(
    process.env.PLAYWRIGHT_MODULE || "playwright"
  );
  const candidates = resolve(root, ".private/candidates");
  mkdirSync(candidates, { recursive: true });
  const dir = mkdtempSync(resolve(candidates, "brand-"));
  if (process.env.REVIEW) {
    t.diagnostic(dir);
    t.after(() => {
      for (const revision of [before, after])
        rmSync(resolve(dir, revision), { recursive: true, force: true });
    });
  } else t.after(() => rmSync(dir, { recursive: true, force: true }));
  const old = loadSource(dir, before);
  const next = loadSource(dir, after);
  assert.deepEqual(next.manifest, old.manifest);
  assert.deepEqual(next.migrations, old.migrations);
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  for (const sql of old.migrations) sqlite.exec(sql);
  const env = {
    DB: storage(sqlite),
    PUBLIC_ORIGIN: origin,
    OWNER_API_TOKEN: "fictional-owner-only",
  };
  const chrome = await chromium.launch();
  t.after(() => chrome.close());
  const phone = await webkit.launch();
  t.after(() => phone.close());
  let saved;
  for (const [phase, source] of Object.entries({
    before: old,
    after: next,
    rollback: old,
  })) {
    globalThis.BUILD_SHA = source.revision;
    globalThis.MANIFEST = source.manifest;
    const { default: app } = await import(
      pathToFileURL(resolve(source.path, "src/app.ts")).href
    );
    const worker = (path, options) =>
      app.fetch(new Request(origin + path, options), env);
    const build = await (await worker("/guestbook/build.json")).json();
    assert.equal(build.revision, source.revision);
    assert.equal(build.dataVersion, source.manifest.dataVersion);
    if (!saved) {
      const res = await worker("/guestbook/api/config", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          Authorization: "Bearer " + env.OWNER_API_TOKEN,
        },
        body: JSON.stringify(brand),
      });
      assert.equal(res.status, 200);
      assert.deepEqual((await res.json()).config, brand);
      saved = sqlite
        .prepare("SELECT value FROM settings WHERE id='config'")
        .get().value;
      sqlite.exec("PRAGMA query_only=ON");
    }
    await visitors(chrome, 1440, worker, source, phase);
    await visitors(phone, 390, worker, source, phase);
    assert.equal(
      sqlite.prepare("SELECT value FROM settings WHERE id='config'").get()
        .value,
      saved,
    );
    t.diagnostic(
      source.revision +
        " preserved title, introduction, theme, layout and moderated invitation at 1440 and 390 px",
    );
  }
});
