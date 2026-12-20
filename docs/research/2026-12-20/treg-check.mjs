// Public metadata only. No /call, token, external destinations or retries.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const q =
  'is:issue "bundle install" "Dockerfile" "cache" "proxies" in:body created:2020-02-01..2020-02-29';
const tool = "crawl4ai.github.repo.issues";
const source = "https://github.com/o19s/quepid/issues/80";

async function get(url) {
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Public lookup failed: " + response.status);
  const parts = [];
  let size = 0;
  for await (const bytes of response.body) {
    size += bytes.length;
    if (size > 2_000_000) throw Error("Response exceeds the review limit");
    parts.push(bytes);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

async function collect() {
  const catalog = await get("https://treg.to/catalog/search?q=github");
  assert.equal(catalog.results.length, catalog.total);
  const selected = catalog.results.find((entry) => entry.id === tool);
  assert.equal(selected?.provider, "crawl4ai");
  const query = new URLSearchParams({ q, per_page: "10" });
  const results = await get("https://api.github.com/search/issues?" + query);
  assert.equal(results.incomplete_results, false);
  const match = results.items.find((row) => row.html_url === source);
  assert.ok(match, "The original issue no longer appears in this sample");
  assert.equal(match.id, 565359689);
  assert.match(match.created_at, /^2020-02-/);
  const latest = await get(
    "https://api.github.com/repos/o19s/quepid/issues?state=all&sort=created&direction=desc&per_page=30&page=1",
  );
  assert.ok(Array.isArray(latest) && latest.length > 0 && latest.length <= 30);
  return {
    date: new Date().toISOString().slice(0, 10),
    catalog: {
      query: "github",
      total: catalog.total,
      issueTools: catalog.results
        .map((r) => r.id)
        .filter((id) => id.includes(".issues")),
      tool,
      provider: selected.provider,
      method: selected.method,
      path: selected.path,
      fields: Object.keys(selected.input.body).sort(),
      required: Object.keys(selected.input.body).filter(
        (key) => selected.input.body[key].required,
      ),
      price: {
        type: selected.cost.type,
        unit: selected.cost.currency,
        amount: selected.cost.value,
        usd: selected.cost.usd,
        checked: selected.cost.checked,
      },
      providerCalls: 0,
    },
    direct: {
      q,
      total: results.total_count,
      source,
      id: match.id,
      created: match.created_at,
      updated: match.updated_at,
      listControl: {
        size: latest.length,
        oldest: latest.at(-1).created_at,
        found: latest.some((row) => row.id === match.id),
      },
    },
  };
}

const live = process.argv[2] === "--public";
assert.ok(
  process.argv.length === (live ? 3 : 2),
  "Use --public or no arguments",
);
const result = live
  ? await collect()
  : JSON.parse(readFileSync(new URL("./treg.json", import.meta.url), "utf8"));
assert.equal(result.direct.source, source);
assert.equal(result.direct.q, q);
assert.equal(result.direct.id, 565359689);
assert.equal(result.catalog.tool, tool);
assert.equal(result.catalog.providerCalls, 0);
assert.deepEqual(
  result.catalog.issueTools,
  [tool],
  "Reassess the available issue tools",
);
assert.deepEqual(result.catalog.required, ["repo"]);
assert.deepEqual(
  result.catalog.fields,
  ["labels", "limit", "page", "pull_requests", "repo", "sort", "state"],
  "Reassess the endpoint filters",
);
console.log(JSON.stringify(result, null, 2));
