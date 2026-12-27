// Run manually with node tests/opportunity-measurement.browser.mjs.
// Read public HTML once, replay locally and discard the SQLite totals.
// No production counter, schema edit, external application or owner identity.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import {
  resourceIds,
  resourceActions,
  resourceActionPayload,
} from "../src/lib/resource-action-contract.ts";
import {
  collectResourceAction,
  resourceActionSummary,
} from "../src/lib/resource-actions.ts";

const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const origin = "https://composer.loftwah.com",
  directory = "/opportunities";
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
const pages = new Map(
  await Promise.all(
    [directory, path(current), path(closed)].map(async (p) => [
      p,
      await (await get(p)).text(),
    ]),
  ),
);
assert.equal(await source(), revision, "Repeat on a stable release");

// Freeze the proposed labels only inside this test process and its browser.
// Both the shipped input contract and the shipped SQL currently reject them.
assert.equal(resourceActionPayload("opportunities", click), null);
const schema = migration("0015_resource_actions.sql");
const baseline = sqliteD1({ schema });
try {
  await assert.rejects(
    baseline
      .prepare(
        "INSERT INTO composer_resource_usage VALUES ('2026-12-01','opportunities','organiser_click',1)",
      )
      .run(),
    /CHECK/,
  );
} finally {
  baseline.cleanup();
}
const trialSchema = schema
  .replace("resource IN (", "resource IN ('opportunities',")
  .replace(
    "action IN (",
    "action IN (" + stage.map((x) => "'" + x + "'").join(",") + ",",
  );
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {resourceIds,resourceActions} from "./src/lib/resource-action-contract.ts";
import {installResourceActions,recordResourceAction} from "./src/browser/resource-actions.ts";
resourceIds.push("opportunities");
resourceActions.push(...${JSON.stringify(stage)});
addEventListener("DOMContentLoaded",()=>{
 const directory=document.querySelector("#directory .directory");
 const detail=document.querySelector("article.opportunity");
 if(!directory&&!detail)return;
 recordResourceAction("opportunities",directory?"directory_open":"detail_open");
 const link=detail?.querySelector(".actions > a.button");
 if(link?.textContent.trim()==="Continue to the organiser" && link.href===${JSON.stringify(current.action)}){
   link.dataset.resourceAction="organiser_click";
   link.dataset.resourceId="opportunities";
 }
 installResourceActions();
});
`,
  },
  bundle: true,
  write: false,
});
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chrome" });
resourceIds.push("opportunities");
resourceActions.push(...stage);
const day = new Date();
const DB = sqliteD1({ schema: trialSchema });
const runtime = {
  PUBLIC_ORIGIN: origin,
  DB,
  USAGE_LIMIT: { limit: async () => ({ success: true }) },
};
const summary = async () =>
  (
    await resourceActionSummary(
      new Request(origin + "/api/resource-summary"),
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
    await page.addInitScript({ content: bundle.outputFiles[0].text });
    await page.route("**/*", async (route) => {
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
      if (
        req.isNavigationRequest() &&
        url.origin === origin &&
        pages.has(url.pathname)
      ) {
        return route.fulfill({
          contentType: "text/html",
          headers: {
            "Content-Security-Policy":
              "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'",
          },
          body: pages.get(url.pathname),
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
    await open(() => page.goto(origin + directory + "?q=fixture-only"));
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
      await page.goto(origin + path(current) + "?" + query);
      await follow(organiser, current.action);
    }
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
