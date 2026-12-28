import test from "node:test";
import assert from "node:assert/strict";
import { query, summarize } from "../benchmarks/operations/obs-read.mjs";
import { nativeFixtureEnv } from "../scripts/lib/native-fixture-process.mjs";
const to = 1700000000000;
const account = "fixture";
const version = "12345678-abcd-abcd-abcd-123456789abc";
function sample() {
  const request = query(to);
  return {
    run: {
      accountId: account,
      timeframe: request.timeframe,
      query: request,
      status: "COMPLETED",
    },
    calculations: [
      {
        calculation: "count",
        aggregates: [
          {
            groups: request.parameters.groupBys.map((g, i) => ({
              key: g.value,
              value: [version, 503, "ok"][i],
            })),
            sampleInterval: 10,
            value: 100,
            private: "secret",
          },
        ],
      },
    ],
  };
}
test("OBS reads bounded aggregates without promoting a Worker outcome to journey health", () => {
  const body = sample();
  const q = body.run.query;
  assert.equal(q.view, "calculations");
  assert.equal(q.timeframe.to - q.timeframe.from, 60000);
  assert.equal(q.parameters.filters[0].value, "app-composer");
  assert.deepEqual(summarize(body, account, to), {
    state: "observed",
    groups: [
      {
        version,
        http: 503,
        outcome: "ok",
        reportedCount: 100,
        sampleInterval: 10,
      },
    ],
  });
  body.calculations[0].aggregates[0].groups[2].value = "secret";
  assert(!JSON.stringify(summarize(body, account, to)).includes("secret"));
});
test("OBS refuses stale, duplicate, interrupted and wrong scope evidence", () => {
  const read = (b) => summarize(b, account, to);
  for (const mutate of [
    (b) => (b.run.accountId = "other"),
    (b) => b.run.timeframe.from--,
    (b) => (b.run.query.parameters.filters = []),
    (b) => (b.run.status = "PARTIAL"),
    (b) => (b.calculations[0].aggregates[0].sampleInterval = null),
    (b) => b.calculations[0].aggregates.push(b.calculations[0].aggregates[0]),
    (b) => (b.calculations[0].aggregates[0].groups[1].value = "unexpected"),
  ]) {
    const b = sample();
    mutate(b);
    assert.deepEqual(read(b), { state: "unverified", groups: [] });
  }
  const b = sample();
  b.calculations[0].aggregates = [];
  assert.deepEqual(read(b), { state: "empty", groups: [] });
});
test("native lab removes API keys and inherited launch flags", () => {
  const env = nativeFixtureEnv({
    HOME: "/fixture",
    PATH: "/usr/bin",
    CLOUDFLARE_API_TOKEN: "secret",
    CLOUDFLARE_API_KEY: "secret",
    NODE_OPTIONS: "secret",
    CUSTOM_KEY: "secret",
  });
  assert.equal(env.PATH, "/usr/bin");
  assert(!JSON.stringify(env).includes("secret"));
});
