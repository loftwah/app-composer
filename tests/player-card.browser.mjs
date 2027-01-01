import { verifyRelease } from "../scripts/check-player.mjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import source from "../lib/player/source.json" with { type: "json" };
import manifest from "../lib/player/app.manifest.json" with { type: "json" };
const [base, target, out, mode] = process.argv.slice(2);
const livePair = base === "--live-pair";
const site = manifest.interaction.consumerOrigin;
const service = new URL(source.origin).origin;
const { chromium, webkit } = await loadPlaywright();
const bytes = (p) => readFileSync(target + "/" + p);
async function confirmPair() {
  const response = await fetch(site + "/build.json", {
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200);
  const { app, commit } = await response.json();
  assert.equal(app, "app-composer");
  assert.equal(commit, target);
  const player = await verifyRelease();
  console.log(
    new Date().toISOString(),
    "Composer",
    commit,
    "Player",
    player.source,
  );
}

let build, headers;
if (livePair) {
  assert.equal(process.argv.length, 4, "Use --live-pair <Composer commit>");
  assert.match(target, /^[a-f0-9]{40}$/);
  await confirmPair();
} else {
  build = JSON.parse(bytes("build.json"));
  assert.equal(build.source, source.commit);
  assert.equal(
    createHash("sha256").update(bytes("build.json")).digest("hex"),
    source.releaseFileSha256,
  );
  for (const [name, sum] of Object.entries(build.sha256))
    assert.equal(createHash("sha256").update(bytes(name)).digest("hex"), sum);
  headers = Object.fromEntries(
    bytes("_headers")
      .toString()
      .trim()
      .split("\n")
      .slice(1)
      .map((s) => s.trim().split(": ")),
  );
  assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
}
for (const [engine, width] of [
  [chromium, 1366],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    if (livePair) console.log(engine.name(), browser.version(), width);
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      serviceWorkers: livePair ? "block" : "allow",
      reducedMotion: "reduce",
    });
    context.setDefaultTimeout(10000);
    if (livePair) context.setDefaultNavigationTimeout(30000);
    let wrong = false,
      offline = false;
    await context.routeWebSocket("**/*", () => {});
    await context.route("**/*", async (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (req.method() !== "GET") return r.abort();
      if (livePair)
        return u.origin === site || u.origin === service
          ? r.continue()
          : r.abort();
      if (u.origin === site) {
        const response = await context.request.get(
          base + u.pathname + u.search,
          { maxRedirects: 0 },
        );
        return r.fulfill({ response });
      }
      if (u.origin === service && !offline) {
        const file = u.pathname.slice(1) || "index.html";
        if (!Object.hasOwn(build.sha256, file)) return r.abort();
        if (mode === "--live-player" && !wrong) return r.continue();
        const body =
          file === "player.mjs" && wrong
            ? bytes(file).toString().replace(source.commit, "b".repeat(40))
            : bytes(file);
        return r.fulfill({
          body,
          headers,
          contentType: {
            html: "text/html",
            mjs: "text/javascript",
            css: "text/css",
            svg: "image/svg+xml",
          }[file.split(".").pop()],
        });
      }
      return r.abort();
    });
    const game = async (id) => {
      const page = await context.newPage();
      page.on("pageerror", (err) =>
        console.error("client", err.message.slice(0, 130)),
      );
      const url = site + "/play/" + id;
      const response = await page.goto(url, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200);
      assert.equal(page.url().replace(/\/$/, ""), url);
      await page.locator("[data-player-card]").waitFor();
      return page;
    };
    const action = (p) => p.locator("[data-player-action]");
    const label = (p) => p.locator("[data-player-label]");
    const open = async (page) => {
      const future = page.waitForEvent("popup");
      await action(page).click();
      const popup = await future;
      popup.on("pageerror", (e) =>
        console.error("provider", e.message.slice(0, 130)),
      );
      await popup.waitForLoadState("domcontentloaded");
      if (livePair)
        assert.equal(
          popup.url(),
          source.origin +
            "#" +
            new URL(page.url()).pathname.split("/").filter(Boolean).at(-1),
        );
      return popup;
    };
    const allow = async (page, popup) => {
      await popup.locator("#allow").click();
      await page.bringToFront();
      await page
        .locator("[data-player-label]", { hasText: "Echo Finch" })
        .waitFor();
      assert(
        await page.evaluate(
          () => innerWidth >= document.documentElement.scrollWidth,
        ),
      );
    };
    const guest = async (page) =>
      page.locator("[data-player-label]", { hasText: "Guest" }).waitFor();
    const y = await game("guess-year");
    await y.locator("#answers button").first().click();
    const saved = await y.locator("#reveal").innerText();
    const card = await open(y);
    await card.locator("#alias").selectOption("Echo Finch");
    await card.locator("#save").click();
    await card.locator("#allow").waitFor();
    await guest(y);
    if (out)
      await card.screenshot({ path: out + "/player-allow-" + width + ".png" });
    await allow(y, card);
    assert.match(
      await y.locator("[data-player-display]").textContent(),
      /Echo Finch/,
    );
    // Force a visibility transition and check synchronous masking before a fresh port reply.
    await y.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      if (document.querySelector("[data-player-display]").textContent)
        throw Error("Unverified stale name");
    });
    await y.locator("[data-player-label]", { hasText: "Echo Finch" }).waitFor();
    const id = await card.locator("#number").innerText();
    assert.match(await label(y).innerText(), new RegExp(id.slice(0, 8)));
    assert.equal(saved, await y.locator("#reveal").innerText());
    if (out)
      await y.screenshot({ path: out + "/player-guess-" + width + ".png" });
    const a = await game("arcade-wars");
    await a.locator("#pads button").first().click();
    const cue = await a.locator("#cue").innerText();
    await guest(a);
    const other = await open(a);
    await other.locator("#allow").waitFor();
    assert.equal(await other.locator("#number").innerText(), id);
    await guest(a);
    await allow(a, other);
    assert.match(
      await label(a).innerText(),
      new RegExp("Player 1.*" + id.slice(0, 8)),
    );
    if (out)
      await a.screenshot({ path: out + "/player-wars-" + width + ".png" });
    if (width === 1366) {
      await y.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          value: true,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await guest(y);
      await new Promise((resolve) => setTimeout(resolve, 20100));
      await y.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
        if (document.querySelector("[data-player-display]").textContent)
          throw Error("Reused stale response");
      });
      await y
        .locator("[data-player-label]", { hasText: "Echo Finch" })
        .waitFor();
      console.log(width, "20-second suspension masked and revalidated");
      await y.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          value: true,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
    }
    await other
      .getByRole("button", { name: "Disconnect Guess the Year" })
      .click();
    if (width === 1366) {
      await y.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await y.getByRole("button", { name: "Link player card" }).waitFor();
    }
    await guest(y);
    assert.match(await label(a).innerText(), /Echo Finch/);
    await other.locator("#logout").click();
    await guest(a);
    assert.equal(saved, await y.locator("#reveal").innerText());
    assert.equal(cue, await a.locator("#cue").innerText());
    await y.locator("#next").click();
    assert.match(await y.locator("#round").innerText(), /2/);
    await a.locator("#pads button").last().click();
    assert.match(await a.locator("#meter").innerText(), /2/);
    console.log(
      width,
      "both games, consent, matching IDs, isolated revocation, logout, guest progress passed",
    );
    const repeat = await open(a);
    await allow(a, repeat);
    for (let i = 2; i < 10; i++)
      await a.locator("#pads button").first().click();
    await a.locator("#pass").click();
    assert.equal(await a.locator("#player").textContent(), "Player 2");
    assert(await a.locator("[data-player-display]").isHidden());
    await repeat.close();
    await guest(a);
    const deny = await open(y);
    await deny.locator("#deny").click();
    await y.getByRole("button", { name: "Link player card" }).waitFor();
    await guest(y);
    await y.evaluate(() => (window.open = () => null));
    await action(y).click();
    await y.getByText(/window was blocked/).waitFor();
    await guest(y);
    console.log(width, "closed, denied, blocked, re-link passed");
    if (width === 1366 && !livePair) {
      wrong = true;
      const mismatch = await open(a);
      await mismatch.locator("#card").waitFor();
      assert(!(await mismatch.locator("#allow").isVisible()));
      await a.getByText(/Couldn’t verify/).waitFor({ timeout: 18000 });
      await guest(a);
      wrong = false;
      const exp = await open(a);
      await allow(a, exp);
      await exp.evaluate(() => {
        const t = Date.now() + 16 * 60000;
        Date.now = () => t;
      });
      await guest(a);
      offline = true;
      await action(a).click();
      await a
        .getByText(/Couldn’t verify|window was blocked|session ended/)
        .waitFor({ timeout: 18000 });
      await guest(a);
      console.log("wrong provider revision, expiry and offline passed");
    }
    await context.close();
  } finally {
    await browser.close();
  }
}
if (livePair) await confirmPair();
