import assert from "node:assert/strict";
import test from "node:test";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";
import {
  collectResourceAction,
  purgeResourceActions,
  resourceActionSummary,
} from "../src/lib/resource-actions.ts";

const origin = "https://example.test";
const date = new Date("2026-12-27T04:00:00Z");
const fixture = (t) => {
  const DB = sqliteD1({ schema: migration("0015_resource_actions.sql") });
  t.after(() => DB.cleanup());
  const limited = [];
  const runtime = {
    DB,
    PUBLIC_ORIGIN: origin,
    USAGE_LIMIT: {
      limit: async ({ key }) => {
        limited.push(key);
        return { success: true };
      },
    },
  };
  const send = (body = {}, headers = {}, query = "") =>
    collectResourceAction(
      new Request(origin + "/api/resource-actions" + query, {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          contract: 1,
          resource: "opportunities",
          action: "organiser_click",
          ...body,
        }),
      }),
      runtime,
      date,
    );
  const summary = (q = "?resource=opportunities") =>
    resourceActionSummary(
      new Request(origin + "/api/resource-summary" + q),
      runtime,
      date,
    );
  return { DB, send, summary, limited, runtime };
};
const addition = migration("0063_opportunity_actions.sql");

test("the additive migration preserves resource counts and separates reader activity", async (t) => {
  const { DB, send, summary } = fixture(t);
  assert.equal((await send({ resource: "hook", action: "copy" })).status, 204);
  const before = await (await summary("")).json();
  assert.equal(before.total, 1);
  assert.equal((await send()).status, 503);
  assert.equal((await summary()).status, 503);
  DB.migrate(addition);
  assert.equal((await (await summary()).json()).total, null);
  for (const action of ["directory_open", "detail_open", "organiser_click"])
    assert.equal((await send({ action })).status, 204);
  assert.deepEqual(await (await summary("")).json(), before);
  assert.equal(
    (await (await summary("?days=30&resource=opportunities")).json()).total,
    3,
  );
  for (const query of [
    "?resource=hook",
    "?resource=opportunities&resource=opportunities",
    "?resource=opportunities&days=90",
    "?resource=opportunities&id=private",
  ]) {
    assert.equal((await summary(query)).status, 400);
  }
  await assert.rejects(
    DB.prepare(
      "INSERT INTO composer_opportunity_usage VALUES('2026-12-27','opportunities','copy',1)",
    ).run(),
    /CHECK/,
  );
  await assert.rejects(
    DB.prepare(
      "INSERT INTO composer_opportunity_usage VALUES('2026-12-27','hook','detail_open',1)",
    ).run(),
    /CHECK/,
  );
});

test("the opportunity counter rejects mixed labels and suppresses opted-out and verification traffic before rate limiting", async (t) => {
  const { DB, send, summary, limited, runtime } = fixture(t);
  DB.migrate(addition);
  for (const body of [
    { resource: "change" },
    { action: "download" },
    { listing: "fixture" },
    { action: "apply" },
    { contract: 2 },
  ])
    assert.equal((await send(body)).status, 400);
  for (const headers of [
    { Origin: "https://other.test" },
    { "Sec-Fetch-Site": "cross-site" },
  ])
    assert.equal((await send({}, headers)).status, 403);
  for (const headers of [
    { "Sec-GPC": "1" },
    { DNT: "1" },
    { "X-Composer-Verification": "1" },
    { Referer: origin + "/opportunities?qa=" },
  ])
    assert.equal((await send({}, headers)).status, 204);
  for (const query of ["?qa=", "?qa=trial", "?analytics=on&analytics=off"])
    assert.equal((await send({}, {}, query)).status, 204);
  assert.deepEqual(limited, []);
  runtime.USAGE_LIMIT.limit = async () => ({ success: false });
  assert.equal((await send()).status, 429);
  assert.equal((await (await summary()).json()).total, null);
});

test("a capped day and its 35-day retention match the existing counter", async (t) => {
  const { DB, send, summary } = fixture(t);
  DB.migrate(addition);
  for (const [table, resource, action] of [
    ["composer_resource_usage", "change", "copy"],
    ["composer_opportunity_usage", "opportunities", "organiser_click"],
  ]) {
    await DB.prepare(
      `INSERT INTO ${table} VALUES('2026-12-27',?1,?2,999),('2026-11-22',?1,?2,1),('2026-11-23',?1,?2,1)`,
    )
      .bind(resource, action)
      .run();
    for (let i = 0; i < 2; i++)
      assert.equal((await send({ resource, action })).status, 204);
  }
  await purgeResourceActions(DB, date);
  for (const table of [
    "composer_resource_usage",
    "composer_opportunity_usage",
  ]) {
    assert.deepEqual(
      (await DB.prepare(`SELECT day,n FROM ${table} ORDER BY day`).all())
        .results,
      [
        { day: "2026-11-23", n: 1 },
        { day: "2026-12-27", n: 1000 },
      ],
    );
  }
  assert.equal((await (await summary()).json()).total, 1000);
});
