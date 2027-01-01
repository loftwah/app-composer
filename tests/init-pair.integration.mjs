// Run with --handoff FILE for a private local check, or with a Composer URL for the browser regression.
// Only modules in reviewed Git trees execute. The prompt, its URLs and local working trees supply no code.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { unstable_splitSqlQuery } from "wrangler";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reviewPairUpgrade } from "../src/lib/init-pair-recovery.mjs";
import { validateSpec } from "../src/lib/spec.mjs";
import {
  applyConfiguration,
  configurationPlan,
} from "../scripts/app-configuration.mjs";
import { manageMiniapps } from "../src/lib/miniapp-admin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = "https://fictional.example.test";
const identity = new AsyncLocalStorage();
for (const name of ["BUILD_SHA", "MANIFEST"])
  Object.defineProperty(globalThis, name, {
    get: () => identity.getStore()[name],
  });

// Only return fixed guidance. Never print the supplied text, paths or parser errors.
class HandoffError extends Error {}
function decode(text) {
  const marker = "Specification (version 2):\n";
  const parts = text.replaceAll("\r\n", "\n").split(marker);
  if (parts.length !== 2)
    throw new HandoffError(
      "Save one full handoff from Init as plain text. A downloaded JSON file belongs in Init’s import control. Retry --handoff with the text file.",
    );
  const data = JSON.parse(parts[1].split("\n\n")[0]);
  assert.equal(data.version, 2);
  let spec;
  try {
    spec = validateSpec(data);
  } catch (error) {
    if (reviewPairUpgrade(data))
      throw new HandoffError(
        "This handoff uses earlier app versions. Keep the original. Open /init and import the saved JSON or choose Review saved app versions. Check both sources with the owner before copying a fresh handoff. Do not edit the commits by hand.",
      );
    throw error;
  }
  assert.equal(spec.preset, "composition");
  return spec;
}

async function load(dir, source, provider, token, storage) {
  const { id, commit, manifestDigest } = source;
  const repository =
    process.env[id.toUpperCase() + "_ROOT"] ||
    resolve(root, "../app-composer-" + id);
  const path = resolve(dir, id);
  mkdirSync(path);
  const input = execFileSync(
    "git",
    [
      "--no-replace-objects",
      "-C",
      repository,
      "archive",
      commit,
      "package.json",
      "app.manifest.json",
      "src",
      "public",
      "migrations",
    ],
    { maxBuffer: 32 * 1024 * 1024, stdio: "pipe" },
  );
  execFileSync("tar", ["-xf", "-", "-C", path], { input, stdio: "pipe" });
  const manifest = JSON.parse(readFileSync(resolve(path, "app.manifest.json")));
  assert.equal(manifest.id, id);
  assert.equal(
    "sha256:" +
      createHash("sha256").update(JSON.stringify(manifest)).digest("hex"),
    manifestDigest,
  );
  const { default: app } = await import(
    pathToFileURL(
      resolve(path, id === "guestbook" ? "src/app.ts" : "src/worker.ts"),
    ).href
  );
  const DB = await storage.getD1Database(id + "_db");
  const MEDIA = await storage.getR2Bucket(id + "_media");
  for (const name of readdirSync(resolve(path, "migrations")).sort()) {
    const sql = readFileSync(resolve(path, "migrations", name), "utf8");
    await DB.batch(
      unstable_splitSqlQuery(sql).map((statement) => DB.prepare(statement)),
    );
  }
  const env = {
    DB,
    MEDIA,
    OWNER_API_TOKEN: token,
    PUBLIC_ORIGIN: origin,
    ...(provider
      ? {
          PROVIDER_ORIGIN: origin,
          PROVIDER_MOUNT: "/guestbook",
          PROVIDER_ID: "guestbook",
          ITEM_PROVIDER: { fetch: provider.fetch },
        }
      : {}),
  };
  const fetch = (req) =>
    identity.run({ BUILD_SHA: commit, MANIFEST: manifest }, () =>
      app.fetch(req, env, { waitUntil() {} }),
    );
  async function request(route, data, owner = false) {
    const req = new Request(origin + "/" + id + route, {
      method: data ? "POST" : "GET",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2.7",
        ...(owner ? { Authorization: "Bearer " + env.OWNER_API_TOKEN } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return fetch(req);
  }
  async function post(route, data, code = 200, owner = true) {
    const response = await request(route, data, owner);
    assert.equal(
      response.status,
      code,
      id + " " + route + " returned " + response.status,
    );
    return response.json();
  }
  assert.equal((await (await request("/build.json")).json()).revision, commit);
  return { fetch, request, post, DB, MEDIA, path };
}

// Use exactly the consumer and operator contracts, with no HTTP transport.
// All origins below are request labels. Only the two in-process services run.
const adminOrigin = "https://composer.loftwah.com";
const owners = new WeakMap();
async function apply(pair, spec) {
  const runtime = owners.get(pair);
  const apps = spec.sources.map((source) => ({
    ...source,
    url: "https://" + source.id + ".loftwah.com",
  }));
  const plan = configurationPlan(spec, apps);
  const pins = Object.fromEntries(apps.map((app) => [app.id, app.commit]));
  const credential = (id) => runtime[id.toUpperCase() + "_OWNER_TOKEN"];
  const check = (value) => {
    for (const { id } of apps)
      if (value.includes(credential(id)))
        throw Error("Private local value in response.");
  };
  const snapshot = async (app, bindings) => {
    const result = await manageMiniapps(
      {
        user: { id: "local-fixture", role: 50 },
        input: { app, site: "operator", action: "snapshot" },
        request: new Request(
          adminOrigin + "/_emdash/api/plugins/composer-miniapps/read",
          {
            headers: { Origin: adminOrigin, "X-EmDash-Request": "1" },
          },
        ),
      },
      bindings,
      pins,
    );
    check(JSON.stringify(result));
    return result;
  };
  for (const { id } of apps) {
    const other = id === "guestbook" ? "showcase" : "guestbook";
    let status;
    const refused = await snapshot(id, {
      ...runtime,
      [id.toUpperCase() + "_OWNER_TOKEN"]: credential(other),
      [id.toUpperCase()]: {
        async fetch(request) {
          const response = await pair[id].fetch(request);
          if (new URL(request.url).pathname === "/" + id + "/api/export")
            status = response.status;
          return response;
        },
      },
    });
    assert.ok(!refused.ok && refused.code === "APP" && status === 401);
  }
  await applyConfiguration(plan, {
    credential,
    beforeWrite: ({ id }) =>
      assert.ok(
        owners.get(pair) === runtime &&
          pair[id].fetch === runtime[id.toUpperCase()].fetch,
      ),
    async request(url, init) {
      for (const { id, url: base } of apps) {
        if (
          url === base + "/build.json" ||
          url === adminOrigin + "/" + id + "/build.json"
        )
          return pair[id].request("/build.json");
        if (url === base + "/api/config" && init.method === "POST") {
          const headers = new Headers(init.headers);
          headers.set("Origin", origin);
          const response = await pair[id].fetch(
            new Request(origin + "/" + id + "/api/config", {
              ...init,
              headers,
            }),
          );
          check(await response.clone().text());
          return response;
        }
      }
      throw Error("Unknown local service.");
    },
  });
  for (const { id, configuration } of plan) {
    const result = await snapshot(id, runtime);
    assert.ok(
      result.ok && result.revision === pins[id] && result.site === "operator",
    );
    const stored = await pair[id].DB.prepare(
      "SELECT value FROM settings WHERE id='config'",
    ).first("value");
    check(stored);
    const value = JSON.parse(stored);
    for (const [key, expected] of Object.entries(configuration))
      assert.ok(
        value[key] === expected && result.config[key] === expected,
        id + " did not preserve " + key,
      );
    const page = await pair[id].request("/");
    assert.equal(page.status, 200);
    check(await page.text());
  }
  for (const card of spec.cards) {
    const prior = await pair.showcase.DB.prepare(
      "SELECT title FROM cards WHERE url=?",
    )
      .bind(card.url)
      .first();
    if (prior)
      assert.equal(
        prior.title,
        card.title,
        "Review conflicting link edits before continuing.",
      );
    else
      await pair.showcase.post(
        "/api/cards",
        { ...card, status: "published" },
        201,
      );
  }
}
async function withPair(spec, action) {
  const parent = resolve(root, ".private/candidates");
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(resolve(parent, "init-pair-"));
  const pair = {};
  const { Miniflare, convertV4MiniflareOptions } = createRequire(
    import.meta.resolve("wrangler"),
  )("miniflare");
  let storage;
  try {
    storage = new Miniflare(
      convertV4MiniflareOptions({
        host: "127.0.0.1",
        port: 0,
        modules: true,
        script:
          "export default {fetch(){return new Response(null,{status:404})}}",
        compatibilityDate: "2026-10-01",
        d1Databases: ["guestbook_db", "showcase_db"],
        r2Buckets: ["guestbook_media", "showcase_media"],
        d1Persist: false,
        r2Persist: false,
      }),
    );
    const runtime = { PUBLIC_ORIGIN: adminOrigin };
    for (const source of spec.sources) {
      const token = randomBytes(32).toString("hex");
      const binding = source.id.toUpperCase();
      const service = await load(dir, source, pair.guestbook, token, storage);
      pair[source.id] = service;
      runtime[binding] = { fetch: service.fetch };
      runtime[binding + "_OWNER_TOKEN"] = token;
    }
    owners.set(pair, runtime);
    await apply(pair, spec);
    await action(pair);
  } finally {
    owners.delete(pair);
    try {
      await storage?.dispose();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

// Listen only during the fictional regression. No owner credentials or POST routes are exposed.
async function serve(pair, action) {
  const server = createServer(async (req, res) => {
    const [, id, ...parts] = req.url.split("?")[0].split("/");
    if (req.method !== "GET" || !Object.hasOwn(pair, id)) {
      res.writeHead(404).end();
      return;
    }
    const route = "/" + parts.join("/");
    if (/^\/brand\/[\w.-]+$/.test(route)) {
      try {
        const type = {
          png: "image/png",
          webp: "image/webp",
          woff2: "font/woff2",
          js: "text/javascript",
          mjs: "text/javascript",
        }[route.split(".").pop()];
        res
          .writeHead(200, {
            "content-type": type || "application/octet-stream",
          })
          .end(readFileSync(resolve(pair[id].path, "public" + route)));
      } catch {
        res.end();
      }
      return;
    }
    if (
      !/^\/(?:contribute|item\/[\w-]+|media\/[\w-]+|build\.json)?$/.test(route)
    ) {
      res.writeHead(404).end();
      return;
    }
    const response = await pair[id].request(route);
    res
      .writeHead(response.status, Object.fromEntries(response.headers))
      .end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  try {
    await action("http://127.0.0.1:" + server.address().port);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

async function browserTest(url) {
  const { chromium, webkit } = await import(
    process.env.PLAYWRIGHT_MODULE || "playwright"
  );
  const chrome = await chromium.launch();
  const phone = await webkit.launch();
  try {
    const page = await chrome.newPage({
      permissions: ["clipboard-write", "clipboard-read"],
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(6500);
    await page.goto(new URL("/init", url).href);
    await page.waitForSelector("#init-form:not([inert])");
    assert.ok(await page.locator("#pair-release-note").isVisible());
    const steps = page.locator("#pair-release-steps");
    assert.ok(!(await page.locator("#build-plan").isVisible()));
    await steps.locator("summary").click();
    assert.ok(await page.locator("#build-plan").isVisible());
    await steps.locator("summary").click();
    const field = (name) => page.locator('[name="' + name + '"]');
    await field("title").fill("Fictional winter harbour");
    await field("intro").fill("A fictional festival of floating lanterns.");
    await page
      .locator("summary")
      .filter({ hasText: "Settings for each app" })
      .click();
    for (const id of ["guestbook", "showcase"])
      await page.locator('[data-separate-settings="' + id + '"]').check();
    await field("guestbook-title").fill("Lantern & Tide");
    await field("guestbook-guestAccess").selectOption("postcards");
    await field("showcase-title").fill("Harbour programme");
    await page.locator("#add-card").click();
    await field("card-title").fill("Fictional event map");
    await field("card-url").fill("https://map.example.test/");
    await field("card-url").blur();
    const clips = [];
    async function copy() {
      await page.locator("#copy").click();
      await page.waitForSelector("#handoff-status[data-state=copied]");
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(text, await page.locator("#prompt").textContent());
      clips.push(text);
      const spec = decode(text);
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.locator("#download").click(),
      ]);
      assert.deepEqual(spec, JSON.parse(readFileSync(await download.path())));
      assert.throws(() =>
        decode(text.replace(spec.sources[0].commit, "a".repeat(40))),
      );
      return spec;
    }
    const spec = await copy();
    await withPair(spec, async (pair) =>
      serve(pair, async (base) => {
        const { guestbook, showcase } = pair;
        const { PNG } = await import("pngjs");
        const png = new PNG({ width: 120, height: 90 });
        for (let y = 0; y < 90; y++)
          for (let x = 0; x < 120; x++) {
            const glow = Math.hypot(x - 80, y - 32);
            const water = y > 52 + 3 * Math.sin(x / 11);
            const reflection =
              water && Math.abs(x - 80 + Math.sin(y) * 6) < 14 && y % 5 < 2;
            png.data.set(
              glow < 12 || reflection
                ? [255, 191, 82, 255]
                : water
                  ? [19, 76 + y, 141, 255]
                  : [38 + y * 3, 22 + y, 94 + y, 255],
              4 * (y * 120 + x),
            );
          }
        const caption = "Fictional harbour lights";
        const { id } = await guestbook.post(
          "/api/guest-postcard",
          {
            caption,
            author: "Fictional visitor",
            code: "hunter2",
            consent: true,
            png: PNG.sync.write(png).toString("base64"),
          },
          201,
          false,
        );
        await showcase.post(
          "/api/cards",
          { item: id, status: "published" },
          409,
        );
        await guestbook.post("/api/moderate", { id, status: "approved" });
        await showcase.post(
          "/api/cards",
          { item: id, status: "published" },
          201,
        );
        const visitors = [];
        for (const [browser, width] of [
          [phone, 390],
          [chrome, 1440],
        ]) {
          const visitor = await browser.newPage({
            viewport: { width, height: 920 },
            hasTouch: width < 500,
            isMobile: width < 500,
          });
          visitor.setDefaultTimeout(5500);
          await visitor.route("**/*", (r) =>
            new URL(r.request().url()).origin === base
              ? r.continue()
              : r.abort(),
          );
          visitors.push({ visitor, width });
        }
        async function inspect(phase, guest, profile) {
          for (const { visitor, width } of visitors) {
            for (const [name, title] of [
              ["guestbook", guest],
              ["showcase", profile],
            ]) {
              await visitor.goto(base + "/" + name + "/");
              await visitor.getByText(title, { exact: true }).first().waitFor();
              assert.ok(
                await visitor.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth + 1,
                ),
              );
              if (name === "guestbook")
                assert.equal(
                  await visitor.locator("html").getAttribute("data-theme"),
                  phase === "before" ? "light" : "dark",
                );
              else
                assert.equal(
                  await visitor.locator(".compact-link").count(),
                  phase === "before" ? 0 : 2,
                );
              if (process.env.REVIEW)
                await visitor.screenshot({
                  path:
                    process.env.REVIEW +
                    phase +
                    "-" +
                    name +
                    "-" +
                    width +
                    ".png",
                });
            }
            assert.ok(
              await visitor
                .locator('a[href="https://map.example.test/"]')
                .first()
                .isVisible(),
            );
            await visitor
              .locator('a[href="/guestbook/item/' + id + '"]')
              .first()
              .click();
            await visitor.getByRole("heading", { name: caption }).waitFor();
          }
        }
        await inspect("before", "Lantern & Tide", "Harbour programme");
        await field("guestbook-title").fill("Lights on the pier");
        await field("guestbook-theme").selectOption("midnight");
        await field("showcase-title").fill("After dark at the harbour");
        await field("showcase-layout").selectOption("compact");
        const remix = await copy();
        const files = mkdtempSync(resolve(root, ".private/candidates/inputs-"));
        try {
          const paths = clips.map((clip, i) => {
            const path = resolve(files, i + ".txt");
            writeFileSync(path, clip, { mode: 0o600 });
            return path;
          });
          const outcome = execFileSync(
            process.execPath,
            [
              fileURLToPath(import.meta.url),
              "--handoff",
              paths[0],
              "--remix",
              paths[1],
            ],
            { encoding: "utf8" },
          );
          assert.match(
            outcome,
            /Both apps refused the other key\. .*Temporary state discarded\./,
          );
        } finally {
          rmSync(files, { recursive: true, force: true });
        }
        await apply(pair, remix);
        await apply(pair, remix);
        assert.equal(
          await showcase.DB.prepare("SELECT COUNT(*) n FROM cards").first("n"),
          2,
        );
        await inspect(
          "after",
          "Lights on the pier",
          "After dark at the harbour",
        );
        await guestbook.post("/api/moderate", { id, status: "hidden" });
        for (const { visitor } of visitors) {
          assert.equal((await visitor.reload()).status(), 404);
          await visitor.goto(base + "/showcase/");
          assert.equal(
            await visitor
              .locator('a[href="/guestbook/item/' + id + '"]')
              .count(),
            0,
          );
          assert.ok(
            await visitor
              .locator('a[href="https://map.example.test/"]')
              .first()
              .isVisible(),
          );
        }
        console.log(
          "Both copied specifications matched their downloads. Approved feature, remix, retry, original and source revocation passed at 390 and 1440 px.",
        );
      }),
    );
  } finally {
    await chrome.close();
    await phone.close();
  }
}

if (process.argv[2] === "--card-order") {
  const { checkCardOrder } = await import("./pair-card-order.mjs");
  await checkCardOrder({ withPair, serve, owners, adminOrigin, origin });
} else if (process.argv[2] === "--handoff") {
  try {
    function read(file) {
      const stat = statSync(file);
      assert.ok(stat.isFile() && stat.size < 524288);
      return decode(readFileSync(file, "utf8"));
    }
    assert.ok(
      process.argv.length === 4 ||
        (process.argv.length === 6 && process.argv[4] === "--remix"),
    );
    const spec = read(process.argv[3]);
    const target = process.argv.length === 6 ? read(process.argv[5]) : spec;
    await withPair(spec, async (pair) => {
      await apply(pair, target);
      const count = () =>
        pair.showcase.DB.prepare("SELECT COUNT(*) n FROM cards").first("n");
      const initial = await count();
      await apply(pair, target);
      assert.equal(await count(), initial);
    });
    console.log(
      "Verified both local app handlers. Native admin read the saved settings for each app with its temporary key. Both apps refused the other key. Repeated link application passed. Temporary state discarded. No deployment.",
    );
  } catch (error) {
    console.error(
      error instanceof HandoffError
        ? error.message + " No remote changes."
        : "Local check failed. Check the complete handoff, reviewed source commits, app settings, migrations and card conflicts. No remote changes.",
    );
    process.exitCode = 1;
  }
} else await browserTest(process.argv[2]);
