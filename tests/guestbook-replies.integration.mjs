// Optional local integration replay. Run with a trusted Guestbook checkout beside
// Composer or set GUESTBOOK_ROOT. Both databases and all HTTP requests are local.
// BUILD_SHA emulates the configured pin. Verify deployed source separately.
import { readFileSync } from "node:fs";

import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  fixture,
  saved,
  user,
  instance,
  origin,
  account,
} from "./helpers/resource-fixture.mjs";
import { workspaceForUser, publishStack } from "../src/lib/stacks.mjs";
import {
  applyStackResources,
  resourcePublication,
} from "../src/lib/stack-resources.ts";
import { manageEnquiries } from "../src/lib/private-enquiries.ts";
import {
  publishedEnquiry,
  publicEnquiryRequest,
} from "../src/lib/public-enquiries.ts";
import { appSettings } from "../src/lib/app-settings.mjs";
import { resourceConnection } from "../src/lib/resource-client.ts";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { manageInboxJourney } from "../src/lib/inbox-journey.ts";
import { enquiryForm } from "../src/lib/enquiry-form.ts";
const root = fileURLToPath(new URL("../", import.meta.url));
const guestRoot = resolve(
  process.env.GUESTBOOK_ROOT || resolve(root, "../app-composer-guestbook"),
);
const { default: worker } = await import(
  pathToFileURL(resolve(guestRoot, "src/app.ts")).href
);
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const source = appSettings.guestbook.source.commit;
async function prepared() {
  const f = fixture();
  const guestdb = init(f);
  const space = await workspaceForUser(f.db, user),
    draft = await saved(f, space.id, "Fictional private enquiries", [
      instance("fictional-enquiry-instance", "Fictional enquiry book"),
    ]);
  const applied = await applyStackResources(
      f.db,
      user.id,
      space.id,
      draft.id,
      draft.revision,
      f.runtime,
    ),
    resource = applied.resources[0].resource,
    document = await resourcePublication(
      f.db,
      space.id,
      draft.id,
      applied.stack.draft,
      f.runtime,
    ),
    published = await publishStack(
      f.db,
      space.id,
      draft.id,
      applied.stack.revision,
      document,
      user.id,
    );
  const route = (input, reading = false, caller = { ...user, role: 20 }) =>
    manageEnquiries(
      {
        input,
        user: caller,
        request: new Request(
          origin +
            "/_emdash/api/plugins/composer-stacks/" +
            (reading ? "enquiriesRead" : "enquiriesWrite"),
          {
            method: reading ? "GET" : "POST",
            headers: { Origin: origin, "X-EmDash-Request": "1" },
          },
        ),
      },
      f.runtime,
    );
  return { ...f, space, published, resource, route, guestdb };
}
function guest() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const name of [
    "0001.sql",
    "0002_owned_resources.sql",
    "0003_portability_lineage.sql",
    "0004_private_enquiries.sql",
    "0005_reply_consent.sql",
  ])
    sqlite.exec(readFileSync(guestRoot + "/migrations/" + name, "utf8"));
  const statement = (sql, params = []) => ({
    sql,
    params,
    bind(...values) {
      return statement(sql, values);
    },
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...params) };
    },
    async run() {
      return {
        success: true,
        meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) },
      };
    },
  });
  const env = {
    DB: {
      prepare: statement,
      async batch(items) {
        sqlite.exec("BEGIN IMMEDIATE");
        let results;
        try {
          results = items.map((s) => ({
            success: true,
            results: sqlite.prepare(s.sql).all(...s.params),
          }));
          sqlite.exec("COMMIT");
        } catch (e) {
          sqlite.exec("ROLLBACK");
          throw e;
        }
        return results;
      },
    },
    MEDIA: {},
    OWNER_API_TOKEN: "fictional-owner-token",
    PUBLIC_ORIGIN: origin,
    RESOURCE_ACCOUNT_ID: account,
    RESOURCE_ENVIRONMENT: "production",
  };
  globalThis.BUILD_SHA = source;
  globalThis.MANIFEST = { id: "guestbook", contract: 1 };
  return { sqlite, env };
}

function init(f) {
  const x = guest();
  for (const name of [
    "0013_enquiry_notifications.sql",
    "0017_inbox_journey.sql",
    "0030_enquiry_reply_jobs.sql",
  ])
    f.sqlite.exec(readFileSync(root + "/migrations/" + name, "utf8"));
  f.runtime.GUESTBOOK = {
    async fetch(req) {
      const res = await worker.fetch(req, x.env, { waitUntil() {} });
      return res;
    },
  };
  return x.sqlite;
}
const body = [
  "Hello, and thank you for the fictional reading-club enquiry.",
  "",
  "You asked about a private events page. I can prepare one page with the",
  "reading dates and a short sign-up note. This reply is fictional test text.",
].join("\n");

async function draft(f, patch = {}) {
  const current = await f.journey();
  return f.call(
    {
      action: "replyDraft",
      item: f.item().id,
      expectedRevision: current.reply.draft?.revision ?? 0,
      body,
      generator: "agent",
      generatorId: "composer-agent/reading-club",
      ...patch,
    },
    { selected: f.runtime },
  );
}
async function approve(f, journey) {
  return f.call(
    {
      action: "replyApprove",
      item: f.item().id,
      expectedRevision: journey.reply.draft.revision,
      expectedDigest: journey.reply.draft.digest,
    },
    { selected: f.runtime },
  );
}
async function exportNow(f, journey) {
  return f.call(
    {
      action: "replyExport",
      item: f.item().id,
      expectedApproval: journey.reply.approval.id,
      expectedDigest: journey.reply.draft.digest,
    },
    { selected: f.runtime },
  );
}

async function run(engine, width, mode = "allow") {
  const f = await prepared();
  let browser;
  try {
    const { resource, space: workspace, runtime, guestdb } = f,
      owner = { ...user, role: 20, email: "owner@example.test" };
    // Compare the same isolated contact journey before cutover, with
    // notifications broken after migration, and after a subsequent edit.
    const migration = mode.startsWith("migration-");
    const mailKeys = [];
    if (migration) {
      Object.assign(runtime, {
        ENQUIRY_NOTIFICATIONS_ENABLED: "true",
        ENQUIRY_NOTIFICATION_RECIPIENT: owner.email,
        RESEND_API_KEY: "fixture-only",
        RESEND_FROM_ADDRESS: "studio@example.test",
        RESEND_ALLOWED_RECIPIENTS: owner.email,
      });
      f.sqlite.prepare(
        "INSERT INTO creator_enquiry_notification_preferences(workspace_id,resource_id,owner_id,enabled,destination_digest,revision,updated_at) VALUES(?,?,?,1,?,1,?)"
      ).run(workspace.id, resource, owner.id, createHash("sha256").update(owner.email).digest("hex"), new Date().toISOString());
    }
    const instanceID = "fictional-enquiry-instance";
    const command = {
      action: "configure",
      workspace: workspace.id,
      resource,
      source,
      operation: crypto.randomUUID(),
      expectedVersion: 2,
      expectedScopeRevision: 0,
      enabled: true,
      formVersion: 2,
      mode: "publication",
      stack: f.published.id,
      instance: instanceID,
      publication: f.published.publishedRevision,
    };
    const result = await f.route(command);
    assert(result.ok, result.message);
    const form = await publishedEnquiry(
      f.runtime,
      f.published.slug,
      instanceID,
    );
    assert.equal(form.form.contacts, true);
    const path = "/s/" + f.published.slug + "/enquiry/" + instanceID;
    browser = await engine.launch();
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: width < 500,
      hasTouch: width < 500,
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(5000);
    const errors = [],
      intents = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === path)
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;padding:1rem}*{box-sizing:border-box}input,textarea,select{max-width:100%}fieldset{min-width:0}</style>' +
            enquiryForm(
              path,
              "",
              source,
              origin,
              mode === "migration-edited" ? "Revised studio" : "Fictional studio",
              form.selected.key,
              2,
            ),
        });
      if (url.pathname.startsWith("/brand/enquiries/"))
        return route.fulfill({ path: root + "/public" + url.pathname });
      if (
        url.pathname === path + "/submit" ||
        url.pathname === path + "/receipt"
      ) {
        const headers = await req.allHeaders();
        headers["cf-connecting-ip"] = "192.0.2." + String(20 + intents.length);
        const response = await publicEnquiryRequest(
          new Request(req.url(), {
            method: "POST",
            headers,
            body: req.postData(),
          }),
          runtime,
          f.published.slug,
          instanceID,
          url.pathname.endsWith("submit") ? "submit" : "receipt",
        );
        const content = await response.json();
        if (response.status === 201) {
          const intent = req.postDataJSON().intent;
          assert.deepEqual(content, { contract: 1, intent, received: true });
          intents.push(intent);
        }
        return route.fulfill({ status: response.status, json: content });
      }
      return route.abort();
    });
    for (const yes of [false, true]) {
      assert.equal((await page.goto(origin + path)).status(), 200);
      await page.locator("[data-send]:enabled").waitFor();
      await page.fill("[name=title]", yes ? "Consent brief" : "No address");
      await page.fill("[name=goal]", "A fictional studio event");
      await page.check("[name=consent]");
      if (yes) {
        await page.check("[name=replyConsent]");
        await page.fill("[name=recipient]", "fictional@example.test");
      }
      await page.click("[data-send]");
      await page
        .locator("[data-status]")
        .filter({ hasText: /received privately/i })
        .waitFor();
      assert(
        !(await page.evaluate(() =>
          JSON.stringify([sessionStorage, localStorage]).includes("fictional@"),
        )),
      );
    }
    assert.deepEqual(errors, []);
    const inbox = await f.route(
      { action: "inbox", resource, workspace: workspace.id },
      true,
    );
    assert(inbox.ok, inbox.message);
    const plain = await f.route(
      { action: "export", resource, workspace: workspace.id },
      true,
    );
    assert(plain.ok, plain.message);
    assert(!JSON.stringify([inbox, plain]).includes("fictional@example.test"));
    assert.equal(inbox.inbox.items.length, 2);
    assert.equal(
      f.sqlite
        .prepare("SELECT count(*) n FROM creator_enquiry_reply_jobs")
        .get().n,
      1,
    );
    assert.equal(
      f.sqlite
        .prepare(
          "SELECT count(*) n FROM creator_enquiry_workflow_runs WHERE item_id IS NOT NULL",
        )
        .get().n,
      2,
    );
    assert.equal(intents.length, 2);

    const call = (
      input,
      { reading = false, caller = owner, selected = runtime } = {},
    ) =>
      manageInboxJourney(
        {
          user: caller,
          input: { workspace: workspace.id, resource, ...input },
          request: new Request(
            origin +
              "/_emdash/api/plugins/composer-stacks/journey" +
              (reading ? "Read?action=journey" : "Write"),
            {
              method: reading ? "GET" : "POST",
              headers: { Origin: origin, "X-EmDash-Request": "1" },
            },
          ),
        },
        selected,
        async (_url, options) => {
          mailKeys.push(options.headers["Idempotency-Key"]);
          return mode === "migration-cutover" && mailKeys.length === 1
            ? new Response("{}", { status: 429 })
            : Response.json({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" });
        },
      );
    const journey = (selected = runtime, caller = owner) =>
      call(
        { action: "journey", item: selectedItem.id },
        { reading: true, selected, caller },
      );
    const item = () => selectedItem;
    let selectedItem;
    for (const yes of [false, true]) {
      selectedItem = inbox.inbox.items.find(
        (i) => i.values.title === (yes ? "Consent brief" : "No address"),
      );
      assert(selectedItem);
      const ctx = { runtime, call, journey, item };
      const read = await journey();
      assert(read.ok, read.message);
      assert.equal(read.reply.eligible, yes);
      if (migration) {
        if (!yes) continue;
        const run = action => call({action, item: selectedItem.id});
        const ready = await run("process");
        assert.equal(ready.delivery?.state, "ready", JSON.stringify(ready.next ?? ready.code));
        assert.equal(mailKeys.length, 0);
        let result = await run("send");
        if (mode === "migration-cutover") {
          assert.equal(result.delivery.state, "failed");
          assert.equal(result.next.kind, "send");
          assert.equal((await journey()).enquiry.id, selectedItem.id);
          assert.equal((await page.goto(origin + path)).status(), 200);
          console.log(mode, "form 200, saved, owner retrieved, provider rejected, retry available");
          result = await run("send");
        }
        assert.equal(result.delivery.state, "accepted");
        assert.match(result.delivery.reason, /Delivery and reading have not been verified/);
        assert.equal((await run("send")).code, "CONFLICT");
        assert.equal(new Set(mailKeys).size, 1);
        console.log(mode, "form 200, saved, owner retrieved, notification accepted, delivery unknown", mailKeys.length, "attempt(s)");
        continue;
      }
      const drafted = await draft(ctx);
      if (!yes) {
        assert(!drafted.ok);
        continue;
      }
      assert(drafted.ok, drafted.message);
      const approved = await approve(ctx, drafted);
      assert(approved.ok, approved.message);
      const conn = resourceConnection(runtime, workspace.id);
      const secret = await conn.enquiry(resource, "reply-export");
      assert.equal(secret.status, 200);
      assert.equal(secret.body.format, "guestbook.private-enquiries/v2");
      const retained = secret.body.items.find((i) => i.id === item().id);
      assert.equal(retained.producer_source, source);
      assert.equal(retained.reply.recipient, "fictional@example.test");
      const wrong = await resourceConnection(
        runtime,
        "other-workspace",
      ).enquiry(resource, "reply-export");
      assert(wrong.status >= 400);
      assert(!JSON.stringify(wrong).includes("fictional@example.test"));
      if (mode !== "allow") {
        if (mode === "expired")
          guestdb
            .prepare(
              "UPDATE guestbook_enquiries SET expires_at=datetime('now','-1 second') WHERE id=?",
            )
            .run(item().id);
        if (mode === "erased") {
          const deleted = await f.route({
            action: "delete",
            resource,
            workspace: workspace.id,
            source,
            operation: crypto.randomUUID(),
            expectedVersion: secret.body.resource.version,
            item: item().id,
            expectedRevision: item().revision,
          });
          assert(deleted.ok, deleted.message);
        }
        if (mode === "closed") {
          const closed = await f.route({
            ...command,
            enabled: false,
            expectedVersion: secret.body.resource.version,
            operation: crypto.randomUUID(),
            expectedScopeRevision: 1,
          });
          assert(closed.ok, closed.message);
        }
        const stale = await exportNow(ctx, approved);
        assert(!stale.ok);
        assert(!stale.manualExport);
        assert(!JSON.stringify(stale).includes("fictional@example.test"));
        const reason = await conn.enquiry(
          resource,
          "reply-export",
          undefined,
          undefined,
          { replyStatus: item().id },
        );
        assert.equal(reason.body.reason, mode);
        assert(!JSON.stringify(reason).includes("fictional@example.test"));
        console.log(
          width,
          mode,
          "approval no longer usable",
          stale.code,
          reason.body.reason,
        );
        continue;
      }
      const exported = await exportNow(ctx, approved);
      assert(exported.ok, exported.message);
      assert.equal(exported.manualExport.sent, false);
      assert.equal(exported.manualExport.recipient, "fictional@example.test");
      assert.equal(exported.manualExport.body, body);
      assert.equal(
        f.sqlite
          .prepare("select count(*) n from creator_enquiry_reply_jobs")
          .get().n,
        1,
      );
      console.log(
        width,
        "approval, service export, recipient and manual only passed",
      );
    }
  } finally {
    await browser?.close();
    f.close();
    f.guestdb.close();
  }
}
for (const mode of ["migration-before", "migration-cutover", "migration-edited", "expired", "erased", "closed", "allow"])
  await run(chromium, 1440, mode);
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
])
  await run(engine, width);
