// node tests/sp16-offline.browser.mjs [https://spin.loftwah.com]
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  webp: "image/webp",
};
let unavailable = false;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/")
    return res.setHeader("Content-Type", "text/html").end("<p>Online</p>");
  if (path === "/favicon.ico") return res.writeHead(204).end();
  const file = path === "/sp16/" ? "index.html" : path.slice(6);
  if (
    !path.startsWith("/sp16/") ||
    !/^(?:[a-z]+\.(?:js|css|html|webp)|skin-[0-7]\.webp)$/.test(file)
  )
    return res.writeHead(404).end();
  if (unavailable && file === "library.js") return res.writeHead(503).end();
  try {
    const data = await readFile(
      new URL("../public/sp16/" + file, import.meta.url),
    );
    res
      .writeHead(200, {
        "Content-Type": types[file.split(".")[1]],
        "Cache-Control": "no-store",
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
if (!process.argv[2])
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = process.argv[2] || "http://127.0.0.1:" + server.address().port;
const browser = await launchLayoutBrowser();
try {
  const context = await browser.newContext();
  const host = await context.newPage();
  await host.goto(origin, { waitUntil: "domcontentloaded" });
  const install = () =>
    host.evaluate(async () => (await import("/sp16/offline.js")).offline());
  assert.match(await install(), /Bookmark/);
  assert.equal(
    await host.evaluate(
      () => navigator.serviceWorker.controller?.scriptURL || null,
    ),
    null,
  );
  await host.evaluate(async () => {
    const { store, fresh } = await import("/sp16/project.js");
    await store("current", fresh(28));
  });
  if (!process.argv[2]) {
    unavailable = true;
    await assert.rejects(install());
    unavailable = false;
  }
  const player = await context.newPage();
  await context.setOffline(true);
  const errors = [];
  player.on("pageerror", (e) => errors.push(e.message));
  player.on("console", (m) => {
    if (m.type() === "error") console.warn(m.text());
  });
  player.on("requestfailed", (r) => console.warn(r.url(), r.failure()));
  await player.goto(origin + "/sp16/");
  await player.locator("#sp16[open]").waitFor({ timeout: 5000 });
  await player.waitForFunction(
    () =>
      [...document.querySelectorAll("link[rel=stylesheet]")].every(
        (s) => s.sheet,
      ),
    null,
    { timeout: 4000 },
  );
  await host.close();
  await player.reload();
  await player.locator("#sp16[open]").waitFor({ timeout: 5000 });
  assert.equal(await player.locator("#sp16 [data-hit]").count(), 16);
  assert.match(await player.locator("#sp-lcd").textContent(), /174 BPM/);
  await player.locator("#sp16 [data-view=skins]").click();
  const images = await player.evaluate(async () => {
    const loaded = [];
    for (let i = 0; i < 8; i++) {
      const image = new Image();
      image.src = "/sp16/skin-" + i + ".webp";
      await image.decode();
      loaded.push(image.naturalWidth);
    }
    return loaded;
  });
  assert.ok(images.every((width) => width >= 500));
  await player.locator("#sp-finish").selectOption("Protektahz");
  await player.locator("#sp16 [data-view=share]").click();
  await player.waitForFunction(
    () => document.querySelector("#sp-cover")?.naturalWidth === 1080,
    null,
    { timeout: 6000 },
  );
  await player.locator("#sp16 [data-do=play]").click();
  await player.locator("#sp16 [data-do=stop]").click();
  const data = await player.evaluate(async () => {
    const { store } = await import("/sp16/project.js");
    const { offline } = await import("/sp16/offline.js");
    const removed = await offline(true);
    return {
      removed,
      bpm: (await store("current")).bpm,
      cache: await caches.has("spin-sp16-assets-v1"),
    };
  });
  assert.equal(data.bpm, 174);
  assert.equal(data.cache, false);
  assert.match(data.removed, /removed/);
  assert.deepEqual(errors, []);
  console.log(
    "Offline player installed, reopened offline, played and removed. Stored project retained.",
  );
} finally {
  await browser.close();
  server.close();
}
