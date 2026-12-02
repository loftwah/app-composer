import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assessment from "../src/data/decision-recommendations.json" with { type: "json" };
import { saveDecision } from "../src/lib/portfolio-decision-contract.ts";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./share-catalogue-asset.ts") {
      return {
        url: "data:text/javascript,export const publicShareArtwork=()=>({status:404});export const artworkRevision=()=>'';export const sha256Bytes=async b=>Buffer.from(await crypto.subtle.digest('SHA-256',b)).toString('hex')",
        shortCircuit: true,
      };
    }
    return next(
      specifier,
      specifier.endsWith(".json")
        ? { ...context, importAttributes: { type: "json" } }
        : context,
    );
  },
  load(url, context, next) {
    return next(
      url,
      url.endsWith(".json")
        ? { ...context, importAttributes: { type: "json" } }
        : context,
    );
  },
});
const { getDecision, listDecisions, recordDecision } =
  await import("../src/lib/portfolio-decisions.ts");
const { decisionRecommendationLifetimeMs } =
  await import("../src/lib/decision-recommendation.ts");
const { reviewDecision } = await import("../src/lib/decision-review.ts");
const { readComposerPriorities, readPriorityStatus } = await import("../src/lib/composer-priorities.ts");
const { priorityDecisionId, usePriorityRecommendation } = await import("../src/lib/composer-priority-decision.ts");
hooks.deregister();

const owner = "fictional-owner";
const earlier = "owner-feedback-next";
const followUp = "composer-feedback-entry";
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/vsAAAAASUVORK5CYII=";

test("a follow-up keeps earlier answers and private media across revisions", async (t) => {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  for (const filename of [
    "0047_portfolio_decisions.sql",
    "0048_decision_feedback_media.sql",
  ]) {
    sql.exec(
      readFileSync(
        new URL(`../migrations/${filename}`, import.meta.url),
        "utf8",
      ),
    );
    if (filename.startsWith("0047")) {
      sql
        .prepare(
          `INSERT INTO composer_decision_responses
        (owner_id, decision_id, revision, selected, note, saved_at)
        VALUES (?, ?, 1, ?, ?, ?)`,
        )
        .run(
          owner,
          earlier,
          '["surface"]',
          "A prior reaction in my own words",
          new Date().toISOString(),
        );
    }
  }
  const db = {
    batch: async (statements) =>
      Promise.all(statements.map((stmt) => stmt.all())),
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        bind(...args) {
          return {
            first: async (column) => {
              const row = statement.get(...args);
              return (column ? row?.[column] : row) ?? null;
            },
            all: async () => ({ results: statement.all(...args) }),
          };
        },
      };
    },
  };
  const focus = await getDecision(db, owner, priorityDecisionId);
  const recordFocus = (revision, selected, note, briefRevision = focus.briefRevision, reaction = null) =>
    recordDecision(db, owner, saveDecision.parse({
      id: priorityDecisionId, revision, selected, note, briefRevision, reaction,
    }));
  assert.equal((await readPriorityStatus(db, owner)).revision, 0);
  await assert.rejects(recordFocus(0, ["issue-1596"], "", "a".repeat(64)), { code: "STALE_BRIEF" });
  await recordFocus(0, ["issue-1596"], "Prioritise source-linked understanding.");
  assert.equal((await readPriorityStatus(db, owner)).candidate, "issue-1596");
  await recordFocus(1, [], "Keep the same focus and verify the evidence.");
  assert.equal((await readPriorityStatus(db, owner)).candidate, "issue-1596");
  await assert.rejects(recordFocus(1, ["issue-117"], ""), { code: "STALE_RESPONSE" });
  assert.equal((await readPriorityStatus(db, "other-owner")).revision, 0);
  await recordFocus(2, ["issue-1596"], "I don't agree with this focus.", undefined, "needs-work");
  assert.equal((await readPriorityStatus(db, owner)).status, "rejected");
  assert.equal((await readPriorityStatus(db, owner)).candidate, null);
  await recordFocus(3, [usePriorityRecommendation], "");
  assert.equal((await readPriorityStatus(db, owner)).status, "recommendation");

  const read = (id, account = owner) => getDecision(db, account, id);
  const write = (input) =>
    recordDecision(
      db,
      owner,
      saveDecision.parse({ id: followUp, note: "", ...input }),
    );
  assert.equal(
    (await read(followUp)).previousBrief.response.note,
    "A prior reaction in my own words",
  );
  assert.equal(
    (await read(followUp, "other-owner")).previousBrief.response,
    null,
  );
  assert.equal((await read(earlier)).followUps[0].id, followUp);
  const queue = () => listDecisions(db, owner);
  const ready = (entries) =>
    entries.filter(({ readiness }) => readiness === "ready");
  const initial = await queue();
  assert.deepEqual(ready(initial), []);
  for (const [id, score] of [
    ["composer-opening-design", 90],
    ["share-opening-design", 75],
    ["studio-opening-design", 63.75],
  ]) {
    const entry = initial.find((item) => item.id === id);
    assert.equal(entry.nextActor, "agent");
    assert.equal(entry.readiness, "needs-evidence");
    assert.equal(entry.priority.score, score);
    const { openingEvidence } = await read(id);
    assert.equal(openingEvidence.length, 2);
    for (const { digest } of openingEvidence) {
      const pixels = readFileSync(new URL(`../src/data/decision-art/capture/${digest}.webp`, import.meta.url));
      assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256", pixels)).toString("hex"), digest);
    }
  }
  assert.equal(
    initial.find(({ id }) => id === earlier).readiness,
    "superseded",
  );
  assert.equal(
    initial.find(({ id }) => id === "composer-newcomer-proof").nextActor,
    "agent",
  );
  assert.equal(
    initial.find(({ id }) => id === "composer-newcomer-proof").readiness,
    "already-answered",
  );

  const target = await read("composer-opening-design");
  const choose = (revision, note, briefRevision = target.briefRevision) =>
    recordDecision(
      db,
      owner,
      saveDecision.parse({
        id: target.decision.id,
        revision,
        briefRevision,
        selected: ["first"],
        note,
      }),
    );
  await assert.rejects(choose(0, "I like this.", "0".repeat(64)), {
    code: "STALE_BRIEF",
  });
  await choose(0, "I like this.");
  const approved = await read(target.decision.id);
  assert.equal(approved.interpretation.kind, "supports-choice");
  assert.equal(approved.review.readiness, "already-answered");
  await choose(
    1,
    "I like the colour, but these examples aren't very exciting.",
  );
  const mixed = await read(target.decision.id);
  assert.deepEqual(mixed.response.selected, approved.response.selected);
  assert.equal(mixed.interpretation.responseRevision, 2);
  assert.equal(mixed.interpretation.kind, "mixed");
  assert.equal(mixed.interpretation.accepted[0], "I like the colour,");
  assert.equal(
    mixed.interpretation.rejected[0],
    "these examples aren't very exciting.",
  );
  assert.equal(mixed.review.readiness, "needs-reframing");
  assert.equal(mixed.review.nextActor, "agent");
  assert.equal(
    (await read(target.decision.id, "other-owner")).interpretation,
    null,
  );
  assert.deepEqual(ready(await queue()), []);
  assert.equal(
    JSON.stringify(await queue()).includes("I like the colour"),
    false,
  );
  await choose(2, "I like the colour.");
  const partial = await read(target.decision.id);
  assert.equal(partial.interpretation.kind, "unclear");
  assert.deepEqual(partial.interpretation.accepted, ["I like the colour."]);
  assert.equal(partial.review.nextActor, "agent");
  await assert.rejects(
    write({ revision: 0, selected: ["all-of-the-above", "first"] }),
    { code: "INVALID_CHOICES" },
  );
  const first = await write({
    revision: 0,
    selected: ["all-of-the-above"],
    reaction: "needs-work",
    media: ["https://example.com/candidate"],
    image: { name: "candidate.png", type: "image/png", data: png },
  });
  assert.equal(first.image.revision, 1);
  const second = await write({ revision: 1, selected: ["none-of-the-above"] });
  assert.deepEqual(second.media, first.media);
  assert.deepEqual(second.image, first.image);
  assert.equal(second.reaction, "needs-work");
  await assert.rejects(write({ revision: 1, selected: ["first"] }), {
    code: "STALE_RESPONSE",
  });
  await write({
    revision: 2,
    selected: [],
    note: "Keep the explanation",
    image: null,
    media: [],
  });
  const detail = await read(followUp);
  assert.equal(detail.response.image, null);
  assert.deepEqual(detail.earlier[1], first);
  assert.equal((await read(followUp, "other-owner")).response, null);
  const supported = Object.entries(assessment.decisions).find(
    ([, entry]) => entry.choice,
  );
  assert.ok(supported);
  const [id] = supported;
  const clock = t.mock.method(Date, "now", () =>
    Date.parse(assessment.evaluated),
  );
  const detailWithSuggestion = await read(id);
  const { decision } = detailWithSuggestion;
  assert.equal(decision.recommendationReview.status, "supported");
  const input = {
    id,
    revision: 0,
    selected: [decision.recommendation.choice],
    note: "",
    recommendationToken: decision.recommendationReview.token,
  };
  await assert.rejects(
    recordDecision(
      db,
      owner,
      saveDecision.parse({
        ...input,
        recommendationToken: "older-version",
      }),
    ),
    { code: "STALE_RECOMMENDATION" },
  );
  const accepted = await recordDecision(db, owner, saveDecision.parse(input));
  assert.deepEqual(accepted.selected, input.selected);
  clock.mock.mockImplementation(
    () =>
      Date.parse(assessment.evaluated) + decisionRecommendationLifetimeMs + 1,
  );
  assert.equal((await read(id)).decision.recommendation, undefined);
  await assert.rejects(
    recordDecision(
      db,
      owner,
      saveDecision.parse({
        ...input,
        revision: 1,
      }),
    ),
    { code: "STALE_RECOMMENDATION" },
  );
});

test("malformed media produce validation errors without throwing", () => {
  const base = { id: followUp, revision: 0, note: "A reference", selected: [] };
  for (const link of [
    "invalid URL",
    "javascript:alert(1)",
    "https://user:secret@example.com/",
  ]) {
    assert.equal(
      saveDecision.safeParse({ ...base, media: [link] }).success,
      false,
    );
  }
});

test("a new authored brief stays visible without an invented priority", async () => {
  const brief = { id: "brief-8c0ed000-a6d0-4ff7-bb46-3d53ecd23c91" };
  const review = await reviewDecision(brief, null);
  assert.equal(review.readiness, "unassessed");
  assert.equal(review.nextActor, "owner");
  assert.equal(review.priority, undefined);
  const unclear = await reviewDecision(brief, { kind: "unclear", reason: "Read the reply." });
  assert.equal(unclear.readiness, "needs-evidence");
  assert.equal(unclear.nextActor, "agent");
  assert.equal((await reviewDecision({ id: "generic-earlier-question" }, null)).readiness, "needs-evidence");
});

test("a GitHub rate limit preserves the owner priorities view with unknown sources", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, {
    status: 403,
    headers: { "x-ratelimit-remaining": "0" },
  }));
  const db = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) };
  const snapshot = await readComposerPriorities(db, owner, {});
  assert.equal(snapshot.candidates.length, 9);
  assert.ok(snapshot.candidates.every(({ state, labels, blocked }) =>
    state === "unknown" && labels.length === 0 && !blocked));
  assert.equal(snapshot.owner.revision, 0);
  assert.equal(snapshot.next, null);
});
