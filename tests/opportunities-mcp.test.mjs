import test from "node:test";
import assert from "node:assert/strict";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { opportunitiesServer } from "../scripts/opportunities-mcp.mjs";

const client = () => new Client({ name: "public-reader", version: "1.0.0" });
const call = (c, name, args) => c.callTool({ name, arguments: args });
const fixture = {
  id: "sample",
  url: "https://composer.loftwah.com/opportunities/sample",
  region: "victoria",
  category: "challenge",
  organiser: "Example",
  location: "Online",
  title: "Sample",
  summary: "Synthetic",
  eligibility: "Adults",
  status: "closed",
  terms: "No fee",
  source: "https://example.org/",
  action: null,
  startsAt: null,
  endsAt: null,
  closesAt: null,
  lastDay: null,
  timeZone: "Australia/Melbourne",
  firstListedOn: "2026-10-01",
  change: "Closed early",
  verifiedOn: "2026-12-17",
  updatedOn: "2026-12-17",
  proof: null,
  needsRecheck: true,
  privateNote: "must stay private",
};
const result = {
  schema: "composer.opportunities/1",
  total: 1,
  offset: 0,
  limit: 1,
  nextOffset: null,
  items: [fixture],
};
async function reader(t, request) {
  const server = opportunitiesServer(request);
  const c = client(),
    [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await c.connect(a);
  t.after(async () => {
    await c.close();
    await server.close();
  });
  return c;
}

test("a real stdio reader discovers only public, read-only tools and rejects target overrides", async (t) => {
  const c = client();
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["scripts/opportunities-mcp.mjs"],
      env: {},
    }),
  );
  t.after(() => c.close());
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "opportunities_search",
    "opportunity_detail",
  ]);
  assert(
    tools.every(
      (t) => t.annotations.readOnlyHint && !t.annotations.destructiveHint,
    ),
  );
  for (const args of [
    { url: "https://example.org" },
    { region: "private" },
    { limit: 21 },
    { offset: -1 },
    { token: "invalid" },
  ])
    assert.equal((await call(c, "opportunities_search", args)).isError, true);
  assert.equal(
    (await call(c, "opportunity_detail", { id: "../private" })).isError,
    true,
  );
});
test("changed listings include closed entries, source and freshness without editorial fields", async (t) => {
  const calls = [];
  const c = await reader(t, async (url, init) => {
    calls.push({ url, init });
    return Response.json(result);
  });
  const listing = await call(c, "opportunities_search", {
    region: "victoria",
    category: "challenge",
    changes: true,
    limit: 1,
    q: "A & B",
  });
  assert.equal(listing.structuredContent.items[0].needsRecheck, true);
  assert.doesNotMatch(JSON.stringify(listing), /must stay private/);
  const exact = await call(c, "opportunity_detail", { id: "sample" });
  assert.deepEqual(exact.structuredContent, listing.structuredContent);
  for (const { url, init } of calls) {
    assert.equal(
      url.origin + url.pathname,
      "https://composer.loftwah.com/opportunities/data.json",
    );
    assert.equal(url.searchParams.get("show"), "all");
    assert.equal(init.credentials, "omit");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
  }
  assert.equal(calls[0].url.searchParams.get("changes"), "1");
  assert.equal(calls[0].url.searchParams.get("q"), "A & B");
  assert.equal(calls[1].url.searchParams.get("id"), "sample");
});
test("wrong IDs, unsupported filters, stale pagination and unavailable data never become a match", async (t) => {
  let payload;
  const c = await reader(t, async () => Response.json(payload));
  for (payload of [
    { ...result, total: 0, items: [] },
    {
      ...result,
      items: [
        {
          ...fixture,
          id: "other",
          url: "https://composer.loftwah.com/opportunities/other",
        },
      ],
    },
    { ...result, nextOffset: 0 },
    { ...result, schema: "private" },
    { ...result, items: [{ ...fixture, summary: "x".repeat(270000) }] },
  ]) {
    assert.equal(
      (await call(c, "opportunity_detail", { id: "sample" })).isError,
      true,
    );
  }
  payload = { ...result, items: [{ ...fixture, change: null }] };
  assert.equal(
    (await call(c, "opportunities_search", { changes: true, limit: 1 }))
      .isError,
    true,
  );
  payload = { ...result, total: 0, items: [] };
  assert.equal(
    (await call(c, "opportunities_search", { q: "missing", limit: 1 }))
      .structuredContent.total,
    0,
  );
});

test("the public detail supplies a browser draft tied to this listing and source check", async (t) => {
  const { GET } = await import("../src/pages/opportunities/data.json.ts");
  const { opportunities, preparationPack } = await import("../src/lib/opportunities.ts");
  const now = Date.parse("2026-12-28T00:00Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  let patch = {};
  const c = await reader(t, async (url) => {
    const page = await GET({ url }).json();
    const row = page.items[0];
    if (row?.draft) Object.assign(row.draft, patch);
    return Response.json(page);
  });
  const id = "twilio-voice-ai";
  const detail = () => call(c, "opportunity_detail", { id });
  const record = opportunities().find((row) => row.id === id);
  const draft = (await detail()).structuredContent.items[0].draft;
  assert.deepEqual(draft, {
    format: "composer.opportunity-draft/1", listing: id,
    checked: record.verifiedOn, text: preparationPack(record, now).text,
  });
  const page = await call(c, "opportunities_search", { q: "twilio" });
  assert.equal(page.structuredContent.items[0].draft, undefined);
  for (patch of [{ listing: "other" }, { checked: "2026-01-02" }, { format: "unknown" }]) {
    assert.equal((await detail()).isError, true);
  }
  patch = {};
  t.mock.timers.setTime(Date.parse("2027-01-21T00:00Z"));
  assert.equal((await detail()).structuredContent.items[0].draft, null);
  t.mock.timers.setTime(Date.parse("2027-01-28T00:00Z"));
  assert.equal((await detail()).structuredContent.items[0].draft, null);
});

test("dated editorial history reaches each public reader once without a new source check", async (t)=>{
 const {GET:catalogue}=await import("../src/pages/opportunities/data.json.ts");
 const {GET:rss}=await import("../src/pages/opportunities/feed.xml.ts");
 const {opportunityRoundup}=await import("../src/lib/opportunity-roundup.ts");
 const url=new URL("https://composer.loftwah.com/opportunities/data.json?show=all&changes=1");
 const json=await catalogue({url}).json();
 const feed=await rss({url}).text();
 const edition=opportunityRoundup(new URLSearchParams(),Date.now());
 const c=await reader(t,async target=>catalogue({url:new URL(target)}));
 const search=await call(c,"opportunities_search",{changes:true});
 for(const [id,date,commits] of [
  ["alice-anderson-fund","2026-12-02",["4b178404","f19f1322","7a73ea61"]],
  ["industry-growth-program","2026-12-20",["4b178404","7b4945e4"]],
  ["cloudflare-for-startups","2026-12-20",["4b178404","10956c88"]],
  ["twilio-voice-ai","2026-12-20",["10956c88"]],
 ]){
  const rows=json.items.filter(r=>r.id===id);
  assert.equal(rows.length,1);
  const [row]=rows;
  assert.equal(row.verifiedOn,date);
  assert.deepEqual(row.editions.map(e=>e.revision.slice(0,8)),commits);
  assert.equal(feed.split("<guid>"+row.url+"</guid>").length,2);
  assert.ok(feed.includes("Directory edition "+commits.at(-1)+" · "+row.url+"#history"));
  const detail=await call(c,"opportunity_detail",{id});
  for(const matches of [detail.structuredContent.items,search.structuredContent.items,edition.items]){
   const [copy]=matches.filter(r=>r.id===id);
   assert.deepEqual(copy.editions,row.editions);
   assert.equal(copy.verifiedOn,date);
   assert.equal(copy.change,row.change);
  }
 }
});
