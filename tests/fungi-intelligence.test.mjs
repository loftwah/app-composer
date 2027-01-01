import test from "node:test";
import assert from "node:assert/strict";
import { check, summary } from "../scripts/fungi-intelligence.mjs";
import registry from "../config/fungi-upstream.json" with { type: "json" };
const source = registry.sources.find((s) => s.id === "rune");
const hour = 3600000;
const response = (revision, title) => async () =>
  Response.json(
    [
      {
        sha: revision,
        commit: {
          message: title,
          committer: { date: new Date(0).toISOString() },
        },
      },
    ],
    { headers: { etag: '"v"' } },
  );
const initial = () =>
  check(source, {}, response(source.baseline, "current"), 0);
test("conditional reads preserve the change clock and suppress repeat work", async () => {
  const first = await initial();
  let calls = 0;
  const unchanged = async (url, options) => {
    calls++;
    assert.equal(options.headers["If-None-Match"], '"v"');
    return new Response(null, { status: 304 });
  };
  assert.deepEqual(await check(source, first, unchanged, 5), first);
  assert.equal(calls, 0);
  const next = await check(source, first, unchanged, hour);
  assert.equal(next.lastChange, first.lastChange);
  assert.notEqual(next.lastSuccess, first.lastSuccess);
  assert.deepEqual(summary({ rune: next }).findings, {});
  assert.equal(calls, 1);
  assert.equal(
    (
      await check(
        source,
        {},
        async () => new Response(null, { status: 304 }),
        0,
      )
    ).reason,
    "HTTP 304",
  );
});
test("a material change routes once to the existing consumer with stable evidence", async () => {
  const request = response("a".repeat(40), "feat: add clipboard support");
  const row = await check(source, await initial(), request, hour);
  const next = await check(source, row, request, hour * 2);
  const findings = summary({ rune: row }).findings;
  assert.deepEqual(summary({ rune: next }).findings, findings);
  assert.equal(Object.keys(findings).length, 1);
  assert.match(Object.keys(findings)[0], /:feature:desktop$/);
  assert.equal(Object.values(findings)[0].issue, "loftwah/prints-desktop#39");
  const urgent = await check(
    source,
    next,
    response("b".repeat(40), "breaking security fix"),
    hour * 3,
  );
  assert.equal(
    Object.values(summary({ rune: urgent }).findings)[0].priority,
    "urgent",
  );
});
test("schema, outage and rate failures retain evidence until recovery", async () => {
  const first = await initial();
  for (const request of [
    async () => Response.json({}),
    async () => {
      throw Error("offline");
    },
    async () =>
      new Response(null, { status: 429, headers: { "retry-after": "3600" } }),
  ]) {
    const failed = await check(source, first, request, hour);
    assert.equal(failed.lastSuccess, first.lastSuccess);
    assert.equal(failed.revision, source.baseline);
    assert.equal(summary({ rune: failed }, hour).coverage.rune, "degraded");
    assert.equal(summary({ rune: failed }, 26 * hour).coverage.rune, "stale");
    assert.ok(Date.parse(failed.nextAttempt) > hour);
    const recovered = await check(
      source,
      failed,
      response(source.baseline, "current"),
      hour * 3,
    );
    assert.equal(
      summary({ rune: recovered }, hour * 3).coverage.rune,
      "checked",
    );
    assert.equal(recovered.failures, 0);
    assert.deepEqual(summary({ rune: recovered }).findings, {});
  }
});
