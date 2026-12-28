import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anchor, rate } from "../benchmarks/audience/analyse.mjs";
import { trial, verify } from "../benchmarks/audience/decision.mjs";
import { runFreeClefPair } from "../scripts/evaluate-composer-priorities.mjs";
import runs from "../benchmarks/audience/decision.json" with { type: "json" };

test("equal similarity abstains and the shifted scale preserves ties", () => {
  assert.equal(anchor([1, 1, 1, 1, 1]), null);
  assert.deepEqual(anchor([-1, 0, 0, 1, 1]), [0, 1 / 6, 1 / 6, 1 / 3, 1 / 3]);
  for (const input of [
    [1, 1],
    [2, 0, 0, 0, 0],
    [NaN, 0, 0, 0, 1],
  ])
    assert.throws(() => anchor(input));
});
test("missing cells, repeats, corrupted answers and stale questions cannot pass", () => {
  const rows = trial.rows;
  assert.throws(() => rate(rows.slice(1)));
  assert.throws(() => rate([...rows.slice(1), rows[1]]));
  const copy = structuredClone(runs[0]);
  verify(copy);
  assert.throws(() => verify({ ...copy, order: "reverse" }));
  delete copy.answers.intentA;
  assert.throws(() => verify(copy));
});
test("the larger challenger needs its own allowance and an exact supported name", async () => {
  let requests = 0;
  const env = {
    CLOUDFLARE_ACCOUNT_ID: JSON.parse(readFileSync("wrangler.jsonc", "utf8"))
      .account_id,
    CLOUDFLARE_API_EMAIL: "demo@example.invalid",
    CLOUDFLARE_API_KEY: "fictional",
  };
  const fetcher = async (url) => {
    requests++;
    assert(url.endsWith("/graphql"));
    return Response.json({
      data: {
        viewer: {
          accounts: [
            { aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: 7000 } }] },
          ],
        },
      },
    });
  };
  const attempt = (modelId) =>
    runFreeClefPair({ modelId, env, fetcher, makeRequest: () => ({}) });
  await assert.rejects(attempt("unknown"), /Unsupported/);
  assert.equal(requests, 0);
  await assert.rejects(
    attempt("@cf/cloudflare/clef"),
    /remaining free allocation/,
  );
  assert.equal(requests, 1);
});
