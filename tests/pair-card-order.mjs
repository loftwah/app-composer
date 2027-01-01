import { checkInvitedGuest, checkPublicPostcard } from "./pair-invitation.mjs";
// node tests/init-pair.integration.mjs --card-order
// The local shell supplies a fictional owner and replaces the host router.
// Keep the actual admin page, API adapter and both pinned app handlers.
import assert from "node:assert/strict";
import { postcardCapacity } from "../src/lib/postcard-capacity.ts";
import { manageMiniapps } from "../src/lib/miniapp-admin.mjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { explorerSpec } from "../src/lib/spec.mjs";
// Use the real contribution form and the pinned handler. No anonymous POST
// route is opened on the loopback server.
async function sendPostcard({ chromium, pair, serve, caption, PNG }) {
  const { guestbook } = pair;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    page.setDefaultTimeout(8000);
    const responses = [];
    let submitted;
    await serve(pair, async (base) => {
      await page.route("**/*", async (route) => {
        const req = route.request();
        if (new URL(req.url()).origin !== base) return route.abort();
        if (req.method() === "GET") return route.continue();
        if (
          req.method() !== "POST" ||
          req.url() !== base + "/guestbook/api/guest-postcard"
        )
          return route.abort();

        const payload = req.postDataJSON();
        const response = await guestbook.request(
          "/api/guest-postcard",
          payload,
        );
        responses.push(response.status);
        const result = await response.json();
        if (response.status === 201)
          submitted = {
            id: result.id,
            png: PNG.sync.read(Buffer.from(payload.png, "base64")),
          };
        await route.fulfill({ status: response.status, json: result });
      });
      await page.goto(base + "/guestbook/contribute");
      const message = page.locator("#postcard-message");
      await message.fill(caption);
      await page.locator("[name=author]").fill("Fixture");
      const picker = page.locator("#photo-file");
      const file = PNG.sync.write(
        new PNG({ width: 120, height: 90, fill: true }),
      );
      await picker.setInputFiles({
        name: "fixture.png",
        mimeType: "image/png",
        buffer: file,
      });
      await page.getByRole("button", { name: "Remove photo" }).click();
      assert.equal(await picker.evaluate((input) => input.files.length), 0);
      assert.equal(await message.inputValue(), caption);
      await page.getByText("Show the public guest code").click();
      const code = await page.locator("#postcard-code-hint strong").innerText();
      await page.locator("[name=code]").fill(code);
      const consent = page.locator("[name=consent]");
      const send = page.locator("button[type=submit]");
      assert.equal(await consent.isChecked(), false);
      await send.click();
      assert(await consent.evaluate((el) => el.validity.valueMissing));
      assert.deepEqual(responses, []);
      await consent.check();
      // A previously open visitor tab must observe an owner pause on send.
      await guestbook.post("/api/pause", { paused: true });
      await send.click();
      await page.getByText("Guest postcards are closed for now.").waitFor();
      assert.deepEqual(responses, [403]);
      assert.equal(await message.inputValue(), caption);
      assert(await consent.isChecked());
      assert(await send.isEnabled());
      const fresh = await guestbook.request("/contribute");
      assert.match(await fresh.text(), /Guest postcards are closed/);
      await guestbook.post("/api/pause", { paused: false });
      await send.dblclick();
      await page.getByRole("button", { name: "Message sent" }).waitFor();
      assert(await send.isDisabled());
      assert.deepEqual(responses, [403, 201]);
      assert(submitted?.id);
    });
    return submitted;
  } finally {
    await browser.close();
  }
}

async function downloadCapacity(page, revision, pending) {
  const summary = page
    .locator("summary")
    .filter({ hasText: "Guest postcard limits" });
  if (!(await summary.evaluate((el) => el.closest("details").open)))
    await summary.click();
  return readReport(page, "button", revision, pending, 1);
}

async function readReport(page, role, revision, pending, stored) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole(role, { name: "Download support report" }).click(),
  ]);
  const value = JSON.parse(readFileSync(await download.path(), "utf8"));
  await download.delete();
  assert.equal(
    download.suggestedFilename(),
    "guestbook-capacity-" + value.capture + ".json",
  );
  const safe = postcardCapacity(value, "operator", revision);
  assert.ok(safe);
  assert.equal(safe.pending, pending);
  assert.equal(safe.stored, stored);
  assert.deepEqual(safe.reasons, []);
  if (role === "link") {
    const { site, ...counts } = safe;
    assert.deepEqual(value, {
      ...counts,
      operation: "postcard-limits",
      resource: "gallery",
      deployment: "mounted",
    });
  } else assert.deepEqual(value, safe);
  return safe.capture;
}

// The native owner page uses the same disposable book as the Composer tab.
// Supply the fixture's owner identity in-process, never on the loopback server.
async function checkModeration({
  page,
  pair,
  serve,
  tab,
  revision,
  id,
  checkVisibility,
}) {
  const { guestbook } = pair;
  await serve(pair, async (base) => {
    const writes = [];
    const limits = "/owner/postcard-limits";
    assert.equal((await guestbook.request(limits)).status, 401);
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base) return route.abort();
      const path = url.pathname.slice("/guestbook".length);
      const write =
        req.method() === "POST" &&
        ["/api/moderate", "/api/config"].includes(path);
      if (!url.pathname.startsWith("/guestbook/")) return route.abort();
      if (!write) {
        if (req.method() !== "GET") return route.abort();
        if (path !== "/owner" && path !== limits && path !== "/media/" + id)
          return route.continue();
      }
      const response = await guestbook.request(
        path,
        write ? req.postDataJSON() : undefined,
        true,
      );
      if (write) writes.push(response.status);
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    await page.goto(base + "/guestbook/owner");
    const card = page.locator("article[data-review-state]");
    const draft = page.locator("#upload [name=caption]");
    const decision = (name) => card.getByRole("button", { name, exact: true });
    assert.equal(await card.getAttribute("data-review-state"), "approved");
    await draft.fill("Unsubmitted caption");
    await card.locator("summary").press("Enter");
    const remove = async (confirm) => {
      const answer = page.waitForEvent("dialog").then(async (dialog) => {
        if (confirm) await dialog.accept();
        else await dialog.dismiss();
        assert.equal(dialog.type(), "confirm");
        assert.match(dialog.message(), /Delete the original photo/);
      });
      await Promise.all([answer, decision("Delete").press("Enter")]);
    };
    await remove(false);
    assert.equal(await draft.inputValue(), "Unsubmitted caption");
    assert.deepEqual(writes, []);
    await checkVisibility(true);

    await tab.action("Hide photo", "Photo hidden");
    await checkVisibility(false);
    const hidden = tab.page.getByLabel(
      "Include hidden and rejected contributions",
    );
    await hidden.check();
    await tab.page.locator('[data-review-state="hidden"]').waitFor();
    await tab.page.getByLabel("Pending only").check();
    assert.equal(await hidden.isChecked(), false);
    await tab.page.getByText("Nothing is waiting for review.").waitFor();

    // The native tab still displays the revision before the mobile decision.
    await decision("Reject").press("Enter");
    await card.getByText(/Another review changed/).waitFor();
    assert.deepEqual(writes, [409]);
    assert.equal(await draft.inputValue(), "Unsubmitted caption");
    assert(
      await decision("Reject").evaluate(
        (el) => el === document.activeElement && !el.disabled,
      ),
    );
    await checkVisibility(false);
    await page.reload();
    assert.equal(await card.getAttribute("data-review-state"), "hidden");
    const report = async (stored) => {
      await page.getByRole("link", { name: "Check postcard limits" }).click();
      const capture = await readReport(page, "link", revision, 0, stored);
      await page.getByRole("link", { name: "Review contributions" }).click();
      await page.locator("#review").waitFor();
      return capture;
    };
    const hiddenCapture = await report(1);
    const pending = page.locator("#pending-only");
    await pending.check();
    assert(await card.isHidden());
    assert(await page.locator("#nothing-pending").isVisible());
    await pending.uncheck();
    for (const [name, state] of [
      ["Publish", "approved"],
      ["Reject", "rejected"],
      ["Publish", "approved"],
    ]) {
      await decision(name).press("Enter");
      await page
        .locator('article[data-review-state="' + state + '"]')
        .waitFor();
      await checkVisibility(state === "approved");
    }
    await card.locator("summary").press("Enter");
    await Promise.all([page.waitForEvent("load"), remove(true)]);
    assert.deepEqual(writes, [409, 200, 200, 200, 200]);
    assert.equal(await card.count(), 0);
    assert.notEqual(await report(0), hiddenCapture);
    await checkVisibility(false);
    assert.equal(
      (await guestbook.MEDIA.list({ prefix: "photos/" })).objects.length,
      0,
    );

    const native = page.locator("#config");
    const access = "[name=guestAccess]";
    const saveNative = () =>
      Promise.all([
        page.waitForEvent("load"),
        native.getByRole("button", { name: "Save configuration" }).click(),
      ]);
    const composer = tab.page.locator("form.ca-form").filter({
      has: tab.page.locator(access),
    });
    const closed = async () =>
      (await (await guestbook.request("/contribute")).text()).includes(
        "Guest postcards are closed",
      );
    assert.equal(await composer.locator(access).inputValue(), "postcards");
    await native.locator("[name=layout]").selectOption("editorial");
    await native.locator("[name=theme]").selectOption("midnight");
    await native.locator("[name=intro]").fill("Watch for the ferry.");
    await native.locator(access).selectOption("closed");
    await saveNative();
    assert.equal(await closed(), true);
    await composer.locator("[name=title]").fill("Lantern pier");
    await tab.action("Save app settings", "App settings saved");
    assert.equal(await closed(), true, "Stale Composer reopened submissions");
    assert.equal(
      await composer.locator("[name=layout]").inputValue(),
      "editorial",
    );
    assert.equal(
      await composer.locator("[name=theme]").inputValue(),
      "midnight",
    );
    assert.equal(
      await composer.locator("[name=intro]").inputValue(),
      "Watch for the ferry.",
    );
    await composer.locator(access).selectOption("postcards");
    await tab.action("Save app settings", "App settings saved");
    assert.equal(await closed(), false);
    await page.reload();
    await composer.locator(access).selectOption("closed");
    await composer.locator("[name=title]").fill("Night boat");
    await tab.action("Save app settings", "App settings saved");
    assert.equal(await closed(), true);
    await native.locator("[name=intro]").fill("Return at dusk.");
    await saveNative();
    assert.equal(
      await closed(),
      true,
      "Stale native form reopened submissions",
    );
    assert.equal(
      await native.locator("[name=title]").inputValue(),
      "Night boat",
    );
    assert.equal(
      await native.locator("[name=intro]").inputValue(),
      "Return at dusk.",
    );

    // A refresh keeps edits but adopts changes to untouched fields.
    await composer.locator("[name=title]").fill("A later crossing");
    await native.locator(access).selectOption("postcards");
    await saveNative();
    await tab.action("Refresh apps");
    await tab.page.waitForFunction(
      () => document.querySelector("[name=guestAccess]")?.value === "postcards",
    );
    assert.equal(
      await composer.locator("[name=title]").inputValue(),
      "A later crossing",
    );
    assert.equal(
      await composer.locator("[name=intro]").inputValue(),
      "Return at dusk.",
    );
    await native.locator(access).selectOption("closed");
    await saveNative();
    await tab.action("Save app settings", "App settings saved");
    assert.equal(await closed(), true);
    assert.equal(
      await composer.locator("[name=title]").inputValue(),
      "A later crossing",
    );
    assert.equal(await composer.locator(access).inputValue(), "closed");
    console.log(
      "Concurrent owner settings, explicit reopening and retained drafts passed.",
    );
  });
}

export async function checkCardOrder({
  withPair,
  serve,
  owners,
  adminOrigin,
  origin,
}) {
  const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
  const { chromium, webkit } = await loadPlaywright();
  const bundle = await build({
    stdin: {
      contents: `import {createRoot} from 'react-dom/client';
import {pages} from './src/plugins/miniapps-admin';
import People from './src/components/members/People';
import MyApps from './src/components/members/MyApps';
const Page=location.pathname==="/people"?People:location.pathname==="/me"?MyApps:pages['/apps']; createRoot(document.getElementById('root')).render(<Page/>);`,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    outdir: "out",
    jsx: "automatic",
    plugins: [
      {
        name: "fixture",
        setup(b) {
          b.onResolve({ filter: /use-navigation-guard$/ }, () => ({
            path: "guard",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /guard/, namespace: "fixture" }, () => ({
            contents: "export const useNavigationGuard=()=>{}",
          }));
          b.onResolve({ filter: /^\.\/admin-finder$/ }, () => ({
            path: "finder",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: "export const withFinder=pages=>pages",
          }));
        },
      },
    ],
  });
  const spec = explorerSpec({});
  spec.appSettings = {
    guestbook: { ...spec.config, guestAccess: "postcards" },
  };
  spec.cards = [
    {
      title: "Map",
      url: "https://map.example.test/",
      description: "Find the pier",
    },
    {
      title: "Tides",
      url: "https://tides.example.test/",
      description: "Plan a crossing",
    },
  ];
  const pins = Object.fromEntries(spec.sources.map((s) => [s.id, s.commit]));
  console.log(pins);
  await withPair(spec, async (pair) => {
    const { guestbook, showcase } = pair;
    const { PNG } = await import("pngjs");
    const caption = "Lantern ferry";
    const browsers = [];
    const errors = [];
    const open = async (engine, width, path, plugin, handle) => {
      const browser = await engine.launch();
      browsers.push(browser);
      const context = await browser.newContext({
        viewport: { width, height: 860 },
        hasTouch: width < 500,
        serviceWorkers: "block",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(4500);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", async (r) => {
        const req = r.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return r.abort();
        if (url.pathname === path.split("?")[0])
          return r.fulfill({
            contentType: "text/html",
            body: '<meta name="viewport" content="width=device-width"><main id="root"></main>',
          });
        if (
          !url.pathname.startsWith(
            "/_emdash/api/plugins/composer-" + plugin + "/",
          )
        )
          return r.abort();
        const input =
          req.method() === "GET"
            ? Object.fromEntries(url.searchParams)
            : req.postDataJSON();
        const data = await handle(req, url, input);
        await r.fulfill({ json: { data } });
      });
      await page.goto(origin + path);
      for (const f of bundle.outputFiles)
        await (f.path.endsWith(".css")
          ? page.addStyleTag({ content: f.text })
          : page.addScriptTag({ content: f.text }));
      return page;
    };
    try {
      await checkInvitedGuest(guestbook, pins, PNG, (user, fixture) => {
        const handle = (req, _url, input) =>
          fixture.call(user, input, req.method() === "GET", {
            "X-EmDash-Request": req.headers()["x-emdash-request"] ?? "",
          });
        return user.role === 50
          ? open(chromium, 1440, "/people", "members", handle)
          : open(webkit, 390, "/me?view=apps", "members", handle);
      });
    } finally {
      await Promise.all(browsers.splice(0).map((b) => b.close()));
    }
    const rows = () =>
      guestbook.DB.prepare("SELECT id, status FROM photos").all();
    const media = () => guestbook.MEDIA.list({ prefix: "photos/" });
    assert.equal((await rows()).results.length, 0);
    await guestbook.post(
      "/api/guest-postcard",
      {
        caption,
        author: "Fixture",
        code: "hunter2",
        consent: false,
        png: PNG.sync
          .write(new PNG({ width: 120, height: 90, fill: true }))
          .toString("base64"),
      },
      400,
      false,
    );
    assert.equal((await rows()).results.length, 0);
    assert.equal((await media()).objects.length, 0);
    const { id, png } = await sendPostcard({
      chromium,
      pair,
      serve,
      caption,
      PNG,
    });
    assert.deepEqual((await rows()).results, [{ id, status: "pending" }]);
    assert.deepEqual(
      (await media()).objects.map((o) => o.key),
      ["photos/" + id + ".png"],
    );
    await guestbook.post(
      "/api/moderate",
      { id, status: "approved" },
      401,
      false,
    );
    const checkVisibility = async (visible) => {
      await checkPublicPostcard(
        guestbook.request,
        { id, caption, png, PNG },
        visible,
      );
      const html = await (await showcase.request("/")).text();
      assert.equal(html.includes("/guestbook/item/" + id), visible);
      assert.ok(html.includes("https://map.example.test/"));
    };
    await checkVisibility(false);
    const admin = async (engine, width) => {
      const page = await open(
        engine,
        width,
        "/admin",
        "miniapps",
        async (req, url, input) => {
          const request = new Request(adminOrigin + url.pathname, {
            method: req.method(),
            headers: {
              Origin: adminOrigin,
              "X-EmDash-Request": req.headers()["x-emdash-request"] ?? "",
            },
          });
          const data = await manageMiniapps(
            { user: { id: "fixture", role: 50 }, input, request },
            owners.get(pair),
            pins,
          );
          if (input.action === "reorder")
            console.log(width, input.action, data.ok ? "saved" : data.code);
          return data;
        },
      );
      const action = async (name, success) => {
        const control = page.getByRole("button", { name });
        if (width < 500) await control.tap();
        else await control.press("Enter");
        if (success)
          await page
            .locator(".ca-message")
            .filter({ hasText: success })
            .waitFor();
        await page
          .getByRole("button", { name: "Refresh apps" })
          .and(page.locator(":enabled"))
          .waitFor();
      };
      const titles = () =>
        page.locator("article.ca-card-row h3").allTextContents();
      return { page, action, titles };
    };
    try {
      const first = await admin(chromium, 1440);
      const beforeApproval = await downloadCapacity(
        first.page,
        pins.guestbook,
        1,
      );
      await first.action("Approve photo", "Photo approved");
      assert.notEqual(
        await downloadCapacity(first.page, pins.guestbook, 0),
        beforeApproval,
      );
      await first.action("Feature in Linkarooie", "Photo marked");
      await checkVisibility(true);
      const second = await admin(webkit, 390);
      await downloadCapacity(second.page, pins.guestbook, 0);
      for (const tab of [first, second]) {
        await tab.action("Linkarooie Curated");
        await tab.page.locator("article.ca-card-row").nth(2).waitFor();
        assert.deepEqual(await tab.titles(), ["Map", "Tides", caption]);
      }
      const map = second.page.locator("article.ca-card-row").filter({
        has: second.page.getByRole("heading", { name: "Map", exact: true }),
      });
      await map.getByText("Edit link", { exact: true }).tap();
      const draft = map.getByLabel("Link title");
      await draft.fill("Unsaved map edit");
      await first.action("Move Tides up", "Card order saved");
      const before = await first.titles();
      assert.deepEqual(before, ["Tides", "Map", caption]);
      await second.action("Move Lantern ferry up", "The card order changed");
      assert.equal(await draft.inputValue(), "Unsaved map edit");
      if (process.env.REVIEW)
        await second.page.locator(".ca-message").screenshot({
          path: process.env.REVIEW + "move-conflict.png",
        });

      assert.deepEqual(await second.titles(), before);
      await second.action("Move Lantern ferry up", "Card order saved");
      assert.deepEqual(await second.titles(), ["Tides", caption, "Map"]);
      assert.equal(await draft.inputValue(), "Unsaved map edit");
      const html = await (await showcase.request("/")).text();
      const positions = [
        "https://tides.example.test/",
        "/guestbook/item/" + id,
        "https://map.example.test/",
      ].map((href) => html.indexOf('href="' + href + '"'));
      assert.ok(
        positions[0] >= 0 &&
          positions[0] < positions[1] &&
          positions[1] < positions[2],
      );
      assert.ok(!html.includes("Unsaved map edit"));
      await second.action("Here / there Photo");
      const native = await first.page.context().newPage();
      native.setDefaultTimeout(6000);
      native.on("pageerror", (e) => errors.push(e.message));
      await checkModeration({
        page: native,
        pair,
        serve,
        tab: second,
        revision: pins.guestbook,
        id,
        checkVisibility,
      });
      assert.deepEqual(errors, []);
      console.log(
        "Isolated D1/R2, guest consent, owner pause and retry, support downloads, double-submit protection, pending privacy, denied moderation, approval, feature, conflict, retained draft, retry, public order, cancelled deletion, stale review, rejection, republication and removal passed.",
      );
    } finally {
      await Promise.all(browsers.map((browser) => browser.close()));
    }
  });
}
