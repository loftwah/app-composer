// Run manually with node tests/opportunity-measurement.browser.mjs.
// Run the real page scripts, intercept every write and discard the SQLite totals.
// No production counter, schema edit, external application or owner identity.
import assert from "node:assert/strict";

import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import {
  collectResourceAction,
  resourceActionSummary,
} from "../src/lib/resource-actions.ts";

const origin = process.argv[2] || "https://composer.loftwah.com";
assert(
  origin === "https://composer.loftwah.com" ||
    /^http:\/\/127\.0\.0\.1:\d+$/.test(origin),
);
const directory = "/opportunities";
const click = "organiser_click",
  stage = ["directory_open", "detail_open", click];
const get = async (path) => {
  const response = await fetch(origin + path, {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "X-Composer-Verification": "1" },
  });
  assert.equal(response.status, 200);
  return response;
};
const source = async () => (await (await get("/build.json")).json()).commit;
const revision = await source();
const { items } = await (
  await get(directory + "/data.json?show=all&limit=50")
).json();
const current = items.find(
  (x) => x.status === "open" && !x.needsRecheck && x.change && x.action,
);
const closed = items.find((x) => x.status === "closed");
assert(
  current && closed,
  "Need a current corrected opportunity and a closed one",
);
const path = (item) => directory + "/" + item.id;
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chrome" });

const day = new Date();
const DB = sqliteD1({
  schema:
    migration("0015_resource_actions.sql") +
    migration("0063_opportunity_actions.sql"),
});
const runtime = {
  PUBLIC_ORIGIN: origin,
  DB,
  USAGE_LIMIT: { limit: async () => ({ success: true }) },
};
const summary = async () =>
  (
    await resourceActionSummary(
      new Request(origin + "/api/resource-summary?resource=opportunities"),
      runtime,
      day,
    )
  ).json();
try {
  const before = await summary();
  assert.equal(before.total, null);
  for (const phone of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: phone ? 390 : 1366, height: 850 },
      hasTouch: phone,
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    const sent = [],
      outbound = [];

    await context.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (
        req.method() === "POST" &&
        url.href === origin + "/api/resource-actions"
      ) {
        const input = req.postDataJSON();
        const result = await collectResourceAction(
          new Request(url, {
            method: "POST",
            headers: req.headers(),
            body: req.postData(),
          }),
          runtime,
          day,
        );
        sent.push({
          status: result.status,
          input,
          referrer: req.headers().referer,
          cookie: req.headers().cookie,
        });
        return route.fulfill({ status: result.status });
      }
      if (url.origin === origin && req.method() === "GET") {
        return route.continue({
          headers: { ...req.headers(), "X-Composer-Verification": "1" },
        });
      }
      if (req.isNavigationRequest() && url.origin !== origin)
        outbound.push(url.href);
      return route.fulfill({ status: 204 });
    });
    const open = async (target) => {
      const done = page.waitForResponse(
        (r) => r.url() === origin + "/api/resource-actions",
      );
      await target();
      await done;
    };
    const activate = (link) => (phone ? link.tap() : link.press("Enter"));
    await open(() => page.goto(origin + directory));
    await open(() =>
      activate(page.locator('#directory h3 a[href="' + path(current) + '"]')),
    );
    const organiser = page.getByRole("link", {
      name: "Continue to the organiser",
      exact: true,
    });
    await organiser.evaluate((link) =>
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 })),
    );
    await page.waitForLoadState("networkidle");
    assert.equal(sent.length, 2, "Synthetic events are excluded");
    const follow = async (link, url) => {
      await Promise.all([
        page.waitForRequest(
          (request) => request.isNavigationRequest() && request.url() === url,
          { timeout: 10000 },
        ),
        activate(link),
      ]);
    };
    await open(() => follow(organiser, current.action));
    await open(() => page.goto(origin + path(closed)));
    await follow(
      page.getByRole("link", {
        name: "Read the organiser’s current status",
        exact: true,
      }),
      closed.source,
    );
    await page.waitForLoadState("networkidle");
    assert.equal(sent.length, 4, "Status links are excluded");
    for (const query of ["qa=fixture", "analytics=off"]) {
      await page.goto(origin + directory + "?" + query);
      assert.equal(
        await page
          .locator(
            'form[aria-label="Filter opportunities"] input[name="analytics"]',
          )
          .inputValue(),
        "off",
      );
      await activate(
        page.locator('#directory h3 a[href^="' + path(current) + '"]'),
      );
      await page.waitForURL(origin + path(current) + "?analytics=off");
      assert.equal(await organiser.getAttribute("href"), current.action);
      await follow(organiser, current.action);
    }
    await page.waitForLoadState("networkidle");
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
    );
    await page.goto(origin + path(current));
    await follow(organiser, current.action);
    await page.waitForLoadState("networkidle");
    assert.deepEqual(
      sent,
      [...stage, "detail_open"].map((action) => ({
        status: 204,
        input: { contract: 1, resource: "opportunities", action },
        referrer: undefined,
        cookie: undefined,
      })),
    );
    assert(
      outbound.includes(current.action) && outbound.includes(closed.source),
    );
    console.log(
      phone ? "390px touch" : "1366px keyboard",
      sent.map((x) => x.input.action),
    );
    await context.close();
  }
  assert.equal(await source(), revision, "Repeat on a stable release");
  const report = await summary();
  assert.deepEqual(
    Object.fromEntries(report.rows.map((x) => [x.action, x.n])),
    { directory_open: 2, detail_open: 4, organiser_click: 2 },
  );
  console.log(
    JSON.stringify({
      revision,
      current: current.id,
      closed: closed.id,
      fixture: true,
      rows: report.rows,
      limits: report.limits,
    }),
  );
} finally {
  DB.cleanup();
  await browser.close();
}
