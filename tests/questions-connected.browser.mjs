// node tests/questions-connected.browser.mjs [--installed]
// The public and owner views use separate browser contexts. Every request is
// intercepted and the real Composer adapters write only to disposable SQLite.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { fixture, origin } from "./helpers/questions-room.mjs";
import { questionsApi } from "../src/lib/questions-store.ts";

const source = (name) =>
  readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const asset = (name) => source("miniapps/questions/public/" + name);
const feature = source("components/FeaturedTexts.astro");
const [section, script] = feature.split("<script>");
const code = stripTypeScriptTypes(script.split("</script>")[0]);
const files = new Map([
  ["/owner", ["text/html", "<main></main>"]],
  [
    "/questions",
    ["text/html", asset("index.html").replaceAll('="./', '="/questions/')],
  ],
  [
    "/demo/connected-apps",
    [
      "text/html",
      section + '<script type="module" src="/components/feature.js"></script>',
    ],
  ],
  ["/components/feature.js", ["text/javascript", code]],
  [
    "/lib/featured-text",
    ["text/javascript", stripTypeScriptTypes(source("lib/featured-text.ts"))],
  ],
  ...["questions.mjs", "model.mjs", "style.css", "mark.svg"].map((name) => [
    "/questions/" + name,
    [
      name.endsWith("mjs")
        ? "text/javascript"
        : name.endsWith("css")
          ? "text/css"
          : "image/svg+xml",
      asset(name),
    ],
  ]),
]);
// Keep all room identifiers and credentials local. Only static, query-free
// paths are fetched from the two public entry points in installed mode.
async function useInstalledFiles() {
  const paths = [...files.keys()].filter(
    (path) => path.startsWith("/questions") || path === "/demo/connected-apps",
  );
  await Promise.all(
    paths.map(async (path) => {
      const options = {
        redirect: "manual",
        credentials: "omit",
        signal: AbortSignal.timeout(10000),
      };
      const alias = await fetch("https://maestro.loftwah.com" + path, options);
      assert.equal(alias.status, 302);
      assert.equal(alias.headers.get("location"), origin + path);
      await alias.body?.cancel();
      const response = await fetch(origin + path, options);
      assert.equal(response.status, 200, path);
      const body = await response.text();
      if (path === "/demo/connected-apps") {
        // Exercise the installed island without unrelated site scripts or analytics.
        const block = body.match(
          /<section id="room-features"[\s\S]*?<\/section>\s*<script type="module">[\s\S]*?<\/script>/,
        );
        assert.ok(
          block,
          "Expected the deployed connected feature and its module",
        );
        files.set(path, ["text/html", block[0]]);
      } else if (path === "/questions") {
        // Compare the authored document through its module. The edge may
        // append out-of-scope scripts before the closing body tag.
        const reader = files.get(path)[1].split("</body>")[0].trimEnd();
        assert.ok(body.startsWith(reader), "Installed reader markup differs");
      } else {
        assert.ok(
          body === files.get(path)[1],
          "Installed file differs from pin: " + path,
        );
        files.set(path, [
          response.headers.get("content-type").split(";")[0],
          body,
        ]);
      }
    }),
  );
}
test("withdrawing an answer removes the connected feature and its versioned link", async (t) => {
  if (process.argv.includes("--installed")) await useInstalledFiles();
  const { runtime, owner, change } = fixture(t);
  const browser = await launchLayoutBrowser();
  t.after(() => browser.close());
  const desk = await browser.newPage({ serviceWorkers: "block" });
  const guest = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  let key;
  for (const page of [desk, guest]) {
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (
        url.origin === origin &&
        req.method() === "GET" &&
        files.has(url.pathname)
      ) {
        const [contentType, body] = files.get(url.pathname);
        return route.fulfill({
          contentType: contentType + "; charset=utf-8",
          body,
        });
      }
      if (
        page === guest &&
        key &&
        url.href === origin + "/api/questions/" + key
      ) {
        const result = await questionsApi(
          new Request(url, {
            method: req.method(),
            headers: req.headers(),
            body: req.postData(),
          }),
          runtime,
          key,
        );
        return route.fulfill({
          status: result.status,
          headers: Object.fromEntries(result.headers),
          body: await result.text(),
        });
      }
      errors.push("Unexpected request " + url.pathname);
      return route.abort();
    });
  }
  let state = await owner();
  await desk.exposeFunction(
    "refresh",
    async () => (state = await owner()).room,
  );
  await desk.exposeFunction("save", async (command, expected) => {
    state = await owner({ ...change(state, command), expected });
    return state.room;
  });
  await desk.goto(origin + "/owner");
  await desk.evaluate(async (room) => {
    const { mountOwner } = await import("/questions/questions.mjs");
    mountOwner(document.querySelector("main"), room, {
      refresh: window.refresh,
      save: window.save,
      href: null,
      featureHref: null,
      leave: null,
    });
  }, state.room);
  const act = async (name) =>
    desk.getByRole("button", { name, exact: true }).click();
  const see = async (page, text) =>
    page.getByText(text, { exact: true }).waitFor();
  await desk.getByLabel("Make the room public").check();
  await desk.getByLabel("Accept new questions").check();
  await act("Save room");
  await see(desk, "Saved.");
  key = state.key;
  assert.ok(key);
  await guest.goto(origin + "/questions?room=" + key);
  await guest.getByLabel("Your question").fill("Which timber did you choose?");
  await guest.getByRole("checkbox").check();
  await guest.getByRole("button", { name: "Send for review" }).click();
  await see(guest, "Sent for private review.");
  await act("Refresh queue");
  await act("Approve question");
  const answer = "Maple from a nearby mill.";
  await desk.getByLabel("Answer", { exact: true }).fill(answer);
  await act("Save answer");
  await act("Publish");
  await desk.getByRole("button", { name: "Feature", exact: true }).waitFor();
  const connected =
    origin + "/demo/connected-apps?room=" + key + "#room-features";
  const hidden = "No public feature is available for this link.";
  await guest.goto(connected);
  await see(guest, hidden);
  await act("Feature");
  await see(desk, "Remove feature");
  await guest
    .getByRole("button", { name: "Refresh from source" })
    .press("Enter");
  await see(guest, answer);
  const link = guest.getByRole("link", { name: /Open the original/ });
  const old = new URL(await link.getAttribute("href"), origin);
  assert.equal(old.searchParams.get("room"), key);
  assert.equal(old.searchParams.get("item"), state.room.items[0].id);
  assert.equal(
    old.searchParams.get("revision"),
    String(state.room.items[0].revision),
  );
  await link.click();
  await see(guest, answer);
  assert.equal(guest.url(), old.href);
  await act("Withdraw");
  await desk.getByRole("button", { name: "Publish", exact: true }).waitFor();
  await guest.reload();
  await see(guest, "This version is no longer public.");
  assert.equal(await guest.getByText(answer, { exact: true }).count(), 0);
  await guest.goBack();
  await see(guest, hidden);
  assert.equal(
    await guest.locator("[data-current-feature] article").count(),
    0,
  );
  assert.equal(await guest.getByText(answer, { exact: true }).count(), 0);
  assert.deepEqual(errors, []);
});
