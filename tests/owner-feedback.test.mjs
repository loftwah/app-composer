import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { feedbackMutation, researchDecisionLink, researchFinding } from "../src/lib/owner-feedback-contract.ts";
import { adminDecisions, decisionResponseUrl } from "../src/lib/portfolio-decision-contract.ts";
import { clearCommandCentreCache } from "../src/lib/command-centre.ts";
import { acknowledgeInboxReview, compareSavedInboxReview, listSavedInboxReviews, readSavedInboxReview, saveInboxReview } from "../src/lib/inbox-weekly-review.ts";
import { nextWeeklyInboxReview, readInboxReviewSchedule, runScheduledInboxReviews, updateInboxReviewSchedule } from "../src/lib/inbox-review-schedule.ts";
import { appendFeedback, decisionAgentOutcomes, listInboxReview, listThreads, readThread, saveOwnerFeedback, saveResearchFinding } from "../src/lib/owner-feedback.ts";
import {
  addObserverFinding, observerScope, postFeedbackFinding,
  readFeedbackEvidence, readObserverThreads, resolveFeedbackObserver,
} from "../src/lib/owner-feedback-observer.ts";

function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(readFileSync(new URL("../migrations/0050_owner_feedback.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("../migrations/0052_inbox_weekly_reviews.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("../migrations/0053_inbox_review_schedule.sql", import.meta.url), "utf8"));
  sql.exec("CREATE TABLE users (id TEXT PRIMARY KEY, role INTEGER NOT NULL, disabled INTEGER NOT NULL)");
  sql.exec("CREATE TABLE _emdash_api_tokens (id TEXT, user_id TEXT, token_hash TEXT, name TEXT, scopes TEXT, expires_at TEXT)");
  const db = { async batch(statements) {
    sql.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map((statement) => ({ results: statement.execute() }));
      sql.exec("COMMIT");
      return results;
    } catch (error) {
      sql.exec("ROLLBACK");
      throw error;
    }
  }, prepare(query) {
    const statement = sql.prepare(query);
    return { bind(...values) {
      return {
        execute: () => statement.all(...values),
        run: async () => statement.run(...values),
        first: async () => statement.get(...values),
        all: async () => ({ results: statement.all(...values) }),
      };
    } };
  } };
  const target = { type: "film", id: "keep-a-copy", startMs: 12900,
    endMs: 17900, revision: "a".repeat(64) };
  const context = { build: "b".repeat(40), url: "https://composer.loftwah.com/share/who-keeps-the-map#trailer",
    environment: "local", project: "Composer", title: "Keep a Copy" };
  const resolve = async (target) => {
    if (target.revision !== "a".repeat(64)) throw new Error("stale target");
    return context;
  };
  const input = { action: "open", requestId: crypto.randomUUID(), incident: true,
    kind: "problem", note: "  Keep the opening.\nRevisit the insert.  ", target };
  const save = (value, owner = "admin") => saveOwnerFeedback(db, owner, feedbackMutation.parse(value), resolve);
  const update = (action, revision, note) => ({ action, revision, note,
    requestId: crypto.randomUUID(), threadId: input.requestId });
  return { db, sql, input, save, update };
}

test("exact source and owner text survive retries and a scoped, searchable read", async (t) => {
  const { db, input, save, update } = fixture(t);
  input.annotation = "Right edge of the closing card";
  const first = await save(input);
  assert.equal(first.context.annotation, input.annotation);
  assert.deepEqual(first.context.target, input.target);
  assert.equal(first.events[0].note, input.note);
  assert.equal(first.events[0].isOwner, true);
  assert.equal((await save(input)).events.length, 1);
  await assert.rejects(save({ ...input, note: "Different report" }), { status: 409 });
  await assert.rejects(save({ ...input, requestId: crypto.randomUUID(),
    target: { ...input.target, revision: "c".repeat(64) } }), /stale target/);
  const reply = update("reply", 1, "Keep the sound");
  await save(reply);
  await assert.rejects(save(update("reply", 1, "A stale edit")), { status: 409 });
  assert.equal((await save(reply)).events.length, 2);
  assert.equal((await listThreads(db, "admin", "film:keep-a-copy", "keep the sound")).length, 1);
  assert.equal(await readThread(db, "other-admin", first.id), null);
  await assert.rejects(save(update("reply", 2, "wrong owner"), "other-admin"), { status: 404 });
});

test("project evidence requests save the observed project and revision to the private Inbox", async (t) => {
  const { db, sql, input } = fixture(t);
  const fixtureRuntime = "data:text/javascript,export const env={};";
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "cloudflare:workers") return { url: fixtureRuntime, shortCircuit: true };
      if (specifier === "../lib/share-catalogue-asset.ts" || specifier === "./share-catalogue-asset.ts") {
        return {
          url: "data:text/javascript,export const publicShareArtwork=()=>({status:404});export const artworkRevision=()=>'';export const sha256Bytes=()=>'';",
          shortCircuit: true,
        };
      }
      return next(specifier, specifier.endsWith(".json") ? { ...context, importAttributes: { type: "json" } } : context);
    },
    load(url, context, next) {
      return next(url, url.endsWith(".json") ? { ...context, importAttributes: { type: "json" } } : context);
    },
  });
  const { env } = await import(fixtureRuntime);
  env.DB = db;
  const { GET, POST } = await import("../src/routes/owner-feedback.ts").finally(() => hooks.deregister());
  const source = "a".repeat(40);
  let live = source;
  const fetcher = t.mock.method(globalThis, "fetch", async (url, { redirect }) => {
    if (new URL(url).hostname === "api.github.com") return new Response(null, { status: 503 });
    assert.equal(url, "https://composer-media-studio.loftwah.workers.dev/build.json");
    assert.equal(redirect, "manual");
    return Response.json({ commit: live });
  });
  const project = { type: "project", id: "loftwah/composer-media-studio", revision: source };
  const payload = { ...input, target: project, incident: false, kind: "question", note: "Please verify the Studio consent path." };
  const endpoint = new URL("https://composer.loftwah.com/_emdash/api/owner-feedback");
  const post = (body, role = 50, headers = {}) => POST({
    request: new Request(endpoint, { method: "POST", headers: {
      Origin: endpoint.origin, "Content-Type": "application/json", ...headers,
    }, body: JSON.stringify(body) }),
    url: endpoint,
    locals: { user: { id: "admin", role } },
  });

  assert.equal((await post(payload, 30)).status, 403);
  assert.equal((await post(payload, 50, { Authorization: "Bearer fixture-token" })).status, 403);
  assert.equal((await post({ ...payload, target: { ...project, id: "other/project" } })).status, 400);
  assert.equal(fetcher.mock.callCount(), 0);
  const first = await post(payload);
  assert.equal(first.status, 200);
  const { thread } = await first.json();
  assert.deepEqual(thread.context.target, project);
  assert.equal(thread.context.project, "Composer Media Studio");
  assert.equal(thread.context.url, "https://github.com/loftwah/composer-media-studio/commit/" + source);
  assert.equal((await readThread(db, "admin", thread.id)).events[0].note, payload.note);
  assert.equal(await readThread(db, "other-admin", thread.id), null);
  assert.equal(await readThread(db, "admin", thread.id, "feedback"), null);
  assert.deepEqual(await listThreads(db, "admin", "project:" + project.id, "", "feedback"), []);
  assert.equal((await listThreads(db, "admin", "project:" + project.id)).length, 1);
  live = "b".repeat(40);
  assert.equal((await (await post(payload)).json()).thread.events.length, 1);
  const stale = await post({ ...payload, requestId: crypto.randomUUID() });
  assert.equal(stale.status, 409);
  assert.equal(stale.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual((await stale.json()).currentProjectTarget, { ...project, revision: live });
  assert.equal((await listThreads(db, "admin", "project:" + project.id)).length, 1);
  assert.equal(fetcher.mock.callCount(), 2);

  const projectUrl = new URL(endpoint);
  projectUrl.search = new URLSearchParams({ kind: "project-requests", project: project.id }).toString();
  const projectList = (url = projectUrl, id = "admin", role = 50, headers = {}) =>
    GET({ request: new Request(url, { headers }), url, locals: { user: { id, role } } });
  const selected = (await (await projectList()).json()).items;
  assert.deepEqual(selected.map(({ id, source: savedSource, summary, state }) => ({ id, savedSource, summary, state })),
    [{ id: thread.id, savedSource: source, summary: payload.note, state: "open" }]);
  assert.equal((await projectList()).headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual((await (await projectList(projectUrl, "other-admin")).json()).items, []);
  assert.equal((await projectList(projectUrl, "admin", 40)).status, 403);
  assert.equal((await projectList(projectUrl, "admin", 50, { Authorization: "Bearer fixture-token" })).status, 403);
  assert.equal((await projectList(new URL(projectUrl + "&project=loftwah%2Fapp-composer"))).status, 400);
  const composerUrl = new URL(projectUrl);
  composerUrl.searchParams.set("project", "loftwah/app-composer");
  assert.deepEqual((await (await projectList(composerUrl)).json()).items, []);
  assert.equal(fetcher.mock.callCount(), 2, "history is independent of live provider reads");

  const productionUrl = new URL(endpoint);
  productionUrl.search = new URLSearchParams({ kind: "project-production", thread: thread.id }).toString();
  assert.equal((await projectList(productionUrl, "other-admin")).status, 404);
  assert.equal((await projectList(productionUrl, "admin", 40)).status, 403);
  assert.equal((await projectList(productionUrl, "admin", 50, { Authorization: "Bearer fixture-token" })).status, 403);
  assert.equal((await projectList(new URL(productionUrl + "&thread=" + thread.id))).status, 400);
  assert.equal(fetcher.mock.callCount(), 2, "unauthorised or ambiguous requests make no provider read");
  const comparisonResponse = await projectList(productionUrl);
  assert.equal(comparisonResponse.headers.get("Cache-Control"), "private, no-store");
  const { production: compared } = await comparisonResponse.json();
  assert.deepEqual(compared, {
    state: "different", liveRevision: live, checkedAt: compared.checkedAt,
    url: `https://github.com/${project.id}/compare/${source}..${live}`,
  });
  assert.ok(Number.isFinite(Date.parse(compared.checkedAt)));
  live = source;
  assert.equal((await (await projectList(productionUrl)).json()).production.state, "serving");
  live = null;
  assert.deepEqual(await (await projectList(productionUrl)).json(), { production: { state: "unknown" } });
  assert.equal(fetcher.mock.callCount(), 5, "each explicit check reads only the saved project's build");
  assert.equal((await readThread(db, "admin", thread.id)).events.length, 1);

  const weeklyUrl = new URL(endpoint);
  weeklyUrl.searchParams.set("kind", "weekly-threads");
  const weekly = async (id = "admin") => {
    const response = await GET({ request: new Request(weeklyUrl), url: weeklyUrl, locals: { user: { id, role: 50 } } });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual((await weekly()).projectRequests.items.map(({ id, revision }) => ({ id, revision })),
    [{ id: thread.id, revision: 1 }]);
  assert.deepEqual((await weekly("other-admin")).projectRequests.items, []);
  const savedReview = await saveInboxReview(db, "admin", crypto.randomUUID(), "e".repeat(40));
  assert.equal(savedReview.snapshot.projectRequests.items[0].revision, 1);
  const compareUrl = new URL(endpoint);
  compareUrl.searchParams.set("kind", "weekly-comparison");
  compareUrl.searchParams.set("review", savedReview.id);
  const changes = id => GET({ request: new Request(compareUrl), url: compareUrl, locals: { user: { id, role: 50 } } });
  assert.deepEqual(await (await changes("admin")).json(), { comparison: null });
  assert.equal((await changes("other-admin")).status, 404);
  const attempt = { action: "attempt", requestId: crypto.randomUUID(), threadId: thread.id, revision: 1,
    note: "The scope is recorded.", evidence: ["https://example.test/studio-scope"] };
  assert.equal((await post(attempt)).status, 200);
  assert.deepEqual((await weekly()).projectRequests.items, []);
  assert.equal((await weekly()).review.items[0].id, thread.id);
  assert.equal((await (await projectList()).json()).items[0].state, "review");
  const resolve = { action: "resolve-evidence", requestId: crypto.randomUUID(), threadId: thread.id,
    revision: 2, note: "The scope explains which checks remain open." };
  assert.equal((await (await post(resolve)).json()).thread.state, "closed");
  assert.deepEqual((await weekly()).review.items, []);
  assert.deepEqual((await weekly()).projectRequests.items, []);
  assert.equal((await (await post(resolve)).json()).thread.events.length, 3);
  assert.equal((await (await projectList()).json()).items[0].state, "resolved");
  assert.doesNotMatch(JSON.stringify(await (await projectList()).json()), /The scope explains which checks remain open/);
  assert.equal((await post({ ...resolve, requestId: crypto.randomUUID(), revision: 3 })).status, 409);
  const datedReview = async (savedAt) => {
    const review = await saveInboxReview(db, "admin", crypto.randomUUID(), "e".repeat(40));
    sql.prepare("UPDATE composer_inbox_weekly_reviews SET saved_at=? WHERE id=?").run(savedAt, review.id);
    return review.id;
  };
  // The first Inbox sample was saved after the resolution was recorded.
  const earlierTime = "2026-10-02T13:00:00.000Z";
  const resolvedAt = "2026-10-02T12:00:00.000Z";
  const resolutionReviewTime = "2026-10-03T12:00:00.000Z";
  sql.prepare("UPDATE composer_inbox_weekly_reviews SET saved_at=? WHERE id=?").run(earlierTime, savedReview.id);
  sql.prepare("UPDATE composer_owner_feedback SET created_at=? WHERE revision=3 AND thread_id=?").run(resolvedAt, thread.id);
  const resolutionReview = await datedReview(resolutionReviewTime);
  compareUrl.searchParams.set("review", resolutionReview);
  const { comparison: resolution } = await (await changes("admin")).json();
  assert.equal(resolution.previous.id, savedReview.id);
  assert.deepEqual(resolution.projectRequestChanges.items.map(({ id, revision, change, updatedAt }) =>
    ({ id, revision, change, updatedAt })), [{ id: thread.id, revision: 3, change: "resolve-evidence", updatedAt: resolvedAt }]);
  assert.doesNotMatch(JSON.stringify(resolution), /The scope explains which checks remain open/);
  assert.equal((await changes("other-admin")).status, 404);
  const reopen = { ...resolve, action: "reopen-evidence", requestId: crypto.randomUUID(), revision: 3 };
  assert.equal((await (await post(reopen)).json()).thread.state, "open");
  assert.equal((await weekly()).projectRequests.items[0].revision, 4);
  assert.equal((await (await projectList()).json()).items[0].state, "open");
  assert.equal((await readSavedInboxReview(db, "admin", savedReview.id)).snapshot.projectRequests.items[0].revision, 1);
  const reopenedAt = "2026-10-04T12:00:00.000Z";
  sql.prepare("UPDATE composer_owner_feedback SET created_at=? WHERE revision=4 AND thread_id=?").run(reopenedAt, thread.id);
  compareUrl.searchParams.set("review", await datedReview("2026-10-05T12:00:00.000Z"));
  const { comparison: reopening } = await (await changes("admin")).json();
  assert.equal(reopening.previous.id, resolutionReview);
  assert.deepEqual(reopening.projectRequestChanges.items.map(({ id, revision, change, updatedAt }) =>
    ({ id, revision, change, updatedAt })), [{ id: thread.id, revision: 4, change: "reopen-evidence", updatedAt: reopenedAt }]);
  compareUrl.searchParams.set("review", resolutionReview);
  assert.deepEqual((await (await changes("admin")).json()).comparison, resolution);
});

test("the weekly schedule keeps Sunday 7 pm Melbourne over both DST changes", () => {
  assert.equal(nextWeeklyInboxReview(new Date("2027-04-03T12:00:00Z")), "2027-04-04T09:00:00.000Z");
  assert.equal(nextWeeklyInboxReview(new Date("2027-10-02T12:00:00Z")), "2027-10-03T08:00:00.000Z");
  assert.equal(nextWeeklyInboxReview(new Date("2026-12-06T08:00:00Z")), "2026-12-13T08:00:00.000Z");
});

test("the existing weekly tick saves one review, bounds retries and rechecks admin scope", async (t) => {
  const { db, sql, input, save } = fixture(t);
  t.after(clearCommandCentreCache);
  sql.prepare("INSERT INTO users VALUES (?,50,0)").run("admin");
  sql.prepare("INSERT INTO users VALUES (?,50,0)").run("following-week");
  sql.prepare("INSERT INTO users VALUES (?,50,0)").run("revoked");
  const start = new Date("2026-12-03T06:00:00Z");
  const command = (revision, enabled = true) => ({
    action: "set-weekly-schedule", requestId: crypto.randomUUID(), revision, enabled,
  });
  await save(input);
  const schedule = await updateInboxReviewSchedule(db, "admin", command(0), start);
  await updateInboxReviewSchedule(db, "following-week", command(0), start);
  await updateInboxReviewSchedule(db, "revoked", command(0), start);
  sql.prepare("UPDATE users SET disabled=1 WHERE id=?").run("revoked");
  assert.equal(schedule.dueAt, "2026-12-06T08:00:00.000Z");
  await assert.rejects(updateInboxReviewSchedule(db, "admin", command(0), start), { status: 409 });
  let available = false;
  let blockSource = false;
  let unblockSource;
  let confirmSourceStarted;
  const sourceStarted = new Promise((resolve) => { confirmSourceStarted = resolve; });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (!available) return new Response(null, { status: 503 });
    if (blockSource) {
      confirmSourceStarted();
      await new Promise((resolve) => { unblockSource = resolve; });
    }
    const repository = "loftwah/app-composer";
    const path = new URL(url).pathname;
    if (path === "/repos/" + repository) return Response.json({
      full_name: repository, html_url: "https://github.com/" + repository,
      default_branch: "main", private: false, archived: false, open_issues_count: 12,
    });
    return Response.json([]);
  });
  const due = new Date(schedule.dueAt);
  const build = "a".repeat(40);
  await runScheduledInboxReviews(db, start, build);
  assert.equal((await readInboxReviewSchedule(db, "admin")).attempts, 0);
  for (let attempt = 0; attempt < 3; attempt++) {
    clearCommandCentreCache();
    await runScheduledInboxReviews(db, new Date(due.getTime() + attempt * 30 * 60_000), build);
  }
  const stopped = await readInboxReviewSchedule(db, "admin");
  assert.equal(stopped.lastState, "sources-unavailable");
  assert.equal(stopped.attempts, 3);
  assert.equal(stopped.retryAt, "2026-12-13T08:00:00.000Z");
  assert.equal(stopped.dueAt, schedule.dueAt);
  assert.deepEqual(await listSavedInboxReviews(db, "admin"), []);
  available = true;
  clearCommandCentreCache();
  const retry = new Date(due.getTime() + 2 * 60 * 60_000);
  await updateInboxReviewSchedule(db, "admin", {
    action: "retry-weekly-schedule", requestId: crypto.randomUUID(), revision: stopped.revision,
  }, retry);
  await Promise.all([
    runScheduledInboxReviews(db, retry, build),
    runScheduledInboxReviews(db, retry, build),
  ]);
  const prepared = await readInboxReviewSchedule(db, "admin");
  assert.equal(prepared.dueAt, "2026-12-13T08:00:00.000Z");
  assert.equal(prepared.lastState, "prepared");
  const records = await listSavedInboxReviews(db, "admin");
  assert.equal(records.length, 1);
  assert.equal(records[0].id, prepared.lastReviewId);
  assert.equal(records[0].scheduledFor, schedule.dueAt);
  assert.equal(records[0].acknowledgedAt, null);
  assert.deepEqual(await listSavedInboxReviews(db, "revoked"), []);
  blockSource = true;
  clearCommandCentreCache();
  const followingRun = runScheduledInboxReviews(db, new Date(prepared.dueAt), build);
  await sourceStarted;
  const paused = await updateInboxReviewSchedule(db, "admin", command(prepared.revision, false), new Date(prepared.dueAt));
  blockSource = false;
  unblockSource();
  await followingRun;
  const recovered = await listSavedInboxReviews(db, "following-week");
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].scheduledFor, schedule.dueAt);
  assert.equal((await readInboxReviewSchedule(db, "following-week")).dueAt, "2026-12-20T08:00:00.000Z");
  assert.equal(paused.enabled, 0);
  assert.equal(paused.retryAt, null);
  await runScheduledInboxReviews(db, new Date("2026-12-13T08:00:00Z"), build);
  assert.equal((await listSavedInboxReviews(db, "admin")).length, 1);
});

test("isolated incident retains partial acceptance, two attempts, closure and reopening", async (t) => {
  const { db, input, save, update } = fixture(t);
  const first = await save(input);
  await assert.rejects(save(update("satisfied", 1, "No delivery")), { status: 409 });
  const attempt = (revision) => appendFeedback(db, "admin", { threadId: first.id, revision,
    requestId: crypto.randomUUID(), kind: "attempt", actor: "Delivery agent", actorId: "delivery",
    note: "Delivered a reviewable revision", context: { evidence: ["https://composer.loftwah.com/release"] } });
  assert.equal((await attempt(1)).next, "owner");
  assert.equal((await save(update("partial", 2, "Keep the soundtrack. Rework the insert."))).state, "open");
  assert.equal((await attempt(3)).next, "owner");
  const close = update("satisfied", 4, "Satisfied with this revision.");
  assert.equal((await save(close)).state, "closed");
  assert.equal((await save(close)).events.length, 5);
  assert.deepEqual(await listThreads(db, "admin", "", "", "incidents"), []);
  assert.deepEqual(await listThreads(db, "admin", "", "", "review"), []);
  const reopened = await save(update("reopen", 5, "The insert regressed."));
  assert.equal(reopened.next, "agent");
  assert.deepEqual(reopened.events.map(({ kind }) => kind), ["problem", "attempt", "partial", "attempt", "satisfied", "reopen"]);
  assert.deepEqual((await listThreads(db, "admin", "", "", "incidents")).map(({ id }) => id), [first.id]);
  assert.deepEqual(await listThreads(db, "admin", "", "", "review"), []);
});

test("Inbox views find an older actionable thread before limiting the results", async (t) => {
  const { db, sql, input, save, update } = fixture(t);
  const older = await save(input);
  await save({ ...update("attempt", 1, "A delivery is ready to review."),
    evidence: ["https://composer.loftwah.com/release"] });
  await save(update("reply", 2, "I will review it later."));
  sql.prepare("UPDATE composer_owner_feedback SET created_at=? WHERE thread_id=?")
    .run("2026-01-01T00:00:00.000Z", older.id);

  for (let index = 0; index < 25; index++) {
    await save({ ...input, requestId: crypto.randomUUID(), incident: false,
      kind: "praise", note: `Ordinary feedback ${index}` });
  }
  await save(input, "another-owner");

  const recent = await listThreads(db, "admin");
  assert.equal(recent.length, 25);
  assert.ok(recent.every(({ id }) => id !== older.id));
  assert.deepEqual(await listThreads(db, "another-owner", "", "", "review"), []);
  for (const view of ["incidents", "review"]) {
    assert.deepEqual((await listThreads(db, "admin", "", "", view)).map(({ id }) => id), [older.id]);
    const matching = await listThreads(db, "admin", "", "review it later", view);
    assert.deepEqual(matching.map(({ id }) => id), [older.id]);
    assert.equal(matching[0].awaiting, "attempt");
    assert.deepEqual(await listThreads(db, "admin", "", "Ordinary feedback", view), []);
  }
});

test("observer token is exact scope, time bounded, attributed, owner isolated and revocable", async (t) => {
  const { db, sql, input, save } = fixture(t);
  const token = "ec_pat_" + "S".repeat(43);
  const hash = createHash("sha256").update(token).digest("base64url");
  const insert = sql.prepare("INSERT INTO _emdash_api_tokens VALUES (?, ?, ?, ?, ?, ?)");
  insert.run("grant", "admin", hash, "Emilio fixture", JSON.stringify([observerScope]),
    new Date(Date.now() + 3600000).toISOString());
  const auth = "Bearer " + token;
  const credential = await resolveFeedbackObserver(db, "admin", auth);
  assert.equal(credential.name, "Emilio fixture");
  await assert.rejects(resolveFeedbackObserver(db, "other-admin", auth), { status: 403 });
  await assert.rejects(resolveFeedbackObserver(db, "admin", null), { status: 403 });
  assert.equal(readFeedbackEvidence.safeParse({ workspace: "other-workspace" }).success, false);
  assert.equal(readFeedbackEvidence.safeParse({ workspace: "app-composer", owner: "another" }).success, false);
  const data = { workspace: "app-composer", threadId: input.requestId, revision: 1,
    requestId: crypto.randomUUID(), kind: "recommendation", note: "Keep the soundtrack.",
    evidence: ["https://composer.loftwah.com/share/who-keeps-the-map"] };
  for (const kind of ["satisfied", "attempt", "publish", "record"]) {
    assert.equal(postFeedbackFinding.safeParse({ ...data, kind }).success, false);
  }
  await save(input);
  const updated = await addObserverFinding(db, "admin", credential, postFeedbackFinding.parse(data));
  assert.equal(updated.thread.events[1].actor, "Emilio fixture");
  assert.equal(updated.thread.events[1].isOwner, false);
  assert.equal((await addObserverFinding(db, "admin", credential, data)).thread.events.length, 2);
  sql.prepare("UPDATE _emdash_api_tokens SET scopes=?").run(JSON.stringify([observerScope, "content:write"]));
  await assert.rejects(resolveFeedbackObserver(db, "admin", auth), { status: 403 });
  sql.prepare("UPDATE _emdash_api_tokens SET scopes=?, expires_at=?").run(JSON.stringify([observerScope]),
    new Date(Date.now() - 10000).toISOString());
  await assert.rejects(resolveFeedbackObserver(db, "admin", auth), { status: 403 });
  sql.exec("DELETE FROM _emdash_api_tokens");
  await assert.rejects(resolveFeedbackObserver(db, "admin", auth), { status: 403 });
  await assert.rejects(addObserverFinding(db, "admin", credential, data), { status: 409 });
});

test("a project grant returns a sourced result for owner review without reaching other correspondence", async (t) => {
  const { db, sql, input, save } = fixture(t);
  const fixtureRuntime = "data:text/javascript,export const env={}; // project evidence";
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers") return { url: fixtureRuntime, shortCircuit: true };
    return next(specifier, context);
  } });
  const { env } = await import(fixtureRuntime);
  env.DB = db;
  const { createPlugin } = await import("../src/plugins/project-evidence.ts").finally(() => hooks.deregister());
  const plugin = createPlugin();
  const project = "loftwah/app-composer";
  const source = "c".repeat(40);
  const createRequest = (id, owner = "admin") => saveOwnerFeedback(db, owner, feedbackMutation.parse({
    ...input, target: { type: "project", id, revision: source },
    requestId: crypto.randomUUID(), incident: false, note: "Check the public build identity.",
  }), async () => ({ build: source, environment: "production", project: id, title: "Project evidence",
    url: "https://github.com/" + id + "/commit/" + source }));
  const thread = await createRequest(project);
  const studio = await createRequest("loftwah/composer-media-studio");
  const otherOwner = await createRequest(project, "other-owner");
  const unrelated = await save(input);
  const store = (id, token, scope) => sql.prepare("INSERT INTO _emdash_api_tokens VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, "admin", createHash("sha256").update(token).digest("base64url"),
      "Named evidence agent", JSON.stringify([scope]), new Date(Date.now() + 3600000).toISOString());
  const token = "ec_pat_" + "P".repeat(43);
  const observerToken = "ec_pat_" + "R".repeat(43);
  store("project-grant", token, "mcp:tools:composer-project-evidence");
  store("feedback-grant", observerToken, observerScope);
  const invoke = (route, input, bearer = token, user = { id: "admin", role: 50 }) =>
    plugin.routes[route].handler({ input, user, request: new Request("https://composer.loftwah.com/_emdash/api/mcp", {
      headers: bearer ? { Authorization: "Bearer " + bearer } : {},
    }) });
  await assert.rejects(invoke("read", { project }, observerToken), { status: 403 });
  await assert.rejects(invoke("read", { project }, null), { status: 403 });
  await assert.rejects(invoke("read", { project }, token, { id: "admin", role: 40 }), { status: 403 });
  await assert.rejects(resolveFeedbackObserver(db, "admin", "Bearer " + token), { status: 403 });
  assert.deepEqual((await invoke("read", { project })).items.map(({ id }) => id), [thread.id]);
  for (const wrong of [studio, otherOwner, unrelated])
    await assert.rejects(invoke("read", { project, threadId: wrong.id }), { status: 404 });
  const selected = await invoke("read", { project, threadId: thread.id });
  assert.equal(selected.thread.context.target.revision, source);
  const result = {
    project, threadId: thread.id, source, revision: 1, requestId: crypto.randomUUID(),
    note: "The build response matched the recorded source.", evidence: ["https://example.test/build.json"],
  };
  await assert.rejects(invoke("propose", { ...result, source: "d".repeat(40) }), { status: 409 });
  await assert.rejects(invoke("propose", { ...result, revision: 2 }), { status: 409 });
  const accepted = await invoke("propose", result);
  assert.equal(accepted.thread.events.at(-1).actor, "Named evidence agent");
  assert.equal(accepted.thread.events.at(-1).isOwner, false);
  assert.equal(accepted.thread.awaiting, "attempt");
  assert.equal(accepted.thread.state, "open");
  assert.equal((await invoke("propose", result)).thread.events.length, 2);
  await assert.rejects(invoke("propose", { ...result, requestId: crypto.randomUUID(), revision: 2 }), { status: 409 });
  const pending = await listInboxReview(db, "admin", "review");
  assert.deepEqual(pending.items.map(({ id, revision }) => [id, revision]), [[thread.id, 2]]);
  const more = {
    action: "return", threadId: thread.id, revision: 2, requestId: crypto.randomUUID(),
    note: "Check the actual public page and link the observation.",
  };
  await assert.rejects(save({ ...more, revision: 1 }), { status: 409 });
  await assert.rejects(save(more, "other-owner"), { status: 404 });
  const returned = await save(more);
  assert.equal(returned.next, "agent");
  assert.equal(returned.state, "open");
  assert.deepEqual(returned.context.target, thread.context.target);
  assert.deepEqual(returned.events[1].context.evidence, result.evidence);
  assert.equal((await save(more)).events.length, 3);
  assert.deepEqual((await listInboxReview(db, "admin", "review")).items, []);
  const openRequests = await listInboxReview(db, "admin", "project-requests");
  assert.deepEqual(new Map(openRequests.items.map(({ id, revision }) => [id, revision])),
    new Map([[thread.id, 3], [studio.id, 1]]));
  await assert.rejects(save({ ...more, revision: 3, requestId: crypto.randomUUID() }), { status: 409 });
  const revised = await invoke("propose", {
    ...result, requestId: crypto.randomUUID(), revision: 3, note: "The page heading was visible on the released build.",
    evidence: ["https://example.test/public-page"],
  });
  assert.equal(revised.thread.awaiting, "attempt");
  assert.equal(revised.thread.events.at(-1).revision, 4);
  const resolved = await save({
    action: "resolve-evidence", threadId: thread.id, revision: 4, requestId: crypto.randomUUID(), note: "Confirmed.",
  });
  assert.equal(resolved.state, "closed");
  assert.equal((await invoke("propose", result)).thread.events.length, 5);
  // Newer resolved requests must not displace older agent work, even when
  // multiple pending requests share the exact same timestamp.
  const pendingIds = [];
  for (let i = 0; i < 7; i++) {
    const pending = await createRequest(project);
    pendingIds.push(pending.id);
    const recent = await createRequest(project);
    await save({ action: "resolve-evidence", threadId: recent.id, revision: 1,
      requestId: crypto.randomUUID(), note: "Already checked." });
  }
  for (const id of pendingIds)
    sql.prepare("UPDATE composer_owner_feedback SET created_at=? WHERE owner_id=? AND thread_id=?")
      .run("2026-11-01T00:00:00.000Z", "admin", id);
  const recent = await invoke("read", { project });
  assert.ok(recent.items.every(({ state }) => state === "resolved"));
  const firstPage = await invoke("read", { project, awaitingAgent: true });
  const expected = pendingIds.toSorted();
  assert.deepEqual(firstPage.items.map(({ id }) => id), expected.slice(0, 5));
  assert.deepEqual(firstPage.nextCursor, { updatedAt: "2026-11-01T00:00:00.000Z", id: expected[4] });
  assert.equal(firstPage.hasMore, true);
  const finalPage = await invoke("read", { project, awaitingAgent: true, before: firstPage.nextCursor });
  assert.deepEqual(finalPage.items.map(({ id }) => id), expected.slice(5));
  assert.equal(finalPage.hasMore, false);
  assert.equal(finalPage.nextCursor, null);
  assert.deepEqual((await invoke("read", { project: "loftwah/composer-media-studio", awaitingAgent: true }))
    .items.map(({ id }) => id), [studio.id]);
  assert.equal(plugin.routes.read.input.safeParse({
    project, threadId: thread.id, before: firstPage.nextCursor,
  }).success, false);
  assert.equal(plugin.routes.read.input.safeParse({
    project, before: { ...firstPage.nextCursor, updatedAt: "yesterday" },
  }).success, false);
  sql.prepare("DELETE FROM _emdash_api_tokens WHERE id=?").run("project-grant");
  await assert.rejects(invoke("read", { project }), { status: 403 });
});

test("a reply to an agent question returns work to the agent without implying delivery", async (t) => {
  const { db, input, save, update } = fixture(t);
  const first = await save(input);
  const asked = await appendFeedback(db, "admin", { threadId: first.id, revision: 1,
    requestId: crypto.randomUUID(), kind: "agent-question", actor: "Review agent", actorId: "review",
    note: "Which ending should stay?" });
  assert.equal(asked.awaiting, "question");
  assert.deepEqual((await listThreads(db, "admin", "", "", "review")).map(({ id }) => id), [first.id]);
  const replied = await save(update("reply", 2, "The original ending."));
  assert.equal(replied.next, "agent");
  assert.equal(replied.awaiting, null);
  assert.deepEqual(await listThreads(db, "admin", "", "", "review"), []);
});

test("weekly Inbox review carries old open work, reports its cap and excludes other owners", async (t) => {
  const { db, sql, input, save, update } = fixture(t);
  const first = await save(input);
  const attempt = await save({ ...update("attempt", 1, "A draft is available."),
    evidence: ["https://example.test/revision"] });
  sql.prepare("UPDATE composer_owner_feedback SET created_at=? WHERE thread_id=?")
    .run("2026-11-01T00:00:00Z", first.id);
  const other = await save({ ...input, requestId: crypto.randomUUID() }, "other-owner");
  assert.deepEqual(await listInboxReview(db, "admin", "incident-follow-up"), { items: [], hasMore: false });
  for (let count = 0; count < 26; count++) {
    await save({ ...input, requestId: crypto.randomUUID() });
  }
  const review = await listInboxReview(db, "admin", "review");
  assert.equal(review.items.length, 1);
  assert.equal(review.items[0].id, first.id);
  assert.equal(review.items[0].updatedAt, "2026-11-01T00:00:00Z");
  assert.equal(review.items[0].needsReview, 1);
  assert.equal(Object.hasOwn(review.items[0], "note"), false);
  const incidents = await listInboxReview(db, "admin", "incident-follow-up");
  assert.equal(incidents.items.length, 25);
  assert.equal(incidents.hasMore, true);
  assert.ok(incidents.items.every(({ id }) => id !== other.id && id !== first.id));
  assert.equal((await readThread(db, "admin", first.id)).events.length, attempt.events.length);
});

test("weekly review capture is immutable and acknowledged independently of its threads", async (t) => {
  const { db, input, save, update } = fixture(t);
  t.after(clearCommandCentreCache);
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const first = await save(input);
  await save({ ...update("attempt", 1, "A draft is available."),
    evidence: ["https://example.test/revision"] });
  const id = crypto.randomUUID();
  const build = "e".repeat(40);
  const [snapshot, retry] = await Promise.all([
    saveInboxReview(db, "admin", id, build),
    saveInboxReview(db, "admin", id, build),
  ]);
  assert.deepEqual(snapshot, retry);
  assert.equal(snapshot.build, build);
  assert.equal(snapshot.acknowledgedAt, null);
  assert.equal(snapshot.snapshot.history.state, "unknown");
  assert.equal(snapshot.snapshot.review.items[0].revision, 2);
  assert.equal(snapshot.snapshot.review.items[0].id, first.id);
  assert.deepEqual(snapshot.snapshot.projectRequests, { items: [], hasMore: false });
  assert.equal((await listSavedInboxReviews(db, "admin")).length, 1);
  assert.deepEqual(await listSavedInboxReviews(db, "other-owner"), []);
  assert.equal(await readSavedInboxReview(db, "other-owner", id), null);
  await assert.rejects(acknowledgeInboxReview(db, "other-owner", id), { status: 404 });
  await save(update("keep", 2, "Keep working on the draft."));
  const acknowledged = await acknowledgeInboxReview(db, "admin", id);
  assert.deepEqual(acknowledged.snapshot, snapshot.snapshot);
  assert.ok(Date.parse(acknowledged.acknowledgedAt));
  assert.equal((await acknowledgeInboxReview(db, "admin", id)).acknowledgedAt, acknowledged.acknowledgedAt);
  const thread = await readThread(db, "admin", first.id);
  assert.equal(thread.state, "open");
  assert.equal(thread.next, "agent");
  assert.equal(thread.events.length, 3);
});

test("saved review comparison uses earlier owner snapshots and names only evidenced changes", async (t) => {
  const { db, sql } = fixture(t);
  const previousAt = "2026-12-02T07:00:00.000Z";
  const currentAt = "2026-12-02T08:00:00.000Z";
  const list = (...items) => ({ items, hasMore: false });
  const thread = { id: crypto.randomUUID(), revision: 1, title: "Check Studio scope",
    project: "Composer Media Studio", updatedAt: previousAt, needsReview: null };
  const receipt = (sha, createdAt, stage) => ({
    revision: sha.repeat(40), url: "https://github.com/loftwah/app-composer/issues/11#issuecomment-" + sha.charCodeAt(0),
    title: "Release " + sha, createdAt, stage, issues: [],
  });
  const old = receipt("a", "2026-12-02T06:30:00Z", "deployed");
  const newest = receipt("b", "2026-12-02T08:00:00Z", "verified");
  const boundary = receipt("c", "2026-12-02T07:00:00Z", "deployed");
  const expanded = { ...receipt("d", "2026-12-02T06:00:00Z", "verified"), verificationScope: "Public render was checked." };
  const laterScope = { ...expanded, verificationScope: "Public render and keyboard use were checked." };
  const corrected = { ...receipt("e", "2026-12-02T06:00:00Z", "verified"), verificationScope: "Signed-in check was recorded." };
  const replaced = { ...corrected, stage: "deployed", url: corrected.url.replace(/\d+$/, "123"), verificationScope: undefined };
  const earlier = { review: list(), incidents: list(), projectRequests: list(thread), history: { state: "ok", items: [old, expanded, corrected] } };
  const current = { review: list({ ...thread, revision: 3, updatedAt: currentAt, needsReview: 1 }),
    incidents: list(), projectRequests: list({ ...thread, id: crypto.randomUUID() }),
    history: { state: "ok", items: [newest, { ...old, stage: "verified" }, boundary, laterScope, replaced] } };
  const store = (owner, time, snapshot) => {
    const id = crypto.randomUUID();
    sql.prepare("INSERT INTO composer_inbox_weekly_reviews (owner_id,id,build,saved_at,snapshot) VALUES (?,?,?,?,?)")
      .run(owner, id, "e".repeat(40), time, JSON.stringify(snapshot));
    return id;
  };
  const previousId = store("admin", previousAt, earlier);
  store("other-owner", "2026-12-02T07:59:59.000Z", current);
  store("admin", currentAt, earlier);
  const id = store("admin", currentAt, current);
  const saved = await readSavedInboxReview(db, "admin", id);
  const compared = await compareSavedInboxReview(db, "admin", saved);
  assert.equal(compared.previous.id, previousId);
  assert.deepEqual(compared.threads.map(({ id, previousRevision, revision }) => ({ id, previousRevision, revision })),
    [{ id: thread.id, previousRevision: 1, revision: 3 }]);
  assert.deepEqual(compared.receipts.map(({ kind, receipt }) => [kind, receipt.revision]),
    [["posted", newest.revision], ["verification-confirmed", old.revision],
      ["verification-revised", expanded.revision], ["verification-revised", corrected.revision]]);
  const [scopeChange, correctedStage] = compared.receipts.slice(2);
  assert.deepEqual(scopeChange.previousReceipt, { url: expanded.url, stage: "verified", verificationScope: expanded.verificationScope });
  assert.equal(scopeChange.receipt.verificationScope, laterScope.verificationScope);
  assert.deepEqual(correctedStage.previousReceipt, { url: corrected.url, stage: "verified", verificationScope: corrected.verificationScope });
  assert.equal(correctedStage.receipt.stage, "deployed");
  assert.equal(correctedStage.receipt.verificationScope, undefined);
  const omitted = { ...saved, snapshot: { ...current, history: {
    state: "ok", items: [{ ...expanded, verificationScope: undefined }],
  } } };
  const omittedComparison = await compareSavedInboxReview(db, "admin", omitted);
  assert.equal(omittedComparison.receipts[0].kind, "verification-revised");
  assert.equal(omittedComparison.receipts[0].receipt.stage, "verified");
  assert.equal(omittedComparison.receipts[0].receipt.verificationScope, undefined);
  assert.equal(compared.threadsLimited, false);
  assert.equal(compared.projectRequestChanges, null);
  assert.equal(compared.receiptReadIncomplete, false);
  assert.deepEqual(await readSavedInboxReview(db, "admin", id), saved);

  const incomplete = { ...saved, snapshot: { ...current, projectRequests: undefined,
    history: { state: "unknown", reason: "GitHub unavailable." } } };
  const partial = await compareSavedInboxReview(db, "admin", incomplete);
  assert.equal(partial.threadsLimited, true);
  assert.equal(partial.receipts, null);
  assert.equal(partial.threads[0].previousRevision, 1);
});

test("owner can record visible delivery evidence independently of satisfaction", async (t) => {
  const { input, save, update } = fixture(t);
  await save(input);
  await assert.rejects(save(update("resolve-evidence", 1, "Unrelated request.")), { status: 409 });
  await assert.rejects(save(update("reply", 3, "Future revision")), { status: 409 });
  const delivered = await save({ ...update("attempt", 1, "A published revision is ready"),
    evidence: ["https://composer.loftwah.com/release"] });
  assert.equal(delivered.state, "open");
  assert.equal(delivered.awaiting, "attempt");
  assert.equal(delivered.events[1].context.evidence.length, 1);
  assert.equal((await save(update("satisfied", 2, "I reviewed this release."))).state, "closed");
});

test("research intake deduplicates by evidence, retains Decision provenance and stays owner-scoped", async (t) => {
  const { db, input, save } = fixture(t);
  await save(input);
  const finding = researchFinding.parse({
    action: "research", requestId: crypto.randomUUID(), title: "An evidence-backed outcome",
    issue: "https://github.com/Loftwah/app-composer/issues/1504",
    report: "https://github.com/loftwah/app-composer/blob/1234/report.md",
    decision: "https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=example",
    note: "Run the smaller trial before adopting.",
  });
  const decision = { id: "example", revision: "d".repeat(64) };
  const persist = (value) => saveResearchFinding(db, "admin", value,
    { build: "b".repeat(40), environment: "local" }, async () => decision);
  const concurrent = { ...finding, requestId: crypto.randomUUID(), issue: finding.issue.toLowerCase() };
  const [first, repeated] = await Promise.all([persist(finding), persist(concurrent)]);
  assert.equal(first.id, repeated.id);
  assert.equal(first.events.length, 1);
  assert.equal(first.next, null);
  assert.equal(first.context.incident, false);
  assert.deepEqual(first.context.target, { type: "research", report: finding.report, decision });
  assert.equal((await listThreads(db, "admin", "", "issues/1504", "research")).length, 1);
  assert.equal((await listThreads(db, "admin", "", "", "research")).length, 1);
  assert.equal(await readThread(db, "other-admin", first.id), null);
  const scope = { workspace: "app-composer" };
  assert.deepEqual((await readObserverThreads(db, "admin", scope)).threads.map(({ id }) => id),
    [input.requestId]);
  await assert.rejects(readObserverThreads(db, "admin", { ...scope, threadId: first.id }), { status: 404 });
  await assert.rejects(addObserverFinding(db, "admin", { id: "grant", name: "Observer" }, {
    ...scope, threadId: first.id, revision: 1, requestId: crypto.randomUUID(),
    kind: "finding", note: "Update", evidence: [finding.report],
  }), { status: 404 });
  await assert.rejects(persist({ ...concurrent, note: "A changed recommendation" }), { status: 409 });
  assert.equal(researchFinding.safeParse({ ...finding, report: "https://user:pass@example.org/report" }).success, false);
  assert.equal(researchFinding.safeParse({ ...finding, issue: "https://example.org/issues/1504" }).success, false);
});

test("research intake keeps an exact response link across retries and distinguishes a changed response", async (t) => {
  const { db } = fixture(t);
  const origin = "https://composer.loftwah.com";
  const exact = origin + decisionResponseUrl("example", 2);
  const current = origin + adminDecisions + "?id=example";
  assert.deepEqual(researchDecisionLink(exact, origin), { id: "example", responseRevision: 2 });
  assert.deepEqual(researchDecisionLink(current, origin), { id: "example", responseRevision: null });
  for (const link of [
    exact + "&revision=4", exact + "&id=other", exact + "&view=priorities",
    exact.replace("revision=2", "revision=0"),
    exact.replace("composer.loftwah.com", "example.test"),
  ]) {
    assert.equal(researchDecisionLink(link, origin), null, link);
  }

  const brief = "d".repeat(64);
  const finding = researchFinding.parse({
    action: "research", requestId: crypto.randomUUID(), title: "A result for the saved focus",
    issue: "https://github.com/loftwah/app-composer/issues/1596",
    report: "https://github.com/loftwah/app-composer/issues/11#issuecomment-100",
    decision: exact, note: "Review the evidence in the saved response.",
  });
  const persist = (value) => saveResearchFinding(db, "admin", value,
    { build: "b".repeat(40), environment: "local" }, async (link) => {
      const target = researchDecisionLink(link, origin);
      return { id: target.id, revision: brief, responseRevision: target.responseRevision ?? undefined };
    });
  const thread = await persist(finding);
  assert.deepEqual((await readThread(db, "admin", thread.id)).context.target.decision, {
    id: "example", revision: brief, responseRevision: 2,
  });
  assert.equal((await persist({ ...finding, requestId: crypto.randomUUID() })).id, thread.id);
  await assert.rejects(persist({ ...finding, requestId: crypto.randomUUID(),
    decision: origin + decisionResponseUrl("example", 3),
  }), { status: 409 });
});

test("agent outcomes retain a same-grant history on one decision revision", async t => {
  const { db, sql, input, save, update } = fixture(t);
  const expires = new Date(Date.now() + 3600000).toISOString();
  const insert = sql.prepare("INSERT INTO _emdash_api_tokens VALUES (?, ?, ?, ?, ?, ?)");
  const agents = [];
  for (const label of ["A", "B"]) {
    const token = "ec_pat_" + label.repeat(43);
    insert.run(label, "admin", createHash("sha256").update(token).digest("base64url"), "Agent " + label,
      JSON.stringify([observerScope]), expires);
    agents.push(await resolveFeedbackObserver(db, "admin", "Bearer " + token));
  }
  const target = { type: "decision", id: "fixture-brief", revision: "a".repeat(64) };
  const opening = await save({ ...input, target });
  const data = { workspace: "app-composer", threadId: opening.id, revision: 1, requestId: crypto.randomUUID(),
    kind: "agent-decision", note: "Keep the local proof", rationale: "The published URL was verified.",
    evidence: ["https://example.test/verified"] };
  const propose = (changes = {}, agent = agents[0]) => addObserverFinding(db, "admin", agent,
    postFeedbackFinding.parse({ ...data, ...changes }));
  const changed = { requestId: crypto.randomUUID(), revision: 2, kind: "amend-decision",
    supersedes: data.requestId, note: "Keep the second proof", rationale: "The first link moved." };
  const { thread } = await propose();
  assert.equal(thread.next, opening.next);
  assert.equal((await propose()).thread.events.length, 2);
  await assert.rejects(propose({ note: "Changed retry" }), { status: 409 });
  await assert.rejects(propose(changed, agents[1]), { status: 409 });
  await assert.rejects(propose({ ...changed, revision: 1 }), { status: 409 });
  await propose(changed);
  assert.equal((await propose(changed)).thread.events.length, 3);
  const current = await decisionAgentOutcomes(db, "admin", target);
  assert.deepEqual(current.map(row => [row.note, row.rationale, row.actor]), [[changed.note, changed.rationale, "Agent A"]]);
  assert.deepEqual(await decisionAgentOutcomes(db, "other", target), []);
  assert.deepEqual(await decisionAgentOutcomes(db, "admin", { ...target, revision: "b".repeat(64) }), []);
  await assert.rejects(propose({ ...changed, requestId: crypto.randomUUID(), revision: 3 }), { status: 409 });
  const withdraw = { ...changed, requestId: crypto.randomUUID(), revision: 3, supersedes: changed.requestId,
    kind: "withdraw-decision", note: "Withdraw the second proof", rationale: "The receipt was incomplete." };
  await propose(withdraw);
  assert.equal((await decisionAgentOutcomes(db, "admin", target))[0].kind, "withdraw-decision");
  assert.equal((await propose()).thread.events.length, 4);
  await assert.rejects(propose({ ...changed, requestId: crypto.randomUUID(), revision: 4, supersedes: withdraw.requestId }), { status: 409 });
  const history = await readThread(db, "admin", opening.id);
  assert.deepEqual(history.events.map(event => event.kind), ["problem","agent-decision","amend-decision","withdraw-decision"]);
  assert.deepEqual(history.events.slice(1).map(event => event.isOwner), [false,false,false]);
  const film = await save({ ...input, requestId: crypto.randomUUID() });
  await assert.rejects(propose({ threadId: film.id, requestId: crypto.randomUUID() }), { status: 404 });
  await save({ ...update("attempt", 4, "Owner reviewed a fixture"), evidence:data.evidence });
  await save(update("satisfied", 5, "Close this fixture"));
  await assert.rejects(propose({ revision: 6, requestId: crypto.randomUUID() }), { status: 409 });
  sql.prepare("DELETE FROM _emdash_api_tokens WHERE id=?").run(agents[0].id);
  await assert.rejects(propose(withdraw), { status: 409 });
  assert.equal(postFeedbackFinding.safeParse({ ...data, kind:"recommendation" }).success, false);
  assert.equal(postFeedbackFinding.safeParse({ ...data, actor:"Owner" }).success, false);
  assert.equal(postFeedbackFinding.safeParse({ ...data, kind:"amend-decision" }).success, false);
});

test("delivery feedback stays with the exact receipt across versions and retains legacy comments", async (t) => {
  const { db, input, save } = fixture(t);
  const receipt = "7307969629";
  const target = { type: "delivery", id: receipt, revision: input.target.revision };
  const legacyTarget = { type: "page", path: "/release", revision: input.target.revision };
  const legacy = await save({ ...input, target: legacyTarget,
    annotation: `https://github.com/loftwah/app-composer/issues/11#issuecomment-${receipt}` });
  const current = await save({ ...input, requestId: crypto.randomUUID(), target });
  await save({ ...input, requestId: crypto.randomUUID(), target: { ...target, id: "7307614501" } });
  await save({ ...input, requestId: crypto.randomUUID(), target: legacyTarget });
  const currentRead = await listThreads(db, "admin", "delivery:" + receipt);
  assert.deepEqual(new Set(currentRead.map(thread => thread.id)), new Set([legacy.id, current.id]));
  assert.equal((await listThreads(db, "other-admin", "delivery:" + receipt)).length, 0);
  assert.equal(feedbackMutation.safeParse({ ...input, target: { ...target, id: receipt + "&x=1" } }).success, false);
});

test("a research update appears once in the owner's weekly comparison without requiring an answer", async (t) => {
  const { db, sql } = fixture(t);
  t.after(clearCommandCentreCache);
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const build = "e".repeat(40);
  const capture = async (day) => {
    const { id } = await saveInboxReview(db, "admin", crypto.randomUUID(), build);
    sql.prepare("UPDATE composer_inbox_weekly_reviews SET saved_at=? WHERE id=?")
      .run(`2026-11-0${day}T01:00:00.000Z`, id);
    return readSavedInboxReview(db, "admin", id);
  };
  const before = await capture(1);
  const input = researchFinding.parse({
    action: "research", requestId: crypto.randomUUID(), title: "The slow step was the export",
    issue: "https://github.com/example/fixture/issues/2", report: "https://example.org/run/1",
    source: "agent", note: "Measure the second export.",
  });
  const persist = (value) => saveResearchFinding(db, "admin", value, { build, environment: "local" },
    async () => assert.fail("No decision should be recorded"));
  const finding = await persist(input);
  assert.equal(finding.context.target.source, "agent");
  assert.equal(finding.events[0].isOwner, true);
  assert.equal(finding.next, null);
  assert.equal(researchFinding.safeParse({ ...input, source: "someone-else" }).success, false);
  await assert.rejects(persist({ ...input, source: "owner" }), { status: 409 });
  assert.deepEqual((await listInboxReview(db, "other", "research")).items, []);
  const current = await capture(2);
  assert.equal(current.snapshot.review.items.length, 0);
  assert.equal(current.snapshot.research.items[0].id, finding.id);
  assert.equal(JSON.stringify(current.snapshot).includes(input.note), false);
  const delta = await compareSavedInboxReview(db, "admin", current);
  assert.deepEqual(delta.researchChanges.items.map(row => row.id), [finding.id]);
  const next = await capture(3);
  assert.deepEqual((await compareSavedInboxReview(db, "admin", next)).researchChanges.items, []);
  assert.equal(before.snapshot.research.items.length, 0);
});
