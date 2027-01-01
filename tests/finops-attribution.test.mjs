import test from "node:test";
import assert from "node:assert/strict";
import { collect, recordedMapping } from "../scripts/finops-attribution.mjs";
import { buildAttribution } from "../src/lib/cost-attribution.ts";
import { DEFAULT_MAX_REQUESTS } from "../src/lib/provider-inventory.mjs";

const account = "a".repeat(32);
const now = new Date("2026-11-30T12:00:00Z");
const configuration = {
  account_id: account,
  name: "site",
  d1_databases: [{ database_name: "site-db", database_id: "expected-db" }],
  r2_buckets: [{ bucket_name: "media" }],
};
const mapping = recordedMapping(configuration);
const view = (observation) =>
  buildAttribution({ mapping, observation, now: +now });
const reply = (result, result_info) =>
  Response.json({ success: true, errors: [], result, result_info });
const empty = { payloadSize: 0, objectCount: 0, end: now.toISOString() };
function fixture(change = () => undefined) {
  const calls = [];
  const request = async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, "https://api.cloudflare.com");
    assert.equal(options.method, "GET");
    const path = u.pathname.split(account)[1];
    calls.push(path);
    const override = change(path, u.searchParams);
    if (override) return override;
    if (path === "/") return reply({ id: account });
    if (path === "/workers/scripts") return reply([{ id: "site" }]);
    if (path === "/d1/database")
      return reply([{ name: "site-db", uuid: "expected-db", file_size: 0 }]);
    if (path === "/r2/buckets") return reply({ buckets: [{ name: "media" }] });
    if (path.endsWith("/usage")) return reply(empty);
    throw Error("Unexpected read");
  };
  return {
    calls,
    read: () => collect({ account, token: "fictional", request, now }),
  };
}

test("a measured zero survives with its provider timestamp", async () => {
  const result = view(await fixture().read());
  for (const row of result.rows.slice(1))
    assert.equal(row.measures[0].value, 0);
  assert.equal(result.rows[2].measures[0].periodEnd, empty.end);
});

test("reject account substitution and failed inventory envelopes", async () => {
  for (const fail of [
    (p) => p === "/" && reply({ id: "b".repeat(32) }),
    (p) => p === "/" && new Response(null, { status: 403 }),
    (p) =>
      p === "/d1/database" &&
      Response.json({ success: false, errors: [{ message: "private" }] }),
    (p) =>
      p === "/workers/scripts" &&
      Response.json({ success: true, errors: [{}], result: [] }),
    (p) => p === "/workers/scripts" && reply(null),
  ])
    await assert.rejects(fixture(fail).read());
  const observation = await fixture().read();
  assert.throws(() => view({ ...observation, accountId: "b".repeat(32) }));
});

test("a reused database name cannot transfer measurements to a different ID", async () => {
  const result = view(
    await fixture(
      (p) =>
        p === "/d1/database" &&
        reply([{ name: "site-db", uuid: "other", file_size: 300 }]),
    ).read(),
  );
  assert.equal(result.rows[1].present, false);
  assert.equal(result.rows[1].measures[0].value, null);
  assert.deepEqual(result.unallocated, [
    { kind: "d1", resourceName: "site-db" },
  ]);
});

test("unavailable or stale usage retains inventory without manufacturing a zero", async () => {
  for (const usage of [
    () => new Response(null, { status: 429 }),
    () => reply({}),
    () => reply({ ...empty, end: undefined }),
    () => reply({ ...empty, payloadSize: "-0" }),
    () => reply({ ...empty, end: "2024-01-01T00:00:00Z" }),
  ]) {
    const f = fixture((p) => p.endsWith("/usage") && usage());
    const r = view(await f.read()).rows[2];
    assert.equal(r.present, true);
    assert.equal(r.measures[0].state, "unverified");
    assert.equal(r.measures[0].value, null);
  }
});

test("inventory pages reconcile, incomplete or repeated pages fail closed", async () => {
  const pages = (path, query) => {
    if (path !== "/d1/database") return;
    const page = Number(query.get("page") ?? 1);
    return reply([{ name: "db-" + page, uuid: "id-" + page }], {
      page,
      per_page: 1,
      total_pages: 2,
      total_count: 2,
    });
  };
  const observation = await fixture(pages).read();
  assert.equal(observation.d1.length, 2);
  assert.equal(observation.d1[0].fileSize, null);
  await assert.rejects(
    fixture((p, q) =>
      q.get("page") === "2" ? new Response(null, { status: 403 }) : pages(p, q),
    ).read(),
  );
  await assert.rejects(fixture((p) => pages(p, new URLSearchParams())).read());
});

test("read budget exhaustion keeps listed buckets and leaves skipped usage unknown", async () => {
  const buckets = Array.from({ length: DEFAULT_MAX_REQUESTS }, (_, i) => ({
    name: "bucket-" + i,
  }));
  const f = fixture((p) => p === "/r2/buckets" && reply({ buckets }));
  const r = await f.read();
  assert.equal(f.calls.length, DEFAULT_MAX_REQUESTS);
  assert.equal(r.r2.length, buckets.length);
  assert.equal(r.r2.at(-1).payloadBytes, null);
  assert.equal(r.r2.at(-1).unavailable, "budget");
  assert.equal(r.windowEnd, null);
});

test("bucket cursors continue the same inventory and decimal strings preserve zero", async () => {
  const page = (p, q) => {
    if (p === "/r2/buckets") {
      if (!q.has("cursor"))
        return reply(
          { buckets: [{ name: "unassigned" }] },
          { cursor: "next+/=", total_count: 2 },
        );
      assert.equal(q.get("cursor"), "next+/=");
      return reply(
        { buckets: [{ name: "media" }] },
        { cursor: "", total_count: 2 },
      );
    }
    if (p.endsWith("/usage"))
      return reply({ ...empty, payloadSize: "0", objectCount: "0" });
  };
  const data = await fixture(page).read();
  assert.equal(data.r2[1].objectCount, 0);
  assert.equal(view(data).rows[2].measures[0].value, 0);
  assert.deepEqual(view(data).unallocated, [
    { kind: "r2", resourceName: "unassigned" },
  ]);
  await assert.rejects(
    fixture((p, q) =>
      q.has("cursor") ? reply({ buckets: [] }) : page(p, q),
    ).read(),
  );
  await assert.rejects(
    fixture((p, q) =>
      q.has("cursor")
        ? reply({ buckets: [{ name: "unassigned" }] })
        : page(p, q),
    ).read(),
  );
});

test("a partial inventory, stale observation or duplicate resource cannot report current usage", async () => {
  const data = await fixture().read();
  assert.throws(() => view({ ...data, d1: [...data.d1, ...data.d1] }));
  const stale = view({ ...data, capturedAt: "2026-11-27T00:00:00Z" });
  assert(stale.coverage.every((c) => c.state === "unverified"));
  await assert.rejects(
    fixture(
      (p) =>
        p === "/r2/buckets" &&
        reply({ buckets: [{ name: "media" }] }, { total_count: 2 }),
    ).read(),
  );
  const unavailable = await fixture(
    (p) =>
      p.endsWith("/usage") &&
      Response.json(
        { success: false, errors: [{ message: "private-credential" }] },
        { status: 429 },
      ),
  ).read();
  assert.match(view(unavailable).rows[2].measures[0].reason, /429/);
  assert(!JSON.stringify(unavailable).includes("private-credential"));
});

test("the full bounded inventory stays visible even above 200 unallocated resources", async () => {
  const workers = Array.from({ length: 205 }, (_, i) => ({ id: "other-" + i }));
  const data = await fixture(
    (p) => p === "/workers/scripts" && reply(workers),
  ).read();
  assert.equal(view(data).unallocated.length, workers.length);
});

test("a provider page size applies until the list ends even without totals", async () => {
  for (const kind of ["/d1/database", "/workers/scripts"]) {
    const pages = [];
    const result = await fixture((path, query) => {
      if (path !== kind) return;
      const page = Number(query.get("page"));
      pages.push(query.get("per_page"));
      const row = { id: "w" + page, name: "db-" + page, uuid: "id-" + page };
      return reply(
        page === 3 ? [] : [row],
        page === 1 ? { page, per_page: 1 } : { page },
      );
    }).read();
    assert.deepEqual(pages, ["50", "1", "1"]);
    assert.equal(
      (kind === "/d1/database" ? result.d1 : result.workers).length,
      2,
    );
  }
});

test("inconsistent pagination cannot turn a partial read into a complete list", async () => {
  for (const info of [
    { per_page: 0 },
    { per_page: "1" },
    { cursor: "unread" },
    { total_count: 2, total_pages: 1 },
  ]) {
    const f = fixture(
      (path, query) =>
        path === "/workers/scripts" &&
        reply(
          [{ id: "w" + query.get("page") }],
          query.get("page") === "1" ? info : undefined,
        ),
    );
    await assert.rejects(f.read(), /Incomplete provider inventory/);
    assert.equal(f.calls.length, 2);
  }
});
