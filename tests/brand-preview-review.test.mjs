import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import { manageAdminBrand } from "../src/lib/admin-brand.ts";
import {
  stageBrandAppearanceReturn,
  brandDefaults,
  brandReturnVersion,
} from "../src/lib/admin-brand-contract.ts";
import {
  references,
  reviewNote,
  prepareBrief,
} from "../src/lib/brand-preview-review.ts";
import identity from "../src/lib/build.json" with { type: "json" };

const origin = "https://composer.example";
const target = {
  account: "fictional",
  app: "composer",
  environment: "preview",
};
const build = identity.commit;
const config = {
  ...brandDefaults(target),
  siteName: "Field Notse",
  footerLabel: "Preveiw",
  skin: "workshop-press",
  skinPressure: 4,
  density: "compact",
  typeScale: "standard",
};
const notes = [
  "Title spelling",
  "Footer spelling",
  "Room for phone rows",
  "Larger text",
  "Lighter edge",
].map((note, i) => ({
  screen: "workflows",
  viewport: i === 2 || i === 3 ? "Phone" : "Desktop",
  region: ["Top left", "Bottom left", "Middle left", "Centre", "Middle right"][
    i
  ],
  theme: "light",
  note: " " + note + "\n",
  reference: i ? "none" : "mark",
}));
const review = {
  id: crypto.randomUUID(),
  origin,
  target,
  notes,
  build,
  revision: 1,
  judgement: "Request changes",
  agent: "Fictional reviewer",
};
const save = { action: "preview-review", actor: "owner", review };
const history = { action: "preview-history" };
async function fixture(t) {
  let before;
  const DB = sqliteD1({
    schema:
      `CREATE TABLE users(id TEXT,role INTEGER,disabled INTEGER);
INSERT INTO users VALUES('owner',50,0), ('other',50,0),('disabled',50,1);` +
      migration("0020_admin_brand_studio.sql") +
      migration("0069_brand_preview_reviews.sql"),
    interleave: (sql) => before?.(sql, DB),
  });
  t.after(DB.cleanup);
  const call = (input, options = {}) =>
    manageAdminBrand(
      {
        input,
        user: { id: options.actor ?? "owner", role: options.role ?? 50 },
        request: new Request(origin + "/admin", {
          method:
            input.action === "read" || input.action === "preview-history"
              ? "GET"
              : "POST",
          headers: {
            Origin: origin,
            "X-EmDash-Request": "1",
            ...options.headers,
          },
        }),
      },
      {
        PUBLIC_ORIGIN: origin,
        RESOURCE_ACCOUNT_ID: options.account ?? target.account,
        RESOURCE_ENVIRONMENT: target.environment,
        DB,
      },
    );
  const saved = await call({ action: "save", expectedRevision: 0, config });
  assert.equal(saved.revision, 1);
  return { call, saved, hook: (f) => (before = f) };
}
test("raw batches survive uncertain acknowledgement, edits never overwrite judgement", async (t) => {
  const { call } = await fixture(t);
  const saved = await call(save);
  assert.equal(saved.ok, true);
  assert.deepEqual(await call(save), saved);
  assert.deepEqual((await call(history)).reviews[0].notes, notes);
  assert.equal(
    (await call({ ...save, review: { ...review, agent: "Other" } })).code,
    "CONFLICT",
  );
  const rejection = {
    ...review,
    id: crypto.randomUUID(),
    previous: review.id,
    judgement: "Reject suggestion",
  };
  assert.deepEqual(
    (await call({ ...save, review: rejection })).reviews.map(
      (r) => r.judgement,
    ),
    ["Reject suggestion", "Request changes"],
  );
  assert.equal((await call(history, { actor: "other" })).reviews.length, 0);
  assert.equal(
    (await call(history, { account: "elsewhere" })).reviews.length,
    0,
  );
  assert.equal((await call(history, { actor: "disabled" })).code, "FORBIDDEN");
  assert.equal((await call(history, { role: 20 })).code, "FORBIDDEN");
  assert.equal(
    (await call(history, { headers: { Authorization: "Bearer fixture" } }))
      .code,
    "FORBIDDEN",
  );
  assert.equal((await call(save, { actor: "other" })).code, "FORBIDDEN");
  assert.equal(
    (await call(save, { headers: { Origin: "https://other.example" } })).code,
    "FORBIDDEN",
  );
});
test("targets cannot escape account, build, revision or finite approved evidence", async (t) => {
  const { call, hook } = await fixture(t);
  for (const patch of [
    { target: { ...target, account: "other" } },
    { revision: 8 },
    { build: "1".repeat(40) },
    { origin: "https://other.example" },
    { previous: crypto.randomUUID() },
    { notes: [] },
    { notes: Array(9).fill(notes[0]) },
  ]) {
    assert.equal(
      (await call({ ...save, review: { ...review, ...patch } })).ok,
      false,
    );
  }
  for (const patch of [
    { note: "secret=abcdef01234" },
    { note: "data:image/png;base64,abcdef" },
    { note: "https://private.example" },
    { screen: "other" },
    { reference: "private" },
    { selector: "#name" },
    { domText: "secret" },
    {
      point: {
        element: "span",
        left: 10,
        right: 10,
        top: 0,
        bottom: 20,
        scrollY: 0,
        scrollX: 0,
      },
    },
  ])
    assert.equal(
      reviewNote.safeParse({ ...notes[0], ...patch }).success,
      false,
    );
  for (const { path, sha256 } of Object.values(references))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("../public" + path, import.meta.url)))
        .digest("hex"),
      sha256,
    );
  hook((sql, db) => {
    if (sql.startsWith("INSERT INTO composer_brand_preview_reviews"))
      db.migrate("UPDATE users SET disabled=1 WHERE id='owner'");
  });
  assert.equal((await call(save)).ok, false);
});
test("five fictional defects, scoped return, no repeat and immutable original", async (t) => {
  const { call, saved } = await fixture(t);
  const record = (await call(save)).reviews[0];
  const { base, text } = prepareBrief(record);
  assert.ok(
    text.includes("390") && text.includes("1280") && !text.includes("actor_id"),
  );
  const changes = {
    siteName: "Field Notes",
    footerLabel: "Preview",
    density: "comfortable",
    typeScale: "large",
    skinPressure: 1,
  };
  const proposal = { base, changes, schema: brandReturnVersion };
  assert.throws(() =>
    stageBrandAppearanceReturn(proposal, saved, build, origin, {
      ...base,
      reviewId: crypto.randomUUID(),
    }),
  );
  const stage = stageBrandAppearanceReturn(
    proposal,
    saved,
    build,
    origin,
    base,
  );
  assert.equal(stage.differences.length, 5);
  const write = {
    action: "save",
    expectedBuild: build,
    expectedRevision: 1,
    reviewId: record.id,
    config: stage.candidate,
  };
  for (const patch of [
    { expectedBuild: "0".repeat(40) },
    { reviewId: crypto.randomUUID() },
    { expectedBuild: undefined },
  ]) {
    assert.equal((await call({ ...write, ...patch })).ok, false);
  }
  assert.equal((await call(write, { actor: "other" })).ok, false);
  const result = await call(write);
  assert.deepEqual(result.draft, { ...config, ...changes });
  assert.equal(result.publishedVersion, null);
  assert.equal((await call(write)).code, "CONFLICT");
  const reopened = await call({ action: "read" });
  assert.deepEqual(reopened.history[1].config, config);
  assert.deepEqual((await call(history)).reviews, [{ ...record, returned: 2 }]);
  assert.equal(
    (await call({ ...save, review: { ...review, id: crypto.randomUUID() } }))
      .code,
    "CONFLICT",
  );
});

test("reject and keep records cannot be claimed as agent returns", async (t) => {
  const { call } = await fixture(t);
  for (const judgement of ["Keep this result", "Reject suggestion"]) {
    const item = { ...review, id: crypto.randomUUID(), judgement };
    assert.ok((await call({ ...save, review: item })).ok);
    assert.equal(
      (
        await call({
          action: "save",
          expectedRevision: 1,
          reviewId: item.id,
          expectedBuild: build,
          config: { ...config, skinPressure: 1 },
        })
      ).ok,
      false,
    );
  }
  assert.equal((await call({ action: "read" })).revision, 1);
  assert.equal(
    reviewNote.safeParse({ ...notes[0], note: "sk-proj-fictitious-test-value" })
      .success,
    false,
  );
});
