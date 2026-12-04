import assert from "node:assert/strict";
import test from "node:test";
import { writingPlugin } from "../src/plugins/writing.ts";
import { prepareWritingRun, writingDraftLinks, writingDeskScope } from "../src/lib/writing-desk.ts";

const id = "50fa47b7-4329-4fa0-85c5-e36f2c8d0861";
const brief = {
  project: "Fictional project", audience: "Reviewers", outcome: "Check the next step",
  format: "release", mode: "source-led", evidence: "Synthetic fixture", text: "Exact draft",
};

function fixture() {
  const records = new Map();
  let counter = 0;
  const collection = {
    get: async (key) => records.get(key)?.value ?? null,
    getVersioned: async (key) => records.get(key) ?? null,
    async compareAndSet(key, expected, value) {
      if ((records.get(key)?.revision ?? null) !== expected) return { applied: false };
      const revision = String(++counter);
      records.set(key, { value, revision });
      return { applied: true, revision };
    },
    async query({ where, cursor }) {
      assert.equal(cursor, undefined);
      return { items: [...records.values()].filter(({ value }) => value.owner === where.owner && (!where.sortKey || value.sortKey < where.sortKey.lt))
        .map(({ value }) => ({ data: value })), hasMore: false };
    },
  };
  const db = {
    prepare() {
      return { bind: (_hash, owner) => ({ first: async () => owner === "owner"
        ? { id: "grant", name: "Test writer", scopes: JSON.stringify([writingDeskScope]),
            expiresAt: new Date(Date.now() + 60_000).toISOString() }
        : null }) };
    },
  };
  const plugin = writingPlugin({ adminEntry: "fixture" }, db);
  const call = (route, input, owner = "owner", role = 50, bearer = false) =>
    plugin.routes[route].handler({
      input, user: { id: owner, role },
      request: new Request("https://example.test/", { headers: bearer
        ? { Authorization: "Bearer ec_pat_synthetic_writing_scope_test" } : {} }),
      storage: { briefs: collection },
    });
  return { call, plugin };
}

test("paid run plans remain manual by default and never authorize spending", () => {
  const manual = prepareWritingRun({ lane: "Pangram text scan", words: 801 });
  assert.equal(manual.mode, "manual");
  assert.equal(manual.estimateCents, 45);
  assert.equal(manual.state, "manual");
  assert.equal(manual.providerCalled, false);
  assert.equal(manual.approvalGranted, false);
  const delegated = { lane: "Pangram text scan", words: 801, mode: "delegation-proposal" };
  assert.equal(prepareWritingRun({ ...delegated, capCents: 44 }).state, "manual");
  assert.equal(prepareWritingRun({ ...delegated, capCents: 45 }).state, "handoff");
  assert.equal(prepareWritingRun({ ...delegated, words: 30, capCents: 45 }).state, "manual");
  for (const lane of ["X API", "Media Studio generation"]) {
    assert.equal(prepareWritingRun({ lane, mode: "delegation-proposal", capCents: 500 }).state, "manual");
  }
});

test("REST and scoped MCP share one owner draft and prevent stale writes", async () => {
  const { call, plugin } = fixture();
  assert.deepEqual(Object.keys(plugin.mcp.tools), ["list", "read", "save", "plan"]);
  const input = { id, requestId: crypto.randomUUID(), revision: 0, brief };
  const first = await call("save", input);
  assert.equal(first.revision, 1);
  assert.deepEqual(await call("save", input), first);
  assert.deepEqual(await call("agentRead", { id }, "owner", 50, true), first);
  await assert.rejects(call("agentRead", { id }), /scoped only/);
  await assert.rejects(call("read", { id }, "other"), /unavailable/);
  await assert.rejects(call("read", { id }, "owner", 40), /administrator/);
  assert.deepEqual((await call("list", {}, "other")).items, []);
  assert.deepEqual((await call("list", { cursor: `${first.updatedAt}:${id}` }, "other")).items, []);
  await assert.rejects(call("list", { cursor: btoa(JSON.stringify({ id: `owner:${id}` })) }));
  assert.equal("text" in (await call("list", {})).items[0], false);
  await assert.rejects(call("save", { ...input, requestId: crypto.randomUUID() }), /changed/);
  await assert.rejects(call("save", { ...input, brief: { ...brief, text: "Different" } }), /different content/);
  assert.equal((await call("review", { id, revision: 1 })).reviewed, true);
  assert.equal((await call("agentSave", {
    id, revision: 1, requestId: crypto.randomUUID(), brief: { ...brief, text: "Revision" },
  }, "owner", 50, true)).reviewed, false);
  await assert.rejects(call("review", { id, revision: 1 }), /latest revision/);
});

test("Share returns at most two ranked excerpts from the signed-in owner's writing", async () => {
  const { call } = fixture();
  const save = (owner, format, text, evidence) => call("save", {
    id: crypto.randomUUID(), requestId: crypto.randomUUID(), revision: 0,
    brief: { ...brief, format, text, evidence },
  }, owner);
  const sourced = await save("owner", "social", "A".repeat(321), "Private source");
  await save("owner", "script", "Short script", "");
  await save("owner", "article", "Third option", "");
  await save("owner", "email", "Private email", "Private source");
  await save("another-owner", "caption", "Other owner's caption", "Other source");
  const preview = await call("share", {});
  assert.equal(preview.length, 2);
  assert.equal(preview[0].id, sourced.id);
  assert.equal(preview[0].excerpt, "A".repeat(320) + "…");
  assert.ok(preview.every((draft) => !Object.hasOwn(draft, "brief")));
  assert.doesNotMatch(JSON.stringify(preview), /Private source|Private email|Other owner/);
  assert.deepEqual(await call("share", {}, "no-drafts"), []);
  await assert.rejects(call("share", {}, "owner", 40), /Sign in as a Composer administrator/);
});

test("draft links keep named HTTPS destinations and skip duplicate or unsafe input", () => {
  const links = writingDraftLinks([
    "[Two versions](https://media.loftwah.com/studio#/p/example/library/compare/left/right)",
    "[Case study](https://example.com/case#results)",
    "[Repeated link](https://example.com/case#results)",
    "![Inline media](https://example.com/pixel.png)",
    "[Unsecured](http://example.com)",
    "[Script](javascript:alert(1))",
    "[Credentials](https://name:secret@example.com/)",
  ].join("\n"));
  assert.deepEqual(links, [
    { label: "Two versions", href: "https://media.loftwah.com/studio#/p/example/library/compare/left/right" },
    { label: "Case study", href: "https://example.com/case#results" },
  ]);
});
