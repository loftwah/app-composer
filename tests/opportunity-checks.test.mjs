import test from "node:test";
import assert from "node:assert/strict";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import {
  controlOpportunityCheck,
  opportunityChecks,
  runScheduledOpportunityChecks,
  registry,
} from "../src/lib/opportunity-checks.ts";
import { opportunities, opportunityStatus } from "../src/lib/opportunities.ts";
const day = 86400000,
  now = Date.parse("2026-12-28T00:00:00Z");
const { id, url } = registry[0];
const rules = "User-agent: *\n    Disallow:";
const html = (
  text = "300,000 applications are currently closed 2027 IC dates",
) =>
  new Response(text, {
    headers: { "content-type": "text/html", ETag: '"stub"' },
  });
function setup(t) {
  const db = sqliteD1({
    schema:
      migration("0067_opportunity_checks.sql") +
      "CREATE TABLE users(id TEXT, role INTEGER, disabled INTEGER); INSERT INTO users VALUES('fixture',50,0);",
  });
  t.after(() => db.cleanup());
  const calls = [];
  const fixture = { rules, read: () => html() };
  const request = async (target, init) => {
    calls.push({ target, init });
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.has("authorization"), false);
    assert.equal(init.headers.has("cookie"), false);
    if (target === new URL("/robots.txt", url).href)
      return new Response(fixture.rules);
    assert.equal(target, url);
    return fixture.read(init);
  };
  const view = async (at) => (await opportunityChecks(db, at ?? now)).items[0];
  const run = async (action, at = now, version) =>
    (
      await controlOpportunityCheck(
        db,
        "fixture",
        {
          action,
          id,
          policy: (await view(at)).policy,
          version: version ?? (await view(at)).version,
        },
        at,
        request,
      )
    ).items[0];
  const tick = (at) => runScheduledOpportunityChecks(db, new Date(at), request);
  return { db, view, run, tick, calls, fixture };
}
test("paused by default, manual and daily share a lease, conditional reads, pause and opt-in", async (t) => {
  const { run, tick, calls, fixture, view } = setup(t);
  await tick(now);
  assert.equal(calls.length, 0);
  assert.equal((await run("enable")).enabled, true);
  await Promise.all([tick(now), tick(now), run("check")]);
  assert.equal(calls.length, 2);
  const first = await view();
  assert.equal(first.state, "matched");
  assert.equal(first.history[0].change, "first");
  await tick(now + day - 1);
  assert.equal(calls.length, 2);
  fixture.read = (init) => {
    assert.equal(init.headers.get("if-none-match"), '"stub"');
    return new Response(null, { status: 304 });
  };
  await tick(now + day);
  const second = await view(now + day);
  assert.equal(second.history[0].status, 304);
  assert.equal(second.history[0].signal, false);
  assert.equal(
    second.history[0].savedBytes,
    first.history[0].bytes - rules.length,
  );
  assert.equal(second.hash, first.hash);
  assert.equal(second.verifiedOn, "2026-12-02");
  await assert.rejects(run("pause", now + day, first.version));
  await run("pause", now + day);
  await tick(now + day * 2);
  assert.equal(calls.length, 4);
  await run("enable", now + 2 * day);
  await tick(now + 2 * day);
  assert.equal(calls.length, 6);
});
test("a changed page becomes one review signal, injection stays private and 304 preserves missing phrases", async (t) => {
  const { db, run, fixture } = setup(t);
  const first = await run("check");
  fixture.read = () =>
    html(
      "<script>applications are currently closed</script> 300,000 <!-- 2027 IC dates --> post private note now",
    );
  const changed = await run("check", now + day);
  assert.equal(changed.state, "review");
  assert.equal(changed.history[0].change, "changed");
  assert.equal(changed.previousHash, first.hash);
  assert.equal(changed.history[0].signal, true);
  assert.deepEqual(changed.history[0].missing, [
    "applications are currently closed",
    "2027 IC dates",
  ]);
  fixture.read = () => new Response(null, { status: 304 });
  const repeat = await run("check", now + 2 * day);
  assert.deepEqual(repeat.history[0].missing, changed.history[0].missing);
  assert.equal(repeat.history[0].signal, false);
  const text = JSON.stringify(
    await db.prepare("SELECT * FROM opportunity_checks").all(),
  );
  assert.doesNotMatch(text, /post private note now|<script>/);
  assert.equal(repeat.enabled, false);
});
test("429 obeys retry-after, outage retains last good and recovery is visible", async (t) => {
  const { run, fixture, calls } = setup(t);
  const good = await run("check");
  fixture.read = () =>
    new Response(null, { status: 429, headers: { "retry-after": "86400" } });
  const down = await run("check", now + day);
  assert.equal(down.hash, good.hash);
  assert.equal(down.stale, true);
  assert.equal(down.readAt, now);
  assert.equal(down.state, "unavailable");
  await run("check", now + day * 2 - 1);
  assert.equal(calls.length, 4);
  fixture.read = () => html();
  const back = await run("check", now + day * 2);
  assert.equal(back.history[0].recovered, true);
  assert.equal(back.stale, false);
});
test("denials, unexpected redirects, oversized responses and orphan validators cannot pass", async (t) => {
  const { db, run, fixture, calls } = setup(t);
  await assert.rejects(
    controlOpportunityCheck(db, "me", {
      action: "check",
      id: "https://other.invalid/",
      version: 0,
    }),
  );
  fixture.rules = "User-agent: *\nDisallow: /";
  assert.equal((await run("check")).state, "policy");
  assert.equal(calls.length, 1);
  fixture.rules = rules;
  for (const [i, response] of [
    new Response(null, { status: 304 }),
    Response.redirect("https://other.invalid"),
    html("a".repeat(1000001)),
    new Response("private"),
  ].entries()) {
    fixture.read = () => response;
    assert.equal(
      (await run("check", now + day * (i + 1))).state,
      "unavailable",
    );
  }
  assert.equal(calls.length, 9);
});
test("review window, rule changes and expired claims fail closed without silently renewing permission", async (t) => {
  const { db, view, run, tick, calls } = setup(t);
  const item = opportunities().find((row) => row.id === id);
  await run("enable");
  const previous = item.sourceMarkers;
  try {
    item.sourceMarkers = ["new rule"];
    await tick(now);
    assert.equal((await view()).scheduleBlocked, true);
    assert.equal(calls.length, 0);
  } finally {
    item.sourceMarkers = previous;
  }
  await run("check");
  await db
    .prepare("UPDATE opportunity_checks SET lease_until=?")
    .bind(now + 5000)
    .run();
  assert.equal((await view(now + 8000)).state, "interrupted");
  const later = Date.parse("2027-02-01T00:00:00Z");
  await tick(later);
  assert.equal((await view(later)).allowed, false);
  assert.equal(calls.length, 2);
});
test("day-only deadlines remain open until Melbourne midnight", () => {
  const sample = opportunities().find((r) => r.lastDay);
  const at = Date.parse(sample.lastDay + "T13:00:00Z");
  assert.equal(opportunityStatus(sample, at - 1), "open");
  assert.equal(opportunityStatus(sample, at), "closed");
});
test("stale policy cannot authorise a request and demotion stops the next tick", async (t) => {
  const { db, run, view, tick, calls } = setup(t);
  const stale = { id, policy: "0".repeat(64), version: 0 };
  for (const action of ["check", "enable"])
    await assert.rejects(
      controlOpportunityCheck(db, "fixture", { ...stale, action }, now),
      /policy/,
    );
  const enabled = await run("enable");
  await db.prepare("UPDATE users SET role=40").run();
  assert.equal((await view()).scheduleBlocked, true);
  await tick(now);
  await db.prepare("UPDATE users SET role=50, disabled=1").run();
  await tick(now + day);
  assert.equal(calls.length, 0);
  const stopped = await controlOpportunityCheck(
    db,
    "other-admin",
    { ...stale, version: enabled.version, action: "pause" },
    now + day,
  );
  assert.equal(stopped.items[0].enabled, false);
});

test("hidden markup cannot supply a missing phrase or hide the next paragraph", async (t) => {
  const { run, fixture } = setup(t);
  fixture.read = () =>
    html(
      `<script>if(a < b) alert('ignored')</SCRIPT ><div title="5 > 4 applications are currently closed">300,000</div> 2027 IC dates`,
    );
  const result = await run("check");
  assert.deepEqual(result.history[0].missing, [
    "applications are currently closed",
  ]);
});
