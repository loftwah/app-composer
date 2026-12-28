import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { evaluate, prepare } from "../scripts/evaluate-maestro-identity.mjs";
import {
  identityResults,
  identityEvidence,
  items,
  tokens,
  winners,
  marks,
} from "../src/lib/maestro-identity.ts";
import { maestroBrandDecisions } from "../src/data/maestro-brand-decisions.ts";
const { cases, receipts } = identityResults;
const fingerprint = (v) => hash("sha256", JSON.stringify(v));
test("the original public bytes reproduce every frozen request and small-size check", async () => {
  const { frozen, payloads } = await prepare();
  assert.deepEqual(frozen, cases);
  assert.equal(fingerprint(frozen), receipts.study);
  assert.deepEqual(
    cases.cases[0].order.slice().reverse(),
    cases.cases[1].order,
  );
  assert.equal(new Set(cases.assets.map((a) => a.encodedSha)).size, 33);
  assert.deepEqual(
    marks.map((m) => m.samples[0].pixels),
    [39, 34, 33, 19, 40, 48],
  );
  for (const [index, payload] of payloads.entries()) {
    const run = receipts.runs[index];
    assert.equal(run.requestHash, fingerprint(payload));
    assert.equal(run.http, 200);
    assert.equal(run.status, "observed");
    assert.equal(payload.images.length, index === 2 ? 12 : 32);
    assert.ok(
      payload.images.every((s) => /^data:image\/(webp|png);base64,/.test(s)),
    );
    assert.ok(
      !/maestro-ink|downbeat|logo-letterpress|current-mark/i.test(
        JSON.stringify(payload.questions),
      ),
    );
    assert.ok(run.inputTokens < 65536);
    for (const [key, q] of Object.entries(payload.questions)) {
      const answer = run.answers[key];
      assert.deepEqual(
        Object.keys(answer.probabilities).sort(),
        Object.keys(q.criteria).sort(),
      );
      assert.ok(answer.probabilities.uncertain >= 0);
      assert.equal(
        answer.probabilities[answer.choice],
        Math.max(...Object.values(answer.probabilities)),
      );
    }
  }
});
test("reversal changes both preferred marks and attribution reveals two specific errors", () => {
  assert.equal(tokens, 53601);
  assert.deepEqual(
    winners.map((w) => [w.symbol.id, w.scale.id]),
    [
      ["logo-letterpress", "logo-downbeat"],
      ["logo-accent", "logo-accent"],
      ["current-mark", "current-mark"],
    ],
  );
  assert.deepEqual(
    items.filter((i) => !i.correct).map((i) => i.id),
    ["logo-letterpress", "logo-accent"],
  );
  assert.equal(items.length, 12);
  const d = maestroBrandDecisions.logo;
  const proof = identityEvidence(d);
  assert.equal(proof.matched, 10);
  assert.equal(proof.status, "inconclusive");
  assert.equal(proof.recommendation, undefined);
  assert.equal(
    identityEvidence({ ...d, options: d.options.slice(1) }).status,
    "unavailable",
  );
  assert.equal(identityEvidence(maestroBrandDecisions.avatar), undefined);
});
test("every request checks the full budget, refuses changed cases and keeps failed attempts", async () => {
  const { frozen, payloads } = await prepare();
  const checks = [],
    calls = [];
  const fixture = {
    account: async () => ({ account: "fictional" }),
    allowance: async (f, c, d, prior, next) => checks.push([prior, next]),
    fetcher: async (url, options) => {
      assert.equal(options.redirect, "error");
      calls.push(url);
      return new Response("{}", { status: 503 });
    },
  };
  const runs = await evaluate(frozen, payloads, "fixture", fixture);
  assert.deepEqual(checks, [
    [0, 1430],
    [1430, 1430],
    [2860, 1430],
  ]);
  assert.equal(calls.length, 3);
  assert.ok(runs.every((r) => r.status === "failed" && r.reserved <= 4500));
  await assert.rejects(
    evaluate(frozen, payloads, "fixture", {
      ...fixture,
      allowance: async () => {
        throw Error("allowance");
      },
    }),
    /allowance/,
  );
  payloads[0].images.pop();
  await assert.rejects(
    evaluate(frozen, payloads, "fixture", fixture),
    /Evidence changed/,
  );
  assert.equal(calls.length, 3);
});
