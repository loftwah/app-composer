import assert from "node:assert/strict";
import test from "node:test";
import { buildIdeas, buildIdeaBrief } from "../src/lib/build-ideas.ts";
import { ideaEvidence, ideaEvidenceBrief, ideaPlanSources } from "../src/lib/build-idea-evidence.ts";
import { conceptInputLimit } from "../src/lib/ready-handoff.ts";

test("each candidate carries its own decisions into the longest editable handoff", () => {
  const rows = buildIdeas.map(({ id }) => ideaEvidence(id));
  for (const field of ["bindings", "customise", "permissions", "cost", "handoff"])
    assert.equal(new Set(rows.map(row => row[field])).size, 45, field);
  for (const idea of buildIdeas) {
    const row = ideaEvidence(idea.id);
    const text = buildIdeaBrief(idea, "x".repeat(500));
    assert.ok(text.length <= conceptInputLimit);
    assert.ok(text.includes(ideaEvidenceBrief(idea.id)));
    for (const field of ["proof", "bindings", "customise", "permissions", "cost", "ai", "handoff", "source"])
      assert.ok(row[field] && text.includes(row[field]), idea.id + " " + field);
    assert.equal(new URL(row.source).protocol, "https:");
    for (const score of Object.values(row.rank)) assert.ok([1, 2, 3].includes(score));
    if (idea.example) assert.doesNotMatch(row.proof, /proposed build/);
    if (idea.services.includes("R2")) assert.match(row.cost, /R2 subscription checkout/);
  }
  for (const unknown of [-1, 0, 1.5, 46, NaN]) assert.throws(() => ideaEvidence(unknown), RangeError);
});
test("provider conditions stay scoped to the relevant recipes", () => {
  assert.equal(new Set(ideaPlanSources.map(item => item.url)).size, 6);
  assert.match(ideaEvidence(28).handoff, /two simultaneous claims/);
  assert.match(ideaEvidence(28).ai, /No runtime AI/);
  assert.match(ideaEvidence(30).cost, /Stripe/);
  assert.match(ideaEvidence(34).cost, /share/);
  assert.match(ideaEvidence(35).cost, /paid billing/);
  assert.match(ideaEvidence(36).permissions, /before retrieval/);
  assert.match(ideaEvidence(40).cost, /Browser Run/);
});
