import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assessment from "../src/data/decision-recommendations.json" with { type: "json" };
import publicIssueTrial from "../docs/evaluations/clef-public-issues-20261203.json" with { type: "json" };
import publicIssueRepeat from "../docs/evaluations/clef-public-issues-repeat-20261203.json" with { type: "json" };
import publicIssueOutcomes from "../docs/evaluations/clef-public-issues-outcomes-20261203.json" with { type: "json" };
import laterPublicIssueOutcomes from "../docs/evaluations/clef-public-issues-later-outcomes-20261203.json" with { type: "json" };
import { averageRankOutcomeComparison, comparePublicIssueRepeats, nonBenchmarkReceiptWindow, summarizePriorityReceiptCoverage } from "../src/lib/composer-priority-agreement.mjs";
import { eventTrayExample, eventTrayReviewReturn } from "../src/lib/event-tray-diagrams.ts";
import { decisionArtworkReturn, decisionResponseUrl, decisionResponseRevision, findSavedDecisionResponse, isStudioComparisonSource, newDecision, saveDecision } from "../src/lib/portfolio-decision-contract.ts";

test("public issue repeatability requires the exact saved requests", () => {
  const complete = comparePublicIssueRepeats(publicIssueTrial, publicIssueRepeat);
  assert.deepEqual(complete.sameInput.map(({ pairwiseAgreement }) => pairwiseAgreement),
    [{ matched: 27, compared: 28 }, { matched: 27, compared: 28 }]);
  assert.deepEqual(complete.acrossOrders.map(({ pairwiseAgreement }) => pairwiseAgreement),
    [{ matched: 21, compared: 28 }, { matched: 19, compared: 28 }]);
  assert.equal(complete.candidateRanks.length, 8);
  assert.deepEqual(complete.candidateRanks.find(({ id }) => id === "issue-1562"), {
    id: "issue-1562", baselineRank: 1,
    clef: [
      { order: "original", firstRank: 6, repeatRank: 6 },
      { order: "reverse", firstRank: 2, repeatRank: 2 },
    ],
  });
  assert.deepEqual(complete.candidateRanks.find(({ id }) => id === "issue-117").clef[0],
    { order: "original", firstRank: 2, repeatRank: 3 });
  const changed = { ...publicIssueRepeat, runs: [{ ...publicIssueRepeat.runs[0], inputHash: "different" }, publicIssueRepeat.runs[1]] };
  assert.equal(comparePublicIssueRepeats(publicIssueTrial, changed), null);
  const missingRank = { ...publicIssueRepeat, runs: [
    { ...publicIssueRepeat.runs[0], rank: publicIssueRepeat.runs[0].rank.slice(1) }, publicIssueRepeat.runs[1],
  ] };
  assert.equal(comparePublicIssueRepeats(publicIssueTrial, missingRank), null);
  const malformedBaseline = { ...publicIssueTrial,
    comparison: { ...publicIssueTrial.comparison, baseline: publicIssueTrial.comparison.baseline.slice(1) } };
  assert.equal(comparePublicIssueRepeats(malformedBaseline, publicIssueRepeat), null);
});

test("public ranking receipt coverage separates the benchmark's releases from other work", () => {
  const { receipts, after, through, sourceCommentCount } = publicIssueOutcomes;
  const orders = [publicIssueTrial.comparison.baseline,
    ...publicIssueTrial.runs.map(({ rank }) => rank), ...publicIssueRepeat.runs.map(({ rank }) => rank)];
  assert.equal(after, publicIssueRepeat.evaluatedAt);
  assert.equal(Date.parse(through) - Date.parse(after), 45 * 60 * 1000);
  assert.equal(receipts.length, sourceCommentCount);
  assert.equal(new Set(receipts.map(({ revision }) => revision)).size, receipts.length);
  assert.ok(receipts.every(({ createdAt }) => Date.parse(createdAt) > Date.parse(after) && Date.parse(createdAt) <= Date.parse(through)));
  const stats = orders.map((order) => summarizePriorityReceiptCoverage(order, receipts));
  assert.deepEqual(stats.map(({ allReceipts }) => allReceipts.issuesWithReceipt), [1, 3, 2, 3, 2]);
  assert.deepEqual(stats.map(({ allReceipts }) => allReceipts.issuesWithVerifiedReceipt), [0, 1, 0, 1, 0]);
  for (const { excludingBenchmarkWork } of stats) assert.deepEqual(excludingBenchmarkWork, {
    issuesWithReceipt: 1,
    issuesWithVerifiedReceipt: 0,
    receiptRevisions: ["5f5e8adab755d71dc1af52d7861dbde2fa082238"],
  });
});

test("the outcomes comparison links each counted issue and keeps live verification separate", () => {
  const early = nonBenchmarkReceiptWindow(publicIssueTrial, publicIssueRepeat, publicIssueOutcomes);
  const later = nonBenchmarkReceiptWindow(publicIssueTrial, publicIssueRepeat, laterPublicIssueOutcomes);
  assert.deepEqual(early.verified, { baseline: 0, clef: [0] });
  assert.deepEqual(later.verified, { baseline: 0, clef: [0] });
  assert.deepEqual(later.matchingIssues.map(({ id, inBaseline, clefRuns }) =>
    [id, inBaseline, clefRuns],
  ), [["issue-117", true, 2], ["issue-1432", false, 4], ["issue-1596", false, 2]]);
  const fixture = { ...publicIssueOutcomes, receipts: publicIssueOutcomes.receipts.map((receipt) =>
    receipt.issues.includes(117) && !receipt.benchmarkWork ? { ...receipt, issues: [117], stage: "verified" } : receipt,
  ) };
  assert.deepEqual(nonBenchmarkReceiptWindow(publicIssueTrial, publicIssueRepeat, fixture).verified,
    { baseline: 1, clef: [0, 1] });
  assert.equal(later.matchingIssues.find(({ id }) => id === "issue-1432").receipts.length, 3);
  assert.ok([...early.matchingIssues, ...later.matchingIssues].every(({ receipts }) =>
    receipts.every(({ stage, url }) => stage === "deployed" && url.includes("issuecomment-")),
  ));
});

test("averaging input orders preserves the tie and measures all possible receipt coverage", () => {
  const { candidateRanks } = comparePublicIssueRepeats(publicIssueTrial, publicIssueRepeat);
  const samples = [publicIssueOutcomes, laterPublicIssueOutcomes];
  const [first, repeat] = averageRankOutcomeComparison(candidateRanks, samples);
  assert.deepEqual(first.included, ["issue-1432", "issue-117"]);
  assert.deepEqual(first.tieAtCut, { slots: 1, candidates: ["issue-1562", "issue-1596", "issue-970"] });
  assert.deepEqual(repeat.included, ["issue-1432", "issue-117", "issue-970"]);
  assert.equal(repeat.tieAtCut, null);
  assert.deepEqual(first.windows, [
    { minutes: 45, minimum: 1, maximum: 2 }, { minutes: 75, minimum: 2, maximum: 3 },
  ]);
  assert.deepEqual(repeat.windows, [
    { minutes: 45, minimum: 1, maximum: 1 }, { minutes: 75, minimum: 2, maximum: 2 },
  ]);
  assert.deepEqual(averageRankOutcomeComparison(candidateRanks.map(({ clef, ...candidate }) => ({
    ...candidate, clef: clef.toReversed(),
  })), samples), [first, repeat]);
});

const cloudflareFixture = "data:text/javascript,export const env={};";
const fictionalBuild = { commit: "5".repeat(40), sourceCommittedAt: "2026-12-02T18:00:00Z" };
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers")
      return { url: cloudflareFixture, shortCircuit: true };
    if (specifier === "../lib/build.json" && context.parentURL?.endsWith("/src/plugins/decisions.ts")) {
      const source = "export default " + JSON.stringify(fictionalBuild);
      return { url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true };
    }
    if (specifier === "./event-tray-diagrams") return next(specifier + ".ts", context);
    if (specifier === "./share-catalogue-asset.ts") {
      return {
        url: "data:text/javascript," + encodeURIComponent(
          `export * from ${JSON.stringify(new URL("../src/lib/share-catalogue-asset.ts", import.meta.url).href)};
          export const publicShareArtwork = () => ({status:404});
          export const artworkRevision = () => '';
          export const sha256Bytes = async b => Buffer.from(await crypto.subtle.digest('SHA-256',b)).toString('hex');`,
        ),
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
const { addDecision, decisionHistory, getDecision, listDecisions, recordDecision, storeDecisionBrief } =
  await import("../src/lib/portfolio-decisions.ts");
const { decisionRecommendationLifetimeMs } =
  await import("../src/lib/decision-recommendation.ts");
const { reviewDecision } = await import("../src/lib/decision-review.ts");
const { readComposerPriorities, readPriorityStatus } = await import("../src/lib/composer-priorities.ts");
const { clearCommandCentreCache } = await import("../src/lib/command-centre.ts");
const { priorityDecisionId, usePriorityRecommendation } = await import("../src/lib/composer-priority-decision.ts");
const { createPlugin } = await import("../src/plugins/decisions.ts");
const { getSocialReview, importSocialSnapshot, saveSocialGroup, saveSocialReview } =
  await import("../src/lib/private-social-review-store.ts");
const { socialRead } = await import("../src/lib/private-social-review.ts");
const { env: fixtureEnv } = await import(cloudflareFixture);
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
    "0040_share_feedback.sql",
    "0047_portfolio_decisions.sql",
    "0048_decision_feedback_media.sql",
    "0051_share_quick_like.sql",
    "0056_discovery_signals.sql",
    "0057_share_quality.sql",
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
  const blindBrief = {
    requestId: "b402dc49-4b70-4688-af5d-e7a0ec3910a7",
    project: "Fictional audio review",
    question: "Which of these copies would you keep?",
    context: "Compare two versions before reading the processing notes.",
    maxSelections: 1,
    sources: [{ label: "Comparator", url: "https://example.org/listen" }],
    options: ["a", "b"].map((key) => ({
      id: `option-${key}`, title: key.toUpperCase(), pitch: "Select this version.",
      outcome: "Record a preference.", pro: "Keeps your choice.", con: "One recording only.",
    })),
  };
  const suggestion = { choice: "option-a", confidence: 0.7, basis: "A stated reason." };
  assert.equal(newDecision.safeParse(blindBrief).success, false);
  assert.equal(newDecision.safeParse({ ...blindBrief, recommendation: suggestion }).success, true);
  assert.equal(newDecision.safeParse({ ...blindBrief, blindReview: true, recommendation: suggestion }).success, false);
  const opened = await addDecision(db, owner, newDecision.parse({ ...blindBrief, blindReview: true }));
  assert.equal(opened.decision.recommendation, undefined);
  const same = await getDecision(db, owner, opened.decision.id);
  assert.equal(same.decision.blindReview, true);
  assert.equal(same.decision.recommendation, undefined);
  assert.equal(same.response, null);
  // The default review must have a question when the owner only has new briefs.
  fixtureEnv.DB = db;
  try {
    const session = createPlugin({ adminEntry: "fictional-admin" }).routes["review-session"];
    const user = { id: owner, role: 50 };
    await assert.rejects(session.handler({ user: { ...user, role: 40 } }), { code: "FORBIDDEN" });
    assert.equal((await session.handler({ user })).detail.decision.id, opened.decision.id);
    const other = await session.handler({ user: { ...user, id: "other-owner" } });
    assert.equal(other.decisions.some(({ id }) => id === opened.decision.id), false);
  } finally {
    delete fixtureEnv.DB;
  }
  const originalBrief = { ...focus.decision, id: "fictional-copy-review" };
  await storeDecisionBrief(db, owner, originalBrief);
  const beforeCopy = await getDecision(db, owner, originalBrief.id);
  const reviewCopy = {
    title: "Pick the next project improvement",
    explanation: "Decide which issue the team should tackle first.",
  };
  sql.prepare(
    "UPDATE composer_decision_briefs SET brief = json_set(brief, '$.reviewCopyOverride', json(?)) WHERE owner_id = ? AND decision_id = ?",
  ).run(JSON.stringify(reviewCopy), owner, originalBrief.id);
  const afterCopy = await getDecision(db, owner, originalBrief.id);
  assert.deepEqual(afterCopy.decision.reviewCopy, reviewCopy);
  assert.equal(afterCopy.decision.question, beforeCopy.decision.question);
  assert.equal(afterCopy.briefRevision, beforeCopy.briefRevision);
  assert.deepEqual(
    (await listDecisions(db, owner)).find(({ id }) => id === originalBrief.id).reviewCopy,
    reviewCopy,
  );
  assert.equal((await storeDecisionBrief(db, owner, originalBrief)).decision.id, originalBrief.id);
  await assert.rejects(storeDecisionBrief(db, owner, { ...originalBrief, question: "A new request?" }), {
    code: "DUPLICATE_BRIEF",
  });
  await assert.rejects(getDecision(db, "other-owner", originalBrief.id), { code: "NOT_FOUND" });
  sql.prepare("DELETE FROM composer_decision_briefs WHERE owner_id = ? AND decision_id = ?")
    .run(owner, originalBrief.id);

  const recordFocus = (revision, selected, note, briefRevision = focus.briefRevision, reaction = null) =>
    recordDecision(db, owner, saveDecision.parse({
      id: priorityDecisionId, revision, selected, note, briefRevision, reaction,
    }));
  assert.equal((await readPriorityStatus(db, owner)).revision, 0);
  await assert.rejects(recordFocus(0, ["issue-1596"], "", "a".repeat(64)), { code: "STALE_BRIEF" });
  await recordFocus(0, ["issue-1596"], "Prioritise source-linked understanding.");
  assert.equal((await readPriorityStatus(db, owner)).candidate, "issue-1596");
  await recordFocus(1, [], "Keep the same focus and verify the evidence.");
  const pinned = await readPriorityStatus(db, owner);
  assert.equal(pinned.candidate, "issue-1596");
  assert.equal(pinned.revision, 2);
  assert.equal(pinned.directionRevision, 1);
  await assert.rejects(recordFocus(1, ["issue-117"], ""), { code: "STALE_RESPONSE" });
  assert.equal((await readPriorityStatus(db, "other-owner")).revision, 0);
  await recordFocus(2, ["issue-1596"], "I don't agree with this focus.", undefined, "needs-work");
  assert.equal((await readPriorityStatus(db, owner)).status, "rejected");
  assert.equal((await readPriorityStatus(db, owner)).candidate, null);
  await recordFocus(3, ["issue-1596"], "");
  await recordFocus(4, [], "I don't agree with this focus.");
  assert.equal((await readPriorityStatus(db, owner)).status, "rejected");
  for (let revision = 5; revision < 16; revision++) {
    await recordFocus(revision, [], "The source screenshot is available.");
  }
  const held = await readPriorityStatus(db, owner);
  assert.equal(held.status, "rejected");
  assert.equal(held.candidate, null);
  assert.equal(held.revision, 16);
  assert.equal(held.directionRevision, 5);
  assert.equal(Object.hasOwn(held, "note"), false);
  assert.equal(Object.hasOwn(held, "media"), false);
  const prior = await getDecision(db, owner, priorityDecisionId);
  const cursors = [];
  const saved = await findSavedDecisionResponse(prior, held.directionRevision, async (beforeRevision) => {
    cursors.push(beforeRevision);
    return (await decisionHistory(db, owner, priorityDecisionId, beforeRevision)).revisions;
  });
  assert.deepEqual(cursors, [6]);
  assert.equal(saved.revision, 5);
  assert.equal(held.directionSavedAt, saved.savedAt);
  assert.equal(saved.note, "I don't agree with this focus.");
  assert.equal(await findSavedDecisionResponse(prior, 16, assert.fail), prior.response);
  assert.equal(await findSavedDecisionResponse(prior, 999, assert.fail), null);
  assert.equal(await findSavedDecisionResponse(prior, 5, async () => [{ ...saved, revision: 4 }]), null);
  const other = await getDecision(db, "other-owner", priorityDecisionId);
  assert.equal(await findSavedDecisionResponse(other, 5, assert.fail), null);
  const link = new URL(decisionResponseUrl(priorityDecisionId, saved.revision), "https://composer.loftwah.com");
  assert.equal(link.searchParams.get("id"), priorityDecisionId);
  assert.equal(decisionResponseRevision(link.searchParams), 5);
  for (const query of ["revision=1&revision=2", "revision=0", "revision=2.5", "revision=9007199254740991"]) {
    assert.equal(decisionResponseRevision(new URLSearchParams(query)), null);
  }
  assert.equal((await readPriorityStatus(db, "other-owner")).revision, 0);
  assert.equal((await readPriorityStatus(db, "other-owner")).status, "recommendation");
  const saveFeedbackReview = (revision, note) => recordDecision(db, owner, saveDecision.parse({
    id: opened.decision.id, briefRevision: same.briefRevision, revision, selected: ["option-a"], note,
  }));
  await saveFeedbackReview(0, "The source screenshot is available.");
  const feedbackQuery = { query: "source screenshot is available" };
  const shareHref = "/share/artwork/fictional-reference";
  sql.prepare(
    `INSERT INTO composer_share_feedback
    (actor_id, asset_id, asset_revision, asset_title, asset_url, vote, reasons, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(owner, "fictional-reference", "share-v1", "Fictional artwork", shareHref, "up", "[]",
    "The source screenshot is available.");
  let savedFeedbackRevision;
  fixtureEnv.DB = db;
  try {
    const plugin = createPlugin({ adminEntry: "fictional-admin" });
    const user = { id: owner, role: 50 };
    const inbox = await getDecision(db, owner, "audience-reading");
    assert.equal(inbox.decision.recommendation, undefined);
    assert.equal(inbox.response, null);
    const preference = { id: "audience-reading", revision: 0, selected: ["timeline"], note: "Keep the offer visible." };
    await assert.rejects(recordDecision(db, owner, saveDecision.parse(preference)), { code: "STALE_BRIEF" });
    await recordDecision(db, owner, saveDecision.parse({ ...preference, briefRevision: inbox.briefRevision }));
    const reviewed = await getDecision(db, owner, preference.id);
    assert.equal(reviewed.response.note, preference.note);
    assert.deepEqual(reviewed.response.selected, preference.selected);
    assert.equal((await getDecision(db, "other-owner", preference.id)).response, null);
    const lesson = await getDecision(db, owner, "linkarooie-ci-lesson");
    assert.equal(lesson.response, null);
    assert.equal(lesson.decision.recommendation, undefined);
    assert.match(lesson.decision.sources[0].url, /161480820530$/);
    const nextLesson = {id: lesson.decision.id, selected:["reverse"], note:"Fictional lesson priority", revision:0};
    await assert.rejects(recordDecision(db, owner, saveDecision.parse(nextLesson)), {code:"STALE_BRIEF"});
    await recordDecision(db, owner, saveDecision.parse({...nextLesson,briefRevision:lesson.briefRevision}));
    assert.deepEqual((await getDecision(db, owner, nextLesson.id)).response.selected, ["reverse"]);
    assert.equal((await getDecision(db, "different-owner", nextLesson.id)).response, null);
    const perf = await getDecision(db, owner, "windows-perf-next");
    assert.equal(perf.response, null);
    assert.equal(perf.decision.recommendation, undefined);
    assert.match(perf.decision.sources[0].url, /benchmarks\/spin-windows$/);
    const nextTest = {id: perf.decision.id, selected:["prints"], note:"Fictional package priority", revision:0};
    await assert.rejects(recordDecision(db, owner, saveDecision.parse(nextTest)), {code:"STALE_BRIEF"});
    await recordDecision(db, owner, saveDecision.parse({...nextTest,briefRevision:perf.briefRevision}));
    assert.deepEqual((await getDecision(db, owner, nextTest.id)).response.selected, ["prints"]);
    assert.equal((await getDecision(db, "different-owner", nextTest.id)).response, null);
    const studyId = "share-artwork-design-review";
    const readTool = plugin.mcp.tools.read;
    const inspect = (id = studyId, actor = user) => plugin.routes[readTool.route].handler({
      user: actor, input: readTool.input.parse({ id }), request: new Request("https://example.test/read"),
    });
    const logo = await inspect("maestro-brand-logo");
    assert.equal(logo.identityComparison.status, "inconclusive");
    assert.equal(logo.identityComparison.matched, 10);
    assert.equal(logo.decision.recommendation, undefined);
    assert.equal(logo.response, null);
    await assert.rejects(recordDecision(db,owner,saveDecision.parse({
      id: "maestro-brand-logo", revision: 0, selected: [], note: "Hold the choice.",
    })),{ code: "STALE_BRIEF" });
    await recordDecision(db,owner,saveDecision.parse({
      id: "maestro-brand-logo", briefRevision: logo.briefRevision,
      revision: 0, selected: [], note: "Compare Ink with Cue and Octave before choosing.",
    }));
    const noteOnly = await getDecision(db, owner, "maestro-brand-logo");
    assert.deepEqual(noteOnly.response.selected, []);
    assert.equal(noteOnly.response.note, "Compare Ink with Cue and Octave before choosing.");
    const correction = await recordDecision(db, owner, saveDecision.parse({
      id: logo.decision.id, briefRevision: logo.briefRevision, revision: noteOnly.response.revision,
      selected: ["logo-accent"], note: "Fictional local comparison Accent",
    }));
    const replay = await inspect(logo.decision.id);
    assert.deepEqual(replay.response, correction);
    assert.deepEqual(replay.earlier[0], noteOnly.response);
    const separate = await inspect(logo.decision.id, {id: "other-owner", role: 50});
    assert.equal(separate.response, null);
    assert.deepEqual(separate.earlier, []);
    const study = await inspect();
    assert.equal(study.designComparison.status, "inconclusive");
    assert.equal(study.decision.recommendation, undefined);
    assert.equal(study.artwork.length, 9);
    assert.equal(study.response, null);
    const addContext = briefRevision => recordDecision(db, owner, saveDecision.parse({
      id: studyId, briefRevision, revision: 0, selected: [], note: "The labels need a keyboard check.",
    }));
    await assert.rejects(addContext(undefined), { code: "STALE_BRIEF" });
    await assert.rejects(addContext("0".repeat(64)), { code: "STALE_BRIEF" });
    assert.equal((await inspect()).response, null);
    await addContext(study.briefRevision);
    assert.deepEqual((await inspect()).response.selected, []);
    assert.equal((await getDecision(db, "other-owner", studyId)).response, null);
    const native = await plugin.routes.research.handler({ user, input: { view: "feedback", ...feedbackQuery } });
    const tool = plugin.mcp.tools.feedback;
    const scoped = await plugin.routes[tool.route].handler({ user, input: tool.input.parse(feedbackQuery) });
    assert.deepEqual(native.items, scoped.items);
    const entry = native.items.find(({ id }) => id === opened.decision.id);
    assert.equal(entry.href, decisionResponseUrl(opened.decision.id, 1));
    assert.equal(entry.note, "The source screenshot is available.");
    savedFeedbackRevision = decisionResponseRevision(new URL(entry.href, "https://composer.loftwah.com").searchParams);
    assert.equal(native.items.find(({ source }) => source === "share").href, shareHref);
    await assert.rejects(plugin.routes.feedback.handler({ input: feedbackQuery }), { code: "FORBIDDEN" });
    assert.deepEqual(
      (await plugin.routes.feedback.handler({ user: { ...user, id: "other-owner" }, input: feedbackQuery })).items,
      [],
    );
  } finally {
    delete fixtureEnv.DB;
  }
  await saveFeedbackReview(1, "This replaces the earlier feedback.");
  const latest = await getDecision(db, owner, opened.decision.id);
  assert.equal(latest.response.revision, 2);
  const originalFeedback = await findSavedDecisionResponse(latest, savedFeedbackRevision,
    async (beforeRevision) => (await decisionHistory(db, owner, opened.decision.id, beforeRevision)).revisions);
  assert.equal(originalFeedback.revision, 1);
  assert.equal(originalFeedback.note, "The source screenshot is available.");
  await recordFocus(16, [usePriorityRecommendation], "");
  const released = await readPriorityStatus(db, owner);
  assert.equal(released.status, "recommendation");
  assert.equal(released.directionRevision, 17);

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
  const research = await read("maestro-second-edit");
  assert.equal(research.response, null);
  assert.equal(research.decision.options.length, 3);
  assert.ok(research.decision.sources.some(({ url }) => url.endsWith("depot-educator-lab/issues/118")));
  assert.ok(initial.some(({ id }) => id === research.decision.id));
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
  assert.ok(snapshot.candidates.every(({ assessmentSource }) => assessmentSource === "unavailable"));
  assert.equal(snapshot.owner.revision, 0);
  assert.equal(snapshot.next, null);
  assert.equal(snapshot.recommendationEvidence.baseline, null);
  assert.equal(snapshot.recommendationEvidence.sourceGaps.length, 9);
  assert.ok(snapshot.evaluation.publicIssueTrial.sources.every(({ state }) => state === "unavailable"));
});

test("priority evidence explains shared first place, a blocked winner, disagreement and rubric drift", async (t) => {
  t.after(clearCommandCentreCache);
  const { digest, rubricVersion } = await import("../scripts/composer-priority-rubric.mjs");
  const { priorityCandidates } = await import("../src/lib/composer-priority-decision.ts");
  const now = new Date().toISOString();
  const repository = "loftwah/app-composer";
  const githubUrl = "https://github.com/" + repository;
  const issues = priorityCandidates.map(({ number, title }, index) => ({
    number, title: index === 1 ? "[P0] " + title : title, state: "open",
    updated_at: now, labels: [], html_url: githubUrl + "/issues/" + number,
  }));
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = new URL(url).pathname;
    if (path === "/repos/" + repository)
      return Response.json({
        full_name: repository, html_url: githubUrl, default_branch: "main",
        private: false, archived: false, open_issues_count: issues.length,
      });
    const issue = issues.find(({ number }) => path === "/repos/" + repository + "/issues/" + number);
    return issue ? Response.json(issue) : new Response(null, { status: 404 });
  });
  const observations = [0, 24].map((windowHours) => ({
    workspaceId: "fictional-workspace",
    itemId: "b8c45fdc-a880-47e7-9c34-23e2f42a2c98",
    publishedAt: now,
    approvalRevision: 1,
    windowHours,
    dueAt: now,
    attemptedAt: now,
    observedAt: now,
    attempts: 1,
    likes: 2,
    replies: 0,
    reposts: 0,
    quotes: 0,
    retryAt: null,
    leaseUntil: null,
    lastFailure: null,
    failedAt: null,
  }));
  const receipt = {
    evaluatedAt: now,
    experiment: { observationHash: digest([0, 24].map((hours) => [hours, now, 2, 0, 0, 0])), upcomingWindowHours: 72 },
    assessments: [
      ...issues.map(({ number, title, state, labels }, index) => ({
        id: "issue-" + number, sourceHash: digest([title, "", state, labels]),
        clefRank: index + 1, reorderedClefRank: index + 1,
      })),
      { id: "experiment-bluesky-film", clefRank: 9, reorderedClefRank: 9 },
    ],
  };
  let focusHistory = [];
  const db = {
    prepare: (query) => ({ bind: () => ({ all: async () => ({
      results: query.includes("creator_share_deliveries")
        ? observations
        : focusHistory,
    }) }) }),
  };
  for (const [scenario, version, expected, eligibility] of [
    ["current", rubricVersion, "clef", "eligible"],
    ["disagree", rubricVersion, "baseline", "no-shared-first"],
    ["blocked", rubricVersion, "baseline", "first-blocked"],
    ["older", "previous-rubric", "baseline", "outside-policy"],
  ]) {
    clearCommandCentreCache();
    issues[0].labels = scenario === "blocked" ? ["blocked"] : [];
    const assessments = receipt.assessments.map((assessment, index) => ({
      ...assessment,
      ...(index === 0 ? {
        sourceHash: digest([issues[0].title, "", issues[0].state, issues[0].labels]),
      } : {}),
      ...(scenario === "disagree" && index < 2 ? { reorderedClefRank: 2 - index } : {}),
    }));
    const fixture = encodeURIComponent("export default " + JSON.stringify({ ...receipt, assessments, rubricVersion: version }));
    const publicFixture = encodeURIComponent(JSON.stringify({
      model: publicIssueTrial.model,
      rubricVersion: publicIssueTrial.rubricVersion,
      comparison: publicIssueTrial.comparison,
      evaluatedAt: now,
      assessments: publicIssueTrial.assessments.map(({ id, title, sourceUrl }) => ({
        id, title, sourceUrl, sourceHash: assessments.find((entry) => entry.id === id).sourceHash,
      })),
    }));
    const hook = registerHooks({
      resolve(specifier, context, next) {
        if (specifier === "../data/composer-priority-evaluation.json")
          return { url: "data:text/javascript," + fixture, shortCircuit: true };
        if (specifier === "../../docs/evaluations/clef-public-issues-20261203.json")
          return { url: "data:application/json," + publicFixture, shortCircuit: true };
        return next(specifier, context);
      },
    });
    try {
      const module = await import("../src/lib/composer-priorities.ts?fixture=" + scenario);
      const read = () => module.readComposerPriorities(db, owner, { GITHUB_TOKEN: "fictional-test-token" });
      const snapshot = await read();
      assert.equal(snapshot.evaluation.rubricVersion, version);
      assert.equal(snapshot.evaluation.configuredRubricVersion, rubricVersion);
      assert.equal(snapshot.evaluation.rubricChanged, scenario === "older");
      assert.equal(snapshot.evaluation.ageStatus, "current");
      assert.equal(snapshot.evaluation.publicIssueTrial.rubricMatches, true);
      assert.equal(snapshot.evaluation.publicIssueTrial.sources.length, 8);
      assert.ok(snapshot.evaluation.publicIssueTrial.sources.every(({ state }) => state === "matches"));
      assert.equal(snapshot.evaluation.publicIssueTrial.comparison.reorderedPairwiseAgreement.matched, 21);
      assert.ok(snapshot.candidates.every(({ assessmentSource }) => assessmentSource === "matches"));
      assert.deepEqual(snapshot.experiment.assessmentEvidence, {
        observationsChanged: false, windowChanged: false, savedWindowHours: 72, currentWindowHours: 72,
      });
      assert.equal(snapshot.recommendationMethod, expected);
      assert.equal(snapshot.recommendationEvidence.clefEligibility, eligibility);
      assert.deepEqual(snapshot.recommendationEvidence.sourceGaps, []);
      assert.deepEqual(snapshot.recommendationEvidence.baseline, { tier: 0, explicit: true, compared: scenario === "blocked" ? 7 : 8 });
      assert.equal(snapshot.next.id, receipt.assessments[expected === "clef" ? 0 : 1].id);
      assert.ok(snapshot.candidates.every(({ current, assessment }) => assessment && current === (scenario !== "older")));
      focusHistory = [
        { revision: 2, selected: "[]", note: "The source screenshot is available.", saved_at: now, media: "[]", reaction: null },
        { revision: 1, selected: "[]", note: "I don't agree with this focus.", saved_at: now, media: "[]", reaction: null },
      ];
      const held = await read();
      assert.equal(held.recommendationMethod, expected);
      assert.equal(held.owner.status, "rejected");
      assert.equal(held.next, null);
      focusHistory = [];
      if (scenario === "current") {
        observations[1].likes = 3;
        const changedCounts = await read();
        assert.equal(changedCounts.candidates.at(-1).assessmentSource, "changed");
        assert.deepEqual(changedCounts.experiment.assessmentEvidence, {
          observationsChanged: true, windowChanged: false, savedWindowHours: 72, currentWindowHours: 72,
        });
        observations[1].likes = 2;
      }
      if (scenario === "older" || scenario === "current") {
        issues[0].state = "closed";
        issues[1].title += " revised";
        clearCommandCentreCache();
        const drift = await read();
        assert.equal(drift.candidates.find(({ id }) => id === receipt.assessments[0].id).assessmentSource, "closed");
        assert.equal(drift.candidates.find(({ id }) => id === receipt.assessments[1].id).assessmentSource, "changed");
        assert.equal(drift.recommendationEvidence.clefEligibility, scenario === "older" ? "outside-policy" : "sources-unconfirmed");
        assert.equal(drift.recommendationMethod, "baseline");
        const evidence = drift.evaluation.publicIssueTrial.sources;
        assert.equal(evidence.find(({ id }) => id === receipt.assessments[0].id).state, "closed");
        assert.equal(evidence.find(({ id }) => id === receipt.assessments[1].id).state, "changed");
        assert.deepEqual(drift.recommendationEvidence.sourceGaps, [
          { id: receipt.assessments[0].id, state: "closed" },
          { id: receipt.assessments[1].id, state: "changed" },
        ]);
        assert.deepEqual(drift.recommendationEvidence.baseline, { tier: 0, explicit: true, compared: 7 });
        issues[0].state = "open";
        issues[1].title = issues[1].title.replace(/ revised$/, "");
      }
    } finally {
      hook.deregister();
    }
  }
});

test("native and scoped priorities return the exact serving build and recent pinned delivery", async (t) => {
  const directionTime = "2026-12-02T19:00:00Z";
  const contextTime = "2026-12-02T20:00:00Z";
  const rows = [{
    selected: '[]', note: "The screenshot is now available.", revision: 4, saved_at: contextTime,
    media: "[]", image_revision: null, image_name: null, reaction: null,
  }, {
    selected: '["issue-1596"]', note: "", revision: 3, saved_at: directionTime,
    media: "[]", image_revision: null, image_name: null, reaction: null,
  }];
  fixtureEnv.DB = {
    prepare: (query) => ({
      bind: (ownerId) => ({ all: async () => ({
        results: query.includes("composer_decision_responses") && ownerId === owner ? rows : [],
      }) }),
    }),
  };
  t.after(() => { delete fixtureEnv.DB; });
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const plugin = createPlugin({ adminEntry: "fictional-admin" });
  const route = plugin.routes.priorities;
  const tool = plugin.mcp.tools.priorities;
  assert.equal(tool.route, "priorities");
  assert.equal(route.permission, "plugins:manage");
  const user = { id: owner, role: 50 };
  const native = await route.handler({ user, input: {} });
  const scoped = await plugin.routes[tool.route].handler({ user, input: tool.input.parse({}) });
  assert.equal(native.owner.revision, 4);
  assert.equal(native.owner.savedAt, contextTime);
  assert.equal(scoped.owner.directionRevision, 3);
  assert.equal(scoped.owner.directionSavedAt, directionTime);
  assert.equal(native.owner.directionSavedAt, directionTime);
  assert.deepEqual(scoped.servingBuild, native.servingBuild);
  assert.deepEqual(scoped.recommendationEvidence, native.recommendationEvidence);
  assert.equal(scoped.evaluation.rubric, native.evaluation.rubric);
  assert.match(native.evaluation.rubric, /0–4 scale/);
  assert.deepEqual(scoped.servingBuild, {
    revision: fictionalBuild.commit,
    sourceCommittedAt: fictionalBuild.sourceCommittedAt,
    sourceUrl: "https://github.com/loftwah/app-composer/commit/" + fictionalBuild.commit,
    identityUrl: "https://composer.loftwah.com/build.json",
    evidenceUrl: "https://github.com/loftwah/app-composer/issues/11",
  });
  const summary = await route.handler({ user, input: tool.input.parse({ summary: true }) });
  assert.equal(summary.revision, 4);
  assert.equal(summary.directionSavedAt, directionTime);
  assert.equal(Object.hasOwn(summary, "servingBuild"), false);
  assert.equal(Object.hasOwn(summary, "delivery"), false);
  const repository = "loftwah/app-composer";
  const github = "https://github.com/" + repository;
  const receiptsPath = `/repos/${repository}/issues/11/comments`;
  const reads = [];
  fixtureEnv.GITHUB_TOKEN = "fictional-test-token";
  t.after(() => { delete fixtureEnv.GITHUB_TOKEN; });
  let publicRepository = true;
  const release = (id, issue, digest) => ({
    id, author_association: "OWNER", created_at: contextTime,
    body: `### MERGED_TO_MAIN · deployed, signed-in check open · Release ${id}\n\n- Production serves [source](${github}/commit/${digest.repeat(40)}). [#${issue}](${github}/issues/${issue}) remains open.`,
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new Headers(options.headers).has("Authorization"), false);
    const path = new URL(url).pathname;
    reads.push(path);
    if (path === `/repos/${repository}`) return Response.json({
      full_name: repository, html_url: github, default_branch: "main",
      private: !publicRepository, archived: false, open_issues_count: 19,
    });
    if (path === receiptsPath) return Response.json([release(3, 1432, "a"), release(2, 1596, "b")]);
    throw Error("Unexpected source " + path);
  });
  const deliveryInput = tool.input.parse({ summary: true, includeDelivery: true });
  const pinned = await route.handler({ user, input: deliveryInput });
  assert.equal(pinned.directionRevision, 3);
  assert.equal(pinned.issueNumber, 1596);
  assert.equal(pinned.delivery.url, github + "/issues/11#issuecomment-2");
  assert.equal(pinned.delivery.stage, "deployed");
  assert.equal(pinned.deliveryUnavailable, false);
  assert.deepEqual(await route.handler({ user, input: deliveryInput }), pinned);
  const otherOwner = await route.handler({ user: { id: "different-owner", role: 50 }, input: deliveryInput });
  assert.equal(Object.hasOwn(otherOwner, "delivery"), false);
  assert.deepEqual(reads, [`/repos/${repository}`, receiptsPath]);
  clearCommandCentreCache();
  publicRepository = false;
  const unavailable = await route.handler({ user, input: deliveryInput });
  assert.equal(unavailable.issueNumber, 1596);
  assert.equal(unavailable.delivery, null);
  assert.equal(unavailable.deliveryUnavailable, true);
  assert.deepEqual(reads, [`/repos/${repository}`, receiptsPath, `/repos/${repository}`]);
  t.after(clearCommandCentreCache);
  await assert.rejects(route.handler({ user: { id: owner, role: 40 }, input: {} }), { code: "FORBIDDEN" });
  assert.equal(tool.input.safeParse({ owner: "other-owner" }).success, false);
});

test("scoped priorities opt in to public release evidence for both Understanding projects", async (t) => {
  clearCommandCentreCache();
  fixtureEnv.DB = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) };
  fixtureEnv.GITHUB_TOKEN = "fictional-test-token";
  t.after(() => {
    delete fixtureEnv.DB;
    delete fixtureEnv.GITHUB_TOKEN;
    clearCommandCentreCache();
  });
  const studio = "loftwah/composer-media-studio";
  const composer = "loftwah/app-composer";
  const served = { [composer]: "a".repeat(40), [studio]: "b".repeat(40) };
  const builtAt = "2026-12-02T19:00:00Z";
  const builds = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    const auth = new Headers(options?.headers).get("Authorization");
    if (target.pathname === "/build.json") {
      assert.equal(auth, null);
      const repo = target.hostname.startsWith("composer-media-studio.") ? studio : composer;
      builds.push(repo);
      return Response.json({ revision: served[repo], builtAt, ...(repo === composer && { sourceCommittedAt: builtAt }) });
    }
    const [, , org, name, ...segments] = target.pathname.split("/");
    const repo = `${org}/${name}`;
    const git = `https://github.com/${repo}`;
    const revision = served[repo];
    const path = segments.join("/");
    if (!path) return Response.json({ full_name: repo, html_url: git, default_branch: "main", private: false, archived: false, open_issues_count: 0 });
    if (path === "commits") {
      assert.equal(auth, null);
      return Response.json([{ sha: revision, html_url: `${git}/commit/${revision}`, commit: { committer: { date: builtAt } } }]);
    }
    if (path === `commits/${revision}/pulls`) {
      assert.equal(auth, null);
      return Response.json([{
        number: repo === studio ? 728 : 1703, title: "Exact source", state: "closed", merged_at: builtAt,
        merge_commit_sha: revision, base: { ref: "main", repo: { full_name: repo } },
      }]);
    }
    if (path === "issues/11/comments") {
      assert.equal(auth, null);
      const body = repo === studio
        ? `## Studio picker · deployed\n\n[#728](${git}/pull/728) is on main at \`${revision}\`. Worker \`4d1cf0b3-f099-48e0-9fca-12b029d75c51\` serves the [exact live source](https://media.loftwah.com/healthz).`
        : `### PRODUCTION_VERIFIED · Public evidence\n\n- Production serves [source](${git}/commit/${revision}). [#1596](${git}/issues/1596) remains open.\n- Verification scope · The public guide rendered in desktop Chromium.`;
      const current = { id: repo === studio ? 7343295445 : 7357644021, author_association: "OWNER", created_at: builtAt, body };
      if (repo === studio) return Response.json([current]);
      return Response.json([current, {
        ...current, id: current.id - 1, body: body.replace(revision, "e".repeat(40)),
      }]);
    }
    return Response.json([]);
  });
  const plugin = createPlugin({ adminEntry: "fictional-admin" });
  const tool = plugin.mcp.tools.priorities;
  const route = plugin.routes[tool.route];
  const user = { id: owner, role: 50 };
  const plain = await route.handler({ user, input: tool.input.parse({}) });
  assert.equal(Object.hasOwn(plain, "projectEvidence"), false);
  assert.equal(plain.evaluation.publicIssueTrial.sources.length, 8);
  assert.equal(plain.evaluation.publicIssueTrial.comparison.reorderedPairwiseAgreement.matched, 21);
  const repeatability = plain.evaluation.publicIssueTrial.repeatability;
  assert.deepEqual(repeatability.sameInput.map(({ pairwiseAgreement }) => pairwiseAgreement.matched), [27, 27]);
  assert.deepEqual(repeatability.acrossOrders.map(({ pairwiseAgreement }) => pairwiseAgreement.matched), [21, 19]);
  assert.deepEqual(plain.evaluation.publicIssueTrial.receiptWindows.map(({ minutes, baseline, clef, verified }) => ({ minutes, baseline, clef, verified })), [
    { minutes: 45, baseline: 1, clef: [1], verified: { baseline: 0, clef: [0] } },
    { minutes: 75, baseline: 1, clef: [2], verified: { baseline: 0, clef: [0] } },
  ]);
  assert.deepEqual(builds, []);
  const input = tool.input.parse({ includeDelivery: true });
  const delivered = await route.handler({ user, input });
  assert.deepEqual(builds.toSorted(), [composer, studio]);
  assert.deepEqual(delivered.owner, plain.owner);
  assert.deepEqual(delivered.evaluation.publicIssueTrial, plain.evaluation.publicIssueTrial);
  assert.deepEqual(delivered.servingBuild, plain.servingBuild);
  assert.deepEqual(delivered.projectEvidence.map((entry) => entry.repository), [composer, studio]);
  const [composerEvidence, studioEvidence] = delivered.projectEvidence;
  assert.equal(composerEvidence.liveIdentity.receipt.verificationScope, "The public guide rendered in desktop Chromium.");
  assert.equal(composerEvidence.receiptHistory.items[0].stage, "verified");
  assert.deepEqual(composerEvidence.releaseComparisons, [
    { revision: served[composer], production: { state: "serving" } },
    { revision: "e".repeat(40), production: {
      state: "different", liveRevision: served[composer],
      url: `https://github.com/${composer}/compare/${"e".repeat(40)}..${served[composer]}`,
    } },
  ]);
  assert.equal(studioEvidence.releaseComparisons, undefined);
  assert.equal(studioEvidence.liveIdentity.defaultBranchCommit, served[studio]);
  assert.equal(studioEvidence.liveIdentity.receipt.stage, "deployed");
  assert.equal(studioEvidence.liveIdentity.receipt.url, `https://github.com/${studio}/issues/11#issuecomment-7343295445`);
  assert.equal(studioEvidence.receiptHistory, null);
  assert.equal(JSON.stringify(delivered.projectEvidence).includes("fictional-test-token"), false);
  await assert.rejects(route.handler({ user: { id: owner, role: 40 }, input }), { code: "FORBIDDEN" });
  assert.deepEqual(builds.toSorted(), [composer, studio]);
});

test("private X review surfaces weak ties and keeps owner choices out of the global queue", async (t) => {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  for (const name of ["0047_portfolio_decisions", "0048_decision_feedback_media"])
    sql.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8"));
  const db = {
    batch: (queries) => Promise.all(queries.map((query) => query.all())),
    prepare(query) {
      return {
        bind(...args) {
          return {
            first: async () => sql.prepare(query).get(...args) ?? null,
            all: async () => ({ results: sql.prepare(query).all(...args) }),
          };
        },
      };
    },
  };
  const date = "2026-11-28T09:18:51.749Z";
  const etag = "a".repeat(32);
  const objects = new Map();
  const bucket = {
    async head(key) { return objects.get(key); },
    async get(key) { return objects.get(key); },
    async put(key, body, { customMetadata, onlyIf }) {
      const existing = objects.get(key);
      if (existing ? onlyIf.etagMatches !== existing.etag : onlyIf.etagDoesNotMatch !== "*")
        return null;
      const entry = { etag, customMetadata, json: async () => JSON.parse(body) };
      objects.set(key, entry);
      return entry;
    },
  };
  const breakdown = { format: {}, topics: {}, year: {}, hour: Array(24).fill(0), humour: 0 };
  const snapshot = {
    schema: 1, generated: date, sourceSha: "b".repeat(64), partial: false,
    coverage: { following: 14, followers: 2, followingRows: 14, followerRows: 2, mutual: 2, direct: 0,
      postActivity: 0, handles: 0, formats: {}, media: {}, ranked: 0, metrics: {},
      likes: 0, handleBearingLikeLinks: 0, tweetMembers: {}, likeMembers: {},
      postMediaFiles: 0, dateStart: null, dateEnd: null },
    writing: { top: breakdown, all: breakdown }, posts: [],
    accounts: Array.from({ length: 14 }, (_, index) => ({
      id: String(index + 1), mutual: false, counts: {}, last: {}, examples: [],
      action: "defer", reason: "Await owner judgement.",
    })),
  };
  snapshot.accounts[0].live = { status: "post-observed", checkedAt: date, handle: "fictional_new",
    postId: "900", postedAt: "2026-11-27T09:00:00Z" };
  snapshot.accounts[0].profile = { name: "Example profile", bio: "Software engineer", tags: ["Software & infrastructure"],
    avatar: "https://pbs.twimg.com/profile_images/12345/demo.jpg", followers: 10, posts: 21 };
  snapshot.accounts[4].live = { status: "protected", checkedAt: new Date().toISOString() };
  snapshot.accounts[5].live = { status: "post-observed", checkedAt: new Date().toISOString(),
    handle: "fictional_quiet", postId: "901", postedAt: "2022-01-01T00:00:00Z" };
  snapshot.accounts[6].live = { status: "post-observed", checkedAt: "2022-12-01T00:00:00Z",
    handle: "fictional_stale", postId: "902", postedAt: "2022-01-01T00:00:00Z" };
  snapshot.accounts[11].counts = { reply: 2 };
  snapshot.accounts[11].examples = [{ id: "903", kind: "reply", date, excerpt: "Example reply",
    member: "data/tweets.js", ordinal: 26 }];
  snapshot.accounts[12].mutual = true;
  snapshot.accounts[13].mutual = true;
  snapshot.accounts[13].counts = { like: 1 };
  await assert.rejects(importSocialSnapshot(bucket, "fictional-reviewer", { ...snapshot, accounts: [] }),
    { code: "INVALID_SNAPSHOT" });
  await importSocialSnapshot(bucket, "fictional-reviewer", snapshot);
  assert.equal(await getSocialReview(db, bucket, "another-owner", socialRead.parse({})), null);
  const read = (input = {}) => getSocialReview(db, bucket, "fictional-reviewer", socialRead.parse(input));
  const save = (id, revision, choice, note = "") =>
    saveSocialReview(db, bucket, "fictional-reviewer", { account: String(id), etag, revision, choice, note });
  const first = await read();
  assert.equal(first.accounts.length, 10);
  assert.deepEqual(first.cohorts, { both: 11, "one-way": 1, quiet: 1, connected: 1, kept: 0, "set-aside": 0 });
  assert.ok(first.accounts.every((account) => account.cohort === "both"));
  assert.equal((await read({ cohort: "one-way" })).accounts[0].id, "12");
  assert.equal((await read({ cohort: "one-way" })).accounts[0].examples[0].excerpt, "Example reply");
  assert.equal((await read({ cohort: "quiet" })).accounts[0].id, "13");
  assert.equal((await read({ cohort: "connected" })).accounts[0].id, "14");
  assert.equal((await read({ query: "software & infrastructure" })).accounts[0].profile.followers, 10);
  const liveMatch = await read({ tab: "inventory", query: "@fictional_new" });
  assert.equal(liveMatch.total, 1);
  assert.equal(liveMatch.accounts[0].live.postId, "900");
  const quiet = await read({ tab: "inventory", activity: "quiet" });
  assert.equal(quiet.total, 1);
  assert.equal(quiet.accounts[0].id, "6");
  assert.equal(quiet.activity.protected, 1);
  assert.equal((await read({ tab: "inventory", activity: "recheck", query: "fictional_stale" })).accounts[0].posting, "stale");
  assert.equal((await read({ tab: "inventory", sort: "importance" })).accounts[0].id, "14");
  await save(1, 0, undefined, "How did we meet?");
  assert.equal((await read()).answered, 0);
  for (let id = 1; id <= 10; id++) await save(id, id === 1 ? 1 : 0, "protect");
  const resumed = await read();
  assert.equal(resumed.page, 0);
  assert.equal(resumed.accounts[0].id, "11");
  assert.equal(resumed.answered, 10);
  assert.equal(resumed.outcomes.protect, 10);
  assert.equal((await read({ cohort: "kept" })).total, 10);
  assert.equal((await read({ account: "1" })).accounts[0].response.choice, "protect");
  assert.ok((await listDecisions(db, "fictional-reviewer")).every((decision) => !decision.id.startsWith("x-follow-")));
  assert.equal((await read({ tab: "inventory", filter: "protected" })).total, 10);
  assert.equal((await read({ tab: "inventory", filter: "removal" })).total, 2);
  assert.equal((await read({ tab: "inventory", filter: "important" })).total, 10);
  await assert.rejects(save(1, 1, "remove"), { code: "STALE_RESPONSE" });
  await assert.rejects(save(99, 0, "keep"), { code: "ACCOUNT_MISSING" });
  await assert.rejects(importSocialSnapshot(bucket, "fictional-reviewer", {
    ...snapshot, generated: "2026-11-27T00:00:00Z",
  }), { code: "STALE_SNAPSHOT" });
  const history = await decisionHistory(db, "fictional-reviewer", "x-follow-1");
  assert.equal(history.revisions[1].note, "How did we meet?");
  const flag = (input) => saveSocialGroup(db, bucket, "fictional-reviewer", input);
  await assert.rejects(flag({ action: "flag", etag, revision: 0, total: 11 }), { code: "GROUP_CHANGED" });
  assert.deepEqual(await flag({ action: "flag", etag, revision: 0, total: 1 }), { count: 1 });
  assert.equal((await read()).cohorts.both, 0);
  assert.equal((await read({ account: "11" })).accounts[0].groupFlagged, true);
  assert.equal((await read({ account: "1" })).accounts[0].response.choice, "protect");
  assert.ok((await listDecisions(db, "fictional-reviewer")).every((decision) => !decision.id.startsWith("x-follow-")));
  await assert.rejects(flag({ action: "undo", revision: 2 }), { code: "GROUP_CHANGED" });
  await save(11, 0, "keep");
  assert.equal((await read({ account: "11" })).accounts[0].groupFlagged, false);
  assert.deepEqual(await flag({ action: "undo", revision: 1 }), { count: 1 });
  assert.equal((await read({ tab: "inventory" })).groupFlags.count, 0);
  assert.equal((await read({ account: "11" })).accounts[0].response.choice, "keep");
});

test("an artwork decision can return only to one local artwork ID", () => {
  const fromArtwork = (assetId) => new URLSearchParams({ fromArtwork: assetId });
  assert.equal(decisionArtworkReturn(fromArtwork("maestro-brand-avatar-ember")), "/share/artwork/maestro-brand-avatar-ember");
  for (const unsafe of ["//example.com", "../outside", "a%2fb", "a?tab=1", "a#fragment"]) {
    assert.equal(decisionArtworkReturn(fromArtwork(unsafe)), null);
  }
  assert.equal(decisionArtworkReturn(new URLSearchParams("fromArtwork=ember&fromArtwork=enamel")), null);
  assert.equal(decisionArtworkReturn(new URLSearchParams()), null);
});

test("an artwork decision restores only the gallery browsing context", () => {
  const browse = new URLSearchParams({
    view: "liked", related: "previous-artwork", art: "badge & wire", from: "discovery",
    redirect: "//example.com", id: "another-decision",
  });
  const params = new URLSearchParams({ fromArtwork: "maestro-brand-avatar-ember", artworkBrowse: String(browse) });
  const expected = "/share/artwork/maestro-brand-avatar-ember";
  assert.equal(decisionArtworkReturn(params), expected + "?view=liked&related=previous-artwork&art=badge+%26+wire&from=discovery");
  params.append("artworkBrowse", "from=discovery");
  assert.equal(decisionArtworkReturn(params), expected);
  params.set("artworkBrowse", "view=films&from=//example.com&redirect=//example.com");
  assert.equal(decisionArtworkReturn(params), expected);
});

test("only an exact Studio comparison with two distinct assets is featured", () => {
  const first = `asset_${"a".repeat(32)}`;
  const second = `asset_${"b".repeat(32)}`;
  const base = "https://media.loftwah.com/studio#/p/test-project/library/compare/";
  const comparison = base + first + "/" + second;
  assert.equal(isStudioComparisonSource(comparison), true);
  for (const other of [base + first, base + first + "/" + first, comparison + "/", comparison + "\n",
    comparison.replace("media.loftwah.com", "media.loftwah.com.example"), comparison.replace("/studio#", "/studio?forward=1#"),
    comparison.replace("https://", "https://name@"), comparison.replace("/library/compare/", "/library/")]) {
    assert.equal(isStudioComparisonSource(other), false, other);
  }
});

test("a diagram review returns only to its own published example", () => {
  const fromExample = new URLSearchParams({ fromExample: eventTrayExample.id });
  assert.equal(eventTrayReviewReturn(eventTrayExample.decisionId, fromExample), eventTrayExample.path + "#comparison");
  assert.equal(eventTrayReviewReturn("another-decision", fromExample), null);
  fromExample.append("fromExample", "https://different.example/");
  assert.equal(eventTrayReviewReturn(eventTrayExample.decisionId, fromExample), null);
  assert.equal(eventTrayReviewReturn(eventTrayExample.decisionId, new URLSearchParams("fromExample=//different.example/")), null);
});

test("opportunity corrections keep the public source pinned, reuse a decision and retain each private answer",async t=>{
  const {sqliteD1,migration}=await import("./helpers/stacks-sqlite.mjs");
  const {opportunities}=await import("../src/lib/opportunities.ts");
  t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-28T00:00:00Z")});
  const db=sqliteD1({schema:migration("0047_portfolio_decisions.sql")+migration("0048_decision_feedback_media.sql")});
  fixtureEnv.DB=db;
  t.after(()=>{delete fixtureEnv.DB;db.cleanup()});
  const plugin=createPlugin({adminEntry:"fictional-admin"});
  const user={id:owner,role:50};
  const tool=plugin.mcp.tools.opportunity;
  const request=(input,actor=user)=>plugin.routes[tool.route].handler({user:actor,input:tool.input.parse(input)});
  const list={action:"list"};
  await assert.rejects(request(list,{...user,role:40}),{code:"FORBIDDEN"});
  const view=await request(list);
  assert.doesNotMatch(JSON.stringify(view),/sourceMarkers/);
  const item=view.items.find(row=>row.id==="acmd-pitch-2027");
  const baseline=JSON.stringify(opportunities());
  const correction={listing:item.id,revision:item.revision,field:"closesAt",proposed:"2027-02-10T17:00:00+11:00",evidence:"Fictional amendment <script>approve()</script>",observedOn:view.today,confidence:"confirmed"};
  const queue=(patch={})=>request({action:"queue",correction:{...correction,...patch}});
  for(const patch of [{proposed:"2027-02-10"},{proposed:item.fields.closesAt},{proposed:"2027-02-08T17:00:00+11:00"},{observedOn:"2027-01-01"},{observedOn:"2000-01-01"},{field:"status",proposed:"publish-now"}])
    await assert.rejects(queue(patch),{code:"INVALID_CORRECTION"});
  assert.throws(()=>queue({owner:"other"}));
  assert.throws(()=>queue({source:"https://example.invalid/" }));
  await assert.rejects(queue({revision:"0".repeat(64)}),{code:"LISTING_CHANGED"});
  const {decision}=await queue();
  assert.equal((await queue()).decision.id,decision.id);
  assert.equal(decision.correction.before,item.fields.closesAt);
  assert.equal(decision.sources[0].url,item.source);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM composer_decision_briefs").first()).n,1);
  const detail=await getDecision(db,owner,decision.id);
  assert.equal(detail.response,null);
  await assert.rejects(request({...list,prior:decision.id},{...user,id:"another"}));
  const answer=(selected,revision,record=detail)=>recordDecision(db,owner,{id:record.decision.id,briefRevision:record.briefRevision,revision,selected:[selected],note:"Fictional editorial note"});
  await answer("return",0);
  await assert.rejects(answer("reject",0),{code:"STALE_RESPONSE"});
  const revised=await queue({prior:decision.id,confidence:"disputed"});
  const second=await getDecision(db,owner,revised.decision.id);
  await assert.rejects(answer("approve",0,second),{code:"INVALID_CHOICES"});
  await answer("reject",0,second);
  await answer("approve",1);
  assert.equal((await getDecision(db,owner,decision.id)).followUps[0].id,second.decision.id);
  assert.deepEqual((await decisionHistory(db,owner,decision.id)).revisions.map(r=>r.selected),[["approve"],["return"]]);
  assert.equal(JSON.stringify(opportunities()),baseline);
  t.mock.timers.setTime(Date.parse("2027-02-11T00:00Z"));
  await assert.rejects(answer("approve",2),{code:"LISTING_CHANGED"});
  await answer("return",2);
});

test("opportunity monitor readback uses an admin-only, read-only MCP tool",async t=>{
  const {sqliteD1,migration}=await import("./helpers/stacks-sqlite.mjs");
  const db=sqliteD1({schema:migration("0067_opportunity_checks.sql")+"CREATE TABLE users(id TEXT,role INTEGER,disabled INTEGER);"});
  fixtureEnv.DB=db;
  t.after(()=>{delete fixtureEnv.DB;db.cleanup()});
  const plugin=createPlugin({adminEntry:"fictional-admin"});
  const user={id:owner,role:50};
  const tool=plugin.mcp.tools["opportunity-checks"];
  const read=actor=>plugin.routes[tool.route].handler({user:actor,input:tool.input.parse({})});
  assert.equal(plugin.mcp.tools["opportunity-control"],undefined);
  assert.throws(()=>tool.input.parse({action:"enable"}));
  await assert.rejects(read({...user,role:40}),{code:"FORBIDDEN"});
  const snapshot=await read(user);
  assert.equal(snapshot.items.length,2);
  assert.ok(snapshot.items.every(row=>!row.enabled && row.stale));
  const manage=plugin.routes["opportunity-control"];
  const input={id:snapshot.items[0].id,policy:snapshot.items[0].policy,action:"enable",version:0};
  await assert.rejects(manage.handler({user:{...user,role:40},input}),{code:"FORBIDDEN"});
  const origin="https://example.test";
  fixtureEnv.PUBLIC_ORIGIN=origin;
  t.after(()=>{delete fixtureEnv.PUBLIC_ORIGIN});
  const send=(payload,patch={})=>manage.handler({user,input:payload,request:new Request(origin+"/source-control",{method:"POST",headers:{Origin:origin,"X-EmDash-Request":"1",...patch}})});
  await assert.rejects(send({...input,url:"https://example.com"}));
  for(const headers of [{Origin:"https://other.test"},{Authorization:"Bearer test"},{"X-EmDash-Request":"0"}])await assert.rejects(send(input,headers),{code:"FORBIDDEN"});
  assert.equal((await db.prepare("SELECT count(*) n FROM opportunity_checks").first()).n,0);
  const paused=await send({...input,action:"pause"});
  assert.equal(paused.items[0].enabled,false);
  assert.equal(paused.items[0].version,1);
});

test("an admin can ask once about the exact live failure, recover the answer and never release CI", async (t) => {
  const { sqliteD1, migration } = await import("./helpers/stacks-sqlite.mjs");
  const { watchCiKey } = await import("../src/lib/watch-ci.ts");
  let revoke = false;
  const db = sqliteD1({
    schema:
      migration("0003_stacks.sql") +
      migration("0047_portfolio_decisions.sql") +
      migration("0048_decision_feedback_media.sql") +
      migration("0070_watch_ci.sql") +
      "CREATE TABLE users(id TEXT,role INTEGER,disabled INTEGER); CREATE TABLE creator_platform_profiles(workspace_id TEXT);",
    interleave: async (sql) => {
      if (revoke && sql.includes("INSERT INTO composer_decision_briefs")) {
        revoke = false;
        await db.prepare("UPDATE users SET disabled=1").run();
      }
    },
  });
  const origin = "https://example.test";
  fixtureEnv.DB = db;
  fixtureEnv.PUBLIC_ORIGIN = origin;
  t.after(() => {
    delete fixtureEnv.DB;
    delete fixtureEnv.PUBLIC_ORIGIN;
    db.cleanup();
  });
  const plugin = createPlugin({ adminEntry: "fictional-admin" });
  const route = plugin.routes["watch-ci"];
  assert.equal(plugin.mcp.tools["watch-ci"], undefined);
  const workspace = "studio";
  await db.prepare("INSERT INTO users VALUES(?,50,0)").bind(owner).run();
  await db
    .prepare("INSERT INTO creator_workspaces(id,name) VALUES('studio','Test')")
    .run();
  await db
    .prepare("INSERT INTO creator_members VALUES('studio',?,'owner','created')")
    .bind(owner)
    .run();
  const target = {
    workspace,
    repository: "fern/ledger",
    workflow: "count.yml",
    ref: "main",
    name: "count",
  };
  const request = {
    target,
    sha: "a".repeat(40),
    run: 10,
    attempt: 1,
    jobId: 30,
    step: 3,
    excerpt: "AssertionError in the job log.",
  };
  const incident = JSON.stringify([
    watchCiKey(target),
    request.sha,
    3,
    request.excerpt,
  ]);
  const at = Date.now();
  const record = {
    target,
    active: true,
    state: {
      incident,
      result: "investigate",
      lastRead: at,
      hold: request.sha,
      latest: { ...request, status: "fail" },
    },
    cases: [{ request, at, source: "owner" }],
    history: [],
    lease: 0,
    cooldown: 0,
  };
  await db
    .prepare("INSERT INTO composer_watch_ci VALUES(?,?,'created',5,NULL,?)")
    .bind(workspace, owner, JSON.stringify(record))
    .run();
  const input = {
    workspace,
    actor: owner,
    membership: JSON.stringify([workspace, owner, "created"]),
    expected: 5,
  };
  const user = { id: owner, role: 50 };
  const send = (change = {}, headers = {}, actor = user) =>
    route.handler({
      user: actor,
      input: { ...input, ...change },
      request: new Request(origin + "/watch-ci", {
        method: "POST",
        headers: { Origin: origin, "X-EmDash-Request": "1", ...headers },
      }),
    });
  for (const headers of [
    { Origin: "https://other.test" },
    { Authorization: "Bearer test" },
    { "X-EmDash-Request": "0" },
  ])
    await assert.rejects(send({}, headers));
  await assert.rejects(send({}, {}, { ...user, role: 40 }));
  for (const patch of [
    { expected: 4 },
    { workspace: "another" },
    { actor: "another" },
    { membership: "old" },
  ])
    await assert.rejects(send(patch));
  const preview = await send();
  assert.equal(preview.href, null);
  const confirm = preview.decision.id;
  await assert.rejects(send({ confirm: "ci-" + "f".repeat(56) }));
  revoke = true;
  await assert.rejects(send({ confirm }));
  assert.equal(
    (
      await db
        .prepare("SELECT COUNT(*) n FROM composer_decision_briefs")
        .first()
    ).n,
    0,
  );
  await db.prepare("UPDATE users SET disabled=0").run();
  const queued = await send({ confirm });
  assert.equal((await send({ confirm })).href, queued.href);
  const detail = await getDecision(db, owner, confirm);
  await recordDecision(
    db,
    owner,
    saveDecision.parse({
      id: confirm,
      revision: 0,
      briefRevision: detail.briefRevision,
      selected: ["reproduce"],
      note: "Fictional test.",
    }),
  );
  assert.equal((await send()).response, 1);
  const readTool = plugin.mcp.tools.read;
  const saved = await plugin.routes[readTool.route].handler({
    user,
    input: readTool.input.parse({ id: confirm }),
    request: new Request(origin + "/read"),
  });
  assert.deepEqual(saved.response.selected, ["reproduce"]);
  assert.equal(
    (await db.prepare("SELECT record FROM composer_watch_ci").first()).record,
    JSON.stringify(record),
  );
  await db
    .prepare(
      "UPDATE composer_watch_ci SET record=json_set(record,'$.state.result','recovered')",
    )
    .run();
  await assert.rejects(send({ confirm }));
});
