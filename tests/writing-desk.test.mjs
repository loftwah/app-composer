import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { writingPlugin } from "../src/plugins/writing.ts";
import { filterWritingDrafts, prepareWritingRun, writingDraftLinks, writingDeskScope } from "../src/lib/writing-desk.ts";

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
    async query({ where, cursor, limit }) {
      assert.equal(cursor, undefined);
      const matches = [...records.values()]
        .map(({ value }) => value)
        .filter((value) => value.owner === where.owner && (!where.sortKey || value.sortKey < where.sortKey.lt))
        .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
      return { items: matches.slice(0, limit).map((data) => ({ data })), hasMore: matches.length > limit };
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
      storage: { briefs: collection, creations: collection },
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
  assert.deepEqual(Object.keys(plugin.mcp.tools), [
    "capture", "list", "read", "save", "plan",
    "creationList", "creationRead", "creationBrief", "creationSave", "creationRetime",
  ]);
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

test("Creator Desk and scoped agents can resume the same private lead and advance its stage", async () => {
  const { call, plugin } = fixture();
  const project = "Depot Educator Lab";
  const captured = {
    ...brief, project, format: "script", outcome: "Can a rerun reproduce the failure?",
    editorialStage: "lead", editorialAngle: "field-test", editorialTest: "Replay from a clean checkout.",
    editorialRelease: {
      placement: "Fictional channel", disclosure: "Independent fixture", callToAction: "Replay locally",
      activation: "First successful run", handoff: "Private reviewer note", receipt: "Unpublished",
      day7: "Private seven-day observations", day30: "Private thirty-day observations",
    },
  };
  assert.ok(plugin.admin.pages.some((page) => page.path === "/creator"));
  const lead = await call("save", { id, requestId: crypto.randomUUID(), revision: 0, brief: captured });
  assert.deepEqual((await call("read", { id })).brief, captured);
  const agentList = await call("agentList", { project }, "owner", 50, true);
  assert.deepEqual(agentList, await call("list", { project }));
  assert.equal(agentList.items[0].editorialStage, "lead");
  assert.equal(agentList.items[0].editorialAngle, "field-test");
  assert.equal(Object.hasOwn(agentList.items[0], "text"), false);
  assert.equal(Object.hasOwn(agentList.items[0], "editorialRelease"), false);
  const sharePreview = JSON.stringify(await call("share", {}));
  for (const value of Object.values(captured.editorialRelease))
    assert.equal(sharePreview.includes(value), false);
  const input = {
    id, revision: lead.revision, requestId: crypto.randomUUID(),
    brief: { ...captured, editorialStage: "produce" },
  };
  const promoted = await call("agentSave", input, "owner", 50, true);
  assert.equal(promoted.revision, 2);
  assert.deepEqual(await call("agentSave", input, "owner", 50, true), promoted);
  assert.deepEqual(await call("read", { id }), promoted);
  assert.equal((await call("list", { project })).items[0].editorialStage, "produce");
  await assert.rejects(call("save", { ...input, requestId: crypto.randomUUID() }), /changed/);
  assert.deepEqual((await call("list", { project }, "another-owner")).items, []);
  await assert.rejects(call("read", { id }, "another-owner"), /unavailable/);
  await assert.rejects(call("list", { project }, "", 0), /administrator/);
  await assert.rejects(call("agentList", { project }, "owner", 50, false), /scoped only/);
});

test("older writing clients can edit and retry without dropping private creator fields", async () => {
  const { call } = fixture();
  const editorial = {
    editorialStage: "produce", editorialAngle: "field-test", editorialTest: "Recheck the cold cache",
    editorialRelease: { placement: "Fictional stream", handoff: "Private editor", day7: "Awaiting data" },
  };
  await call("save", { id, requestId: crypto.randomUUID(), revision: 0, brief: { ...brief, ...editorial } });
  const oldClient = { id, requestId: crypto.randomUUID(), revision: 1, brief: { ...brief, text: "New script" } };
  const saved = await call("save", oldClient);
  assert.deepEqual(saved.brief, { ...oldClient.brief, ...editorial });
  assert.deepEqual(await call("save", oldClient), saved);
  await assert.rejects(call("save", { ...oldClient, brief: saved.brief }), /different content/);
  const partial = {
    id, requestId: crypto.randomUUID(), revision: saved.revision,
    brief: { ...oldClient.brief, editorialRelease: { day7: "Five independent replays" } },
  };
  const updated = await call("agentSave", partial, "owner", 50, true);
  assert.deepEqual(updated.brief.editorialRelease, { ...editorial.editorialRelease, ...partial.brief.editorialRelease });
  assert.equal(updated.brief.editorialTest, editorial.editorialTest);
  assert.deepEqual(await call("agentSave", partial, "owner", 50, true), updated);
  assert.deepEqual(await call("read", { id }), updated);
});

test("a project queue can retrieve older and legacy briefs past unrelated recent drafts", async (t) => {
  const { call } = fixture();
  const project = "Depot Educator Lab";
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const save = async (owner, data) => call("save", {
    id: crypto.randomUUID(), revision: 0, requestId: crypto.randomUUID(), brief: data,
  }, owner);
  const legacy = await save("owner", { ...brief, project });
  t.mock.timers.tick(1000);
  for (let i = 0; i < 33; i++)
    await save("owner", { ...brief, project: "Other project", outcome: `Unrelated draft ${i}` });
  t.mock.timers.tick(1000);
  await save("another-owner", { ...brief, project, outcome: "Another owner's lead" });
  const fresh = await save("owner", { ...brief, project, editorialStage: "test" });
  let cursor;
  const seen = new Set();
  const ids = [];
  do {
    const page = await call("list", { project, cursor });
    for (const item of page.items) {
      assert.equal(item.project, project);
      ids.push(item.id);
    }
    cursor = page.cursor;
    if (cursor) {
      assert.equal(seen.has(cursor), false);
      seen.add(cursor);
    }
  } while (cursor);
  assert.deepEqual(ids.sort(), [fresh.id, legacy.id].sort());
  assert.ok((await call("list", {})).items.some((item) => item.project === "Other project"));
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

test("X capture reopens one private draft across URL aliases and simultaneous handoffs", async () => {
  const { call } = fixture();
  const first = {
    url: "https://x.com/creator/status/1234567890123456789?s=21",
    observed: "The same character appears before the reveal.",
    hypothesis: "Hold on the second tray for a beat.",
  };
  const retry = {
    url: "https://mobile.twitter.com/renamed/status/1234567890123456789?ref_src=tracking",
    observed: "A separate observation",
  };
  const captured = await Promise.all([
    call("capture", first),
    call("agentCapture", retry, "owner", 50, true),
  ]);
  assert.equal(captured.filter(({ created }) => created).length, 1);
  const winner = captured.find(({ created }) => created).draft;
  assert.deepEqual(captured.map(({ draft }) => draft), [winner, winner]);
  assert.equal((await call("agentCapture", first, "owner", 50, true)).created, false);
  assert.doesNotMatch(winner.brief.evidence, /[?&]|tracking/);
  assert.equal((await call("list", { project: "Depot Educator Lab" })).items.length, 1);
  const revised = await call("save", {
    id: winner.id, revision: 1, requestId: crypto.randomUUID(), brief: { ...winner.brief, editorialStage: "test" },
  });
  assert.deepEqual(await call("capture", retry), { draft: revised, created: false });
  await assert.rejects(call("read", { id: winner.id }, "other"), /unavailable/);
  await assert.rejects(call("agentCapture", first), /scoped only/);
  const other = await call("capture", first, "other");
  assert.equal(other.created, true);
  assert.equal(other.draft.brief.outcome, first.observed);
});

test("creation records keep owner isolation, labelled sources and retime lineage", async () => {
  const { call } = fixture();
  const project = JSON.parse(readFileSync(new URL("../src/data/creation-projects.json", import.meta.url), "utf8"))[0];
  const input = { id: project.id, requestId: crypto.randomUUID(), revision: 0, project };
  const saved = await call("creationSave", input);
  assert.equal(saved.project.revisions.at(-1).revision, 2);
  assert.deepEqual(await call("creationSave", input), saved);
  assert.equal((await call("creationList", {})).items[0].revision, 2);
  const brief = await call("creationBrief", { id: project.id, revision: 2 });
  assert.match(brief.prompt, /CREATOR · EXACT/);
  assert.match(brief.prompt, /OTHER AUTHOR/);
  assert.match(brief.prompt, /Exact source text: “mmmmm forbidden lollipop”/);
  const retimed = await call("creationRetime", {
    id: project.id, requestId: crypto.randomUUID(), revision: 2, revealAt: 3.8,
  });
  assert.equal(retimed.project.revisions.at(-1).revision, 3);
  assert.equal(retimed.project.revisions.at(-1).parent, 2);
  assert.equal(retimed.project.revisions.at(-1).revealAt, 3.8);
  assert.match(retimed.project.revisions.at(-1).changeNote, /4\.2s to 3\.8s/);
  await assert.rejects(call("creationRead", { id: project.id }, "other"), /unavailable/);
  assert.deepEqual((await call("creationList", {}, "other")).items, []);
  await assert.rejects(call("agentCreationBrief", { id: project.id }, "owner", 50, false), /scoped only/);
  assert.match((await call("agentCreationBrief", { id: project.id }, "owner", 50, true)).prompt, /Exact source text/);
});

test("X intake rejects outside URLs and accepts a bounded direct post", async () => {
  const { call } = fixture();
  for (const url of [
    "https://x.com.evil.test/someone/status/123",
    "https://example.com@x.com/someone/status/123",
    "http://x.com/someone/status/123",
    "https://x.com/someone",
    "https://x.com/someone/status/123/admin",
    "https://x.com:8443/someone/status/123",
  ]) {
    await assert.rejects(call("capture", { url, observed: "A note" }), /direct HTTPS link/);
  }
  const result = await call("capture", {
    url: "https://x.com/i/web/status/123", observed: "A note",
  });
  assert.equal(result.draft.revision, 1);
  assert.equal((await call("list", {})).items.length, 1);
});

test("draft search combines visible summary fields and preserves queue order", () => {
  const first = { project: "Studio", outcome: "Explain the trim", format: "tutorial", reviewed: false };
  const second = { ...first, outcome: "Explain playback", reviewed: true };
  const items = [first, second];
  assert.deepEqual(filterWritingDrafts(items, "   "), items);
  assert.deepEqual(filterWritingDrafts(items, "Tutorial   STUDIO"), items);
  assert.deepEqual(filterWritingDrafts(items, "trim in progress"), [first]);
  assert.deepEqual(filterWritingDrafts(items, "reviewed play"), [second]);
  assert.deepEqual(filterWritingDrafts(items, "trim reviewed"), []);
});
