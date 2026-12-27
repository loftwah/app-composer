import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRoleBrief, rolePackIds } from "../src/lib/role-packs.ts";
import { roleEvidence } from "../scripts/lib/role-handoff.mjs";

const fixture = () =>
  JSON.parse(
    readFileSync(
      new URL(
        "../examples/role-packs/fictional-trail-notes.json",
        import.meta.url,
      ),
    ),
  );
const scope = {
  workspace: "ws-fiction-trail",
  app: "app-trail-notes",
  environment: {
    id: "env-preview-qa-postcards",
    account: "fiction-composer-preview",
    kind: "preview",
  },
  owner: { name: "Ada Nguyen" },
  fallback: { name: "Sam Okafor" },
};

test("all six handoffs keep the same source and warn about the production binding", () => {
  const bundle = fixture();
  const checks = {
    "service-owner": [
      /Visitors can submit/,
      /Decision owner:\*\* Ada Nguyen/,
      /Sam Okafor/,
      /99.4%/,
    ],
    programmer: [/Do not run these steps on this Preview/, /tl-142-regression/],
    architect: [/postcards\/v1/, /svc_postcards/, /shared client library/],
    security: [/sec-01/, /ev-07/, /Rotation status/],
    devops: [/db-postcards-prod/, /db-postcards-preview/],
    qa: [
      /G3/,
      /Preview isolation needs verification/,
      /Release marked blocked/,
    ],
  };
  for (const rolePack of rolePackIds) {
    const { markdown, meta } = buildRoleBrief(rolePack, bundle);
    for (const expected of checks[rolePack]) assert.match(markdown, expected);
    const citations = roleEvidence(bundle, { ...scope, rolePack }, bundle.asOf);
    assert.equal(citations.length, 7);
    citations.forEach((item, i) => {
      assert.equal(item.source, bundle.evidence[i].source);
      assert.ok(
        item.summary.includes(
          rolePack + (meta.blocked ? " blocked" : " advisory"),
        ),
      );
      assert.match(item.summary, /isolation unverified, no writes/);
    });
  }
});

test("unknown envelopes, oversized context and unredacted metadata cannot fall back to bare evidence", () => {
  const bundle = fixture();
  const handoff = (data) =>
    roleEvidence(data, { ...scope, rolePack: "security" }, bundle.asOf);
  assert.throws(() => handoff({ ...bundle, bundle: "unknown" }), /validation/);
  assert.throws(
    () => handoff({ ...bundle, details: "password=fictional-secret" }),
    (error) =>
      error.code === "role-handoff" &&
      !error.message.includes("fictional-secret"),
  );
  bundle.evidence[0].summary = "a".repeat(490);
  assert.throws(() => handoff(bundle), /500 characters/);
});

test("an isolated regression uses the actual defect, and QA cannot pass zero runs", () => {
  const bundle = fixture();
  bundle.drift = [];
  bundle.release.status = "candidate";
  bundle.defect = {
    id: "AC-315",
    summary: "CLI accepted evidence from another app.",
    expected: "Exit 2 before storing a brief.",
    actual: "Exit 0",
    reproduction: [
      "Give two apps the same Preview ID.",
      "Run brief with the wrong app.",
    ],
    failingCheck: "tests/agent-proposals.test.mjs",
  };
  const { markdown } = buildRoleBrief("programmer", bundle);
  assert.match(markdown, /ac-315-regression/);
  assert.doesNotMatch(markdown, /empty-after-trim/);
  const gate = {
    id: "scope",
    name: "Reject evidence from a different app",
    expected: "Exit 2",
  };
  for (const [status, actual, blocked] of [
    ["not-run", "Unknown", true],
    ["fail", "Exit 0", true],
    ["pass", "Exit 2", false],
  ]) {
    bundle.gates = [
      { ...gate, status, actual, runs: status === "not-run" ? "0" : "1" },
    ];
    assert.equal(buildRoleBrief("qa", bundle).meta.blocked, blocked);
  }
});
