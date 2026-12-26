import {
  controlsFor, lastRun, leaseMinutes, projectControls, projectScope, retryMinutes, runPolicy,
  type ProjectAgent, type ProjectControl, type ProjectRun,
} from "./project-run.ts";
import { deliveryFeedback } from "../../lib/delivery/owner-email.mjs";
import type { D1Database } from "@cloudflare/workers-types";
import type { z } from "zod";
import {
  feedbackKey,
  type feedbackMutation,
  type FeedbackContext,
  type FeedbackEvent,
  type AgentOutcome,
  type FeedbackTarget,
  type FeedbackThread,
  type InboxProjectRequestChange,
  type InboxReviewList,
  type InboxReviewThread,
  type ProjectEvidenceRequest,
  type ResearchDecisionReference,
  type researchFinding,
} from "./owner-feedback-contract.ts";

type Row = Omit<FeedbackEvent, "context" | "isOwner"> & { context: string; ownerActor: number };
const fields = `event_id AS id, thread_id AS threadId, revision, kind, actor, actor_id AS actorId,
  actor_id = owner_id AS ownerActor, note, context, created_at AS createdAt`;

function decode(row: Row): FeedbackEvent {
  const { ownerActor, ...event } = row;
  return { ...event, isOwner: ownerActor === 1, context: JSON.parse(row.context) as FeedbackEvent["context"] };
}

export function feedbackThread(events: FeedbackEvent[]): FeedbackThread {
  const first = events[0];
  let state: FeedbackThread["state"] = "open";
  let next: FeedbackThread["next"] = first.kind === "research" ? null : "agent";
  let awaiting: FeedbackThread["awaiting"] = null;
  for (const { kind } of events.slice(1)) {
    if (kind === "satisfied" || kind === "resolve-evidence") {
      state = "closed";
      next = null;
      awaiting = null;
    } else if (kind === "reopen" || kind === "reopen-evidence") {
      state = "open";
      next = "agent";
      awaiting = null;
    } else if (kind === "attempt" || kind === "agent-question") {
      next = "owner";
      awaiting = kind === "attempt" ? "attempt" : "question";
    } else if (kind === "keep" || kind === "return" || kind === "partial" ||
      (kind === "reply" && awaiting === "question")) {
      next = "agent";
      awaiting = null;
    }
  }
  const run = lastRun(events);
  if (run && run.state !== "review") {
    next = ["working", "queued", "blocked"].includes(run.state) ? "agent" : null;
    awaiting = null;
  }
  return { id: first.threadId, ...(run ? { run } : {}), context: first.context as FeedbackContext, state, next, awaiting, events };
}

export async function readThread(
  db: D1Database, owner: string, id: string, scope: "owner" | "feedback" | "decision" = "owner",
) {
  const filter = scope === "owner" ? "" : `AND EXISTS (
    SELECT 1 FROM composer_owner_feedback first WHERE first.owner_id=event.owner_id
      AND first.thread_id=event.thread_id AND first.revision=1 AND first.kind<>'research'
      ${scope === "decision" ? "AND json_extract(first.context,'$.target.type')='decision'" :
        "AND COALESCE(json_extract(first.context,'$.target.type'),'')<>'project'"})`;
  const { results } = await db.prepare(`SELECT ${fields} FROM composer_owner_feedback event
    WHERE owner_id=? AND thread_id=? ${filter} ORDER BY revision`)
    .bind(owner, id).all<Row>();
  return results.length ? feedbackThread(results.map(decode)) : null;
}

type InboxReviewView = "research" | "review" | "incident-follow-up" | "project-requests";
type FeedbackView = InboxReviewView | "feedback" | "incidents" | "";
const inboxThreadLimit = 25;

// Match feedbackThread's state before the result limit. A reply clears a
// question; reviewing a delivered attempt needs an explicit state change.
const needsOwnerReview = `(
  SELECT CASE review.kind
    WHEN 'attempt' THEN 1
    WHEN 'agent-question' THEN NOT EXISTS (
      SELECT 1 FROM composer_owner_feedback reply
      WHERE reply.owner_id=review.owner_id AND reply.thread_id=review.thread_id
        AND reply.revision>review.revision AND reply.kind='reply'
    )
    ELSE 0
  END
  FROM composer_owner_feedback review
  WHERE review.owner_id=first.owner_id AND review.thread_id=first.thread_id
    AND review.revision>1
    AND review.kind IN ('attempt','agent-question','keep','return','partial','satisfied','reopen','resolve-evidence','reopen-evidence','takeover','delegate')
  ORDER BY review.revision DESC LIMIT 1
)`;
const openIncident = `json_extract(first.context, '$.incident')=1 AND (
  SELECT incident.kind FROM composer_owner_feedback incident
  WHERE incident.owner_id=first.owner_id AND incident.thread_id=first.thread_id
    AND incident.revision>1 AND incident.kind IN ('satisfied','reopen')
  ORDER BY incident.revision DESC LIMIT 1
) IS NOT 'satisfied'`;
const projectEvidenceRequest = `json_extract(first.context, '$.target.type')='project'
  AND json_extract(first.context, '$.incident')=0`;
const openProjectRequest = `${projectEvidenceRequest} AND (
    SELECT request.kind FROM composer_owner_feedback request
    WHERE request.owner_id=first.owner_id AND request.thread_id=first.thread_id
      AND request.revision>1 AND request.kind IN ('resolve-evidence','reopen-evidence')
    ORDER BY request.revision DESC LIMIT 1
  ) IS NOT 'resolve-evidence'`;

// Owner replies are annotations. Only a run event moves the lease or its retry clock.
const projectRunValue = (field: string) => `(
  SELECT ${field} FROM composer_owner_feedback r
  WHERE r.owner_id=first.owner_id AND r.thread_id=first.thread_id
    AND json_type(r.context,'$.run')='object'
  ORDER BY r.revision DESC LIMIT 1
)`;
const runState = projectRunValue("json_extract(r.context,'$.run.state')");
const runTime = projectRunValue("r.created_at");
const runAgent = projectRunValue("json_extract(r.context,'$.run.agent.id')");

function inboxRowsStatement(
  db: D1Database, owner: string, key: string, query: string, view: FeedbackView, limit: number,
) {
  // The first release-email flow stored the exact receipt as an annotation on /release.
  const legacyReceipt = key.startsWith("delivery:") ? deliveryFeedback(key.slice("delivery:".length))?.receipt : null;
  // A bound "all targets" switch prevents SQLite using the target part of the index.
  const targetFilter = legacyReceipt
    ? `AND (json_extract(first.context, '$.key')=? OR (
        json_extract(first.context, '$.key')='page:/release'
        AND json_extract(first.context, '$.annotation')=?
      ))`
    : key ? "AND json_extract(first.context, '$.key')=?" : "";
  const targetArgs = legacyReceipt ? [key, legacyReceipt] : key ? [key] : [];
  return db.prepare(`SELECT first.thread_id AS id,
    json_extract(first.context, '$.title') AS title,
    json_extract(first.context, '$.project') AS project,
    ${needsOwnerReview} AS needsReview,
    (SELECT MAX(revision) FROM composer_owner_feedback latest
      WHERE latest.owner_id=first.owner_id AND latest.thread_id=first.thread_id) AS revision,
    (SELECT MAX(created_at) FROM composer_owner_feedback latest
      WHERE latest.owner_id=first.owner_id AND latest.thread_id=first.thread_id) AS updatedAt
    FROM composer_owner_feedback first
    WHERE first.owner_id=? AND first.revision=1
      ${targetFilter}
      AND CASE ?
        WHEN 'research' THEN first.kind='research'
        WHEN 'feedback' THEN first.kind<>'research' AND COALESCE(json_extract(first.context,'$.target.type'),'')<>'project'
        WHEN 'incidents' THEN ${openIncident}
        WHEN 'incident-follow-up' THEN ${openIncident} AND NOT COALESCE(needsReview,0)
        WHEN 'project-requests' THEN ${openProjectRequest} AND NOT COALESCE(needsReview,0)
          AND COALESCE(${runState}, 'open') NOT IN ('paused','manual','stopped')
        WHEN 'review' THEN needsReview
        ELSE 1
      END
      AND (?='' OR instr(lower(first.context), lower(?)) > 0 OR EXISTS (
        SELECT 1 FROM composer_owner_feedback message
        WHERE message.owner_id=first.owner_id AND message.thread_id=first.thread_id
          AND instr(lower(message.note), lower(?)) > 0
      ))
    ORDER BY updatedAt DESC, first.thread_id
    LIMIT ?`).bind(owner, ...targetArgs, view, query, query, query, limit);
}

export async function listThreads(db: D1Database, owner: string, key = "", query = "", view: FeedbackView = "") {
  const { results } = await inboxRowsStatement(db, owner, key, query, view, inboxThreadLimit).all<{ id: string }>();
  const threads = await Promise.all(results.map(({ id }) => readThread(db, owner, id)));
  return threads.flatMap((thread) => thread ? [thread] : []);
}

export async function listProjectEvidenceRequests(
  db: D1Database, owner: string, project: Extract<FeedbackTarget, { type: "project" }>["id"],
  options?: { awaitingAgent?: boolean; grantId?: string; before?: Pick<ProjectEvidenceRequest, "updatedAt" | "id"> },
) {
  const limit = 5;
  const before = options?.before;
  const { results } = await db.prepare(`WITH project_requests AS (
    SELECT first.thread_id AS id,
    json_extract(first.context, '$.target.revision') AS source,
    substr(trim(COALESCE(${projectRunValue("json_extract(r.context,'$.run.goal')")},first.note)), 1, 120) AS summary,
    ${runTime} AS runTime, ${runAgent} AS agentId,
    CASE WHEN NOT (${openProjectRequest}) THEN 'resolved'
      WHEN ${needsOwnerReview} THEN 'review' ELSE COALESCE(${runState},'open') END AS state,
    (SELECT latest.created_at FROM composer_owner_feedback latest
      WHERE latest.owner_id=first.owner_id AND latest.thread_id=first.thread_id
      ORDER BY latest.revision DESC LIMIT 1) AS updatedAt
    FROM composer_owner_feedback first
    WHERE first.owner_id=? AND first.revision=1 AND ${projectEvidenceRequest}
      AND json_extract(first.context, '$.target.id')=?
    )
    SELECT id, source, summary, state, updatedAt FROM project_requests
    WHERE (?=0 OR state='open' OR (agentId=? AND (
      state='queued' OR (state='blocked' AND julianday(runTime,'+${retryMinutes} minutes')<=julianday('now'))
      OR (state='working' AND julianday(runTime,'+${leaseMinutes} minutes')<=julianday('now'))
    )))
      AND (? IS NULL OR updatedAt<? OR (updatedAt=? AND id>?))
    ORDER BY updatedAt DESC, id LIMIT ?`)
    .bind(owner, project, options?.awaitingAgent ? 1 : 0, options?.grantId ?? null, before?.updatedAt ?? null,
      before?.updatedAt ?? null, before?.updatedAt ?? null, before?.id ?? null, limit + 1)
    .all<ProjectEvidenceRequest>();
  return { items: results.slice(0, limit), hasMore: results.length > limit };
}

export async function listInboxReview(db: D1Database, owner: string, view: InboxReviewView): Promise<InboxReviewList> {
  const { results } = await inboxRowsStatement(db, owner, "", "", view, inboxThreadLimit + 1).all<InboxReviewThread>();
  return reviewList(results);
}

export async function captureInboxReviewThreads(db: D1Database, owner: string) {
  const [review, incidents, projectRequests, research, projectChanges] = await db.batch<
    InboxReviewThread & { change?: InboxProjectRequestChange["change"] }
  >([
    inboxRowsStatement(db, owner, "", "", "review", inboxThreadLimit + 1),
    inboxRowsStatement(db, owner, "", "", "incident-follow-up", inboxThreadLimit + 1),
    inboxRowsStatement(db, owner, "", "", "project-requests", inboxThreadLimit + 1),
    inboxRowsStatement(db, owner, "", "", "research", inboxThreadLimit + 1),
    db.prepare(`SELECT event.thread_id AS id, event.revision, event.kind AS change,
      event.created_at AS updatedAt, NULL AS needsReview,
      json_extract(first.context, '$.title') AS title, json_extract(first.context, '$.project') AS project
      FROM composer_owner_feedback event
      JOIN composer_owner_feedback first ON first.owner_id=event.owner_id
        AND first.thread_id=event.thread_id AND first.revision=1
      WHERE event.owner_id=? AND event.actor_id=event.owner_id
        AND event.kind IN ('resolve-evidence','reopen-evidence')
        AND json_extract(first.context, '$.target.type')='project'
        AND json_extract(first.context, '$.incident')=0
      ORDER BY event.created_at DESC, event.thread_id, event.revision DESC LIMIT ?`)
      .bind(owner, inboxThreadLimit + 1),
  ]);
  return {
    review: reviewList(review.results),
    incidents: reviewList(incidents.results),
    projectRequests: reviewList(projectRequests.results),
    research: reviewList(research.results),
    projectRequestChanges: reviewList(projectChanges.results.filter(
      (event): event is InboxProjectRequestChange => event.change !== undefined,
    )),
  };
}

function reviewList<T extends InboxReviewThread>(rows: T[]) {
  return { items: rows.slice(0, inboxThreadLimit), hasMore: rows.length > inboxThreadLimit };
}

/** Latest event in each outcome chain for this exact private brief revision. */
export async function decisionAgentOutcomes(
  db: D1Database, owner: string, target: Extract<FeedbackTarget, { type: "decision" }>,
): Promise<AgentOutcome[]> {
  const { results } = await db.prepare(`SELECT event.event_id AS id, event.thread_id AS threadId,
    event.revision, event.actor, event.kind, event.note,
    json_extract(event.context, '$.rationale') AS rationale,
    json_extract(event.context, '$.evidence') AS evidence
    FROM composer_owner_feedback first
    JOIN composer_owner_feedback event ON event.owner_id=first.owner_id AND event.thread_id=first.thread_id
    WHERE first.owner_id=? AND first.revision=1 AND json_extract(first.context,'$.key')=?
      AND json_extract(first.context,'$.target.type')='decision' AND json_extract(first.context,'$.target.revision')=?
      AND event.actor_id<>first.owner_id AND event.kind IN ('agent-decision','amend-decision','withdraw-decision')
      AND NOT EXISTS (SELECT 1 FROM composer_owner_feedback later
        WHERE later.owner_id=event.owner_id AND later.thread_id=event.thread_id AND later.revision>event.revision
          AND json_extract(later.context,'$.outcomeId')=json_extract(event.context,'$.outcomeId'))
    ORDER BY event.created_at DESC, event.event_id DESC LIMIT 25`)
    .bind(owner, feedbackKey(target), target.revision)
    .all<Omit<AgentOutcome, "evidence"> & { evidence: string }>();
  return results.map(row => ({ ...row, evidence: JSON.parse(row.evidence) as string[] }));
}

export class FeedbackError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function appendFeedback(
  db: D1Database,
  owner: string,
  input: {
    requestId: string;
    threadId: string;
    revision: number;
    kind: string;
    actor: string;
    actorId?: string;
    note: string;
    context?: FeedbackEvent["context"];
  },
  grantId?: string,
  grantScope?: string,
) {
  const { requestId, threadId, revision, kind, actor, note } = input;
  const actorId = input.actorId ?? owner;
  const scopeGuard = grantScope
    ? "AND json_array_length(scopes)=1 AND json_extract(scopes, '$[0]')=? AND length(trim(name))>0 AND julianday(expires_at)<=julianday('now','+30 days')"
    : "";
  const guard = grantId ? `AND EXISTS (SELECT 1 FROM _emdash_api_tokens
      WHERE user_id=? AND id=? AND julianday(expires_at)>julianday('now') ${scopeGuard})` : "";
  const bindings = grantId ? [owner, grantId, ...(grantScope ? [grantScope] : [])] : [];
  const throttle = grantScope === projectScope && grantId && actorId !== owner;
  const room = `(SELECT COUNT(*) FROM composer_owner_feedback WHERE owner_id=? AND actor_id=?
    AND julianday(created_at)>julianday('now','-1 minute')) < 30`;
  const context = JSON.stringify(input.context ?? {});
  await db.prepare(`INSERT INTO composer_owner_feedback
      (owner_id,event_id,thread_id,revision,kind,actor,actor_id,note,context,created_at)
    SELECT ?,?,?,?,?,?,?,?,?,? WHERE COALESCE((
      SELECT MAX(revision) FROM composer_owner_feedback WHERE owner_id=? AND thread_id=?
    ),0)=? ${guard} ${throttle ? "AND " + room : ""} ON CONFLICT DO NOTHING`)
    .bind(owner, requestId, threadId, revision + 1, kind, actor, actorId, note, context,
      new Date().toISOString(), owner, threadId, revision, ...bindings, ...(throttle ? [owner, actorId] : [])).run();
  const stored = await db.prepare(`SELECT ${fields} FROM composer_owner_feedback
    WHERE owner_id=? AND event_id=? ${guard}`).bind(owner, requestId, ...bindings).first<Row>();
  if (!stored && throttle) {
    const limit = await db.prepare(`SELECT 1 AS throttled WHERE NOT (${room})`).bind(owner, actorId).first();
    if (limit) throw new FeedbackError("Thirty project updates in the past minute. Retry after a minute.", 429);
  }
  if (stored?.threadId !== threadId || stored.revision !== revision + 1 ||
    stored.kind !== kind || stored.actorId !== actorId || stored.actor !== actor || stored.note !== note || stored.context !== context)
    throw new FeedbackError("The thread changed. Reload it before adding your update.", 409);
  return readThread(db, owner, threadId);
}

export async function saveResearchFinding(
  db: D1Database,
  owner: string,
  input: z.infer<typeof researchFinding>,
  context: Pick<FeedbackContext, "environment" | "build">,
  resolveDecision: (link: string) => Promise<ResearchDecisionReference>,
) {
  // The same issue and evidence permalink identify one result, including across browser sessions.
  const issue = input.issue.toLowerCase();
  const report = new URL(input.report).href;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(JSON.stringify([issue, report]))));
  const hex = Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const threadId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
  const decision = input.decision ? await resolveDecision(input.decision) : undefined;
  const source = input.source === "agent" ? "agent" as const : undefined;
  const sameFinding = (thread: FeedbackThread) => {
    const { title, target } = thread.context;
    if (target.type === "research" && target.source === source && title === input.title &&
      thread.events[0].note === input.note && target.decision?.id === decision?.id &&
      target.decision?.responseRevision === decision?.responseRevision) return thread;
    throw new FeedbackError("This evidence is already in the Inbox. Find it by issue link and add a reply, or save a new evidence revision.", 409);
  };
  const existing = await readThread(db, owner, threadId);
  if (existing) return sameFinding(existing);
  try {
    return await appendFeedback(db, owner, {
      requestId: input.requestId, threadId, revision: 0, kind: "research",
      note: input.note, actor: "owner", context: {
        ...context, incident: false, key: `research:${issue}`,
        project: new URL(issue).pathname.split("/")[2],
        title: input.title, url: issue,
        target: { type: "research", report, ...(source ? { source } : {}), ...(decision ? { decision } : {}) },
      },
    });
  } catch (error) {
    if (!(error instanceof FeedbackError) || error.status !== 409) throw error;
    const concurrent = await readThread(db, owner, threadId);
    if (!concurrent) throw error;
    return sameFinding(concurrent);
  }
}

export async function projectAgents(db: D1Database, owner: string) {
  const { results } = await db.prepare(`SELECT id, name, expires_at AS expiresAt FROM _emdash_api_tokens
    WHERE user_id=? AND length(trim(name))>0 AND json_array_length(scopes)=1 AND json_extract(scopes,'$[0]')=?
    AND julianday(expires_at)>julianday('now') AND julianday(expires_at)<=julianday('now','+30 days')
    ORDER BY name, id`).bind(owner, projectScope).all<ProjectAgent>();
  return results;
}

async function ownerRun(
  db: D1Database, owner: string, thread: FeedbackThread,
  input: Exclude<z.infer<typeof feedbackMutation>, { action: "open" }>,
): Promise<ProjectRun | undefined> {
  const run = thread.run;
  const goal = run?.goal ?? thread.events[0].note;
  const action = input.action;
  const project = thread.context.target.type === "project" && !thread.context.incident;
  if (Object.hasOwn(projectControls, action) && (!project || thread.state !== "open" ||
    !controlsFor(run).includes(action as ProjectControl) || (thread.awaiting && action !== "takeover")))
    throw new FeedbackError("Read the current goal before changing control.", 409);
  switch (action) {
    case "delegate": {
      const agent = (await projectAgents(db, owner)).find(a => a.id === input.agentId);
      if (!agent) throw new FeedbackError("Choose a current project evidence grant.", 409);
      return { id: input.requestId, policy: runPolicy, goal: input.note, agent, state: "queued", next: "Claim this goal before starting." };
    }
    case "takeover":
    case "stop":
      return { ...run, policy: runPolicy, id: run?.id ?? input.requestId, goal, lease: undefined,
        state: action === "stop" ? "stopped" : "manual",
        next: action === "stop" ? "No agent work pending." : "Record your own evidence or delegate again." };
    case "pause":
      return { ...run!, state: "paused", lease: undefined };
    case "redirect":
      return { id: input.requestId, policy: runPolicy, goal: input.note, agent: run!.agent,
        state: "queued", next: "Claim the revised goal. Check the new scope before continuing." };
    case "resume":
      return { ...run!, state: "queued", lease: undefined };
    case "attempt":
      if (run) return { ...run, state: "review", lease: undefined, next: "Review the evidence." };
      break;
    case "return":
      if (run) {
        if (!run.agent || !(await projectAgents(db, owner)).some(agent => agent.id === run.agent?.id))
          throw new FeedbackError("Take over before assigning another agent.", 409);
        return { id: input.requestId, policy: runPolicy, goal: input.note, agent: run.agent,
          state: "queued", next: "Check the earlier evidence before continuing." };
      }
      break;
    case "reopen-evidence":
      if (run) return { ...run, state: "manual", lease: undefined, next: "Record your own evidence or delegate again." };
      break;
    case "resolve-evidence":
      if (run) return { ...run, state: "resolved", lease: undefined, next: "No further work." };
  }
}

export async function saveOwnerFeedback(
  db: D1Database,
  owner: string,
  input: z.infer<typeof feedbackMutation>,
  resolve: (target: FeedbackTarget) => Promise<Omit<FeedbackContext, "incident" | "key" | "target">>,
) {
  if (input.action === "open") {
    const existing = await readThread(db, owner, input.requestId);
    const context = existing?.context ?? {
      ...(await resolve(input.target)),
      incident: input.incident,
      ...(input.annotation ? { annotation: input.annotation } : {}),
      key: feedbackKey(input.target),
      target: input.target,
    };
    if (JSON.stringify(context.target) !== JSON.stringify(input.target) || context.incident !== input.incident || context.annotation !== input.annotation)
      throw new FeedbackError("Start a new report for the changed target.", 409);
    return appendFeedback(db, owner, {
      requestId: input.requestId, threadId: input.requestId, revision: 0,
      kind: input.kind, note: input.note, actor: "owner", context,
    });
  }
  const thread = await readThread(db, owner, input.threadId);
  if (!thread) throw new FeedbackError("Feedback thread unavailable.", 404);
  const retry = thread.events.find((event) => event.id === input.requestId);
  if (retry) {
    if (!retry.isOwner || retry.kind !== input.action || retry.note !== input.note ||
      retry.revision !== input.revision + 1 ||
      (input.action === "delegate" && (!("run" in retry.context) || retry.context.run?.agent?.id !== input.agentId)) ||
      (input.action === "attempt" && (!("evidence" in retry.context) ||
        JSON.stringify(retry.context.evidence) !== JSON.stringify(input.evidence))))
      throw new FeedbackError("Use the original request for a retry.", 409);
    return thread;
  }
  if (thread.events.at(-1)?.revision !== input.revision)
    throw new FeedbackError("The thread changed. Reload it before adding your update.", 409);
  const run = await ownerRun(db, owner, thread, input);
  if (!Object.hasOwn(projectControls, input.action)) {
    const projectRequest = thread.context.target.type === "project" && !thread.context.incident;
    const allowed = input.action === "resolve-evidence" ? projectRequest && thread.state === "open" :
      input.action === "reopen-evidence" ? projectRequest && thread.state === "closed" :
      input.action === "reply" ||
      (input.action === "return" && projectRequest && thread.state === "open" && thread.awaiting === "attempt") ||
      (input.action === "attempt" && thread.state === "open" && thread.context.target.type !== "research") ||
      (thread.context.incident && (thread.state === "closed" ? input.action === "reopen" :
        input.action !== "reopen" &&
        (input.action !== "satisfied" || thread.events.some((event) => event.kind === "attempt"))));
    if (!allowed) throw new FeedbackError("That action is unavailable for this thread.", 409);
  }
  const grantId = run?.state === "queued" ? run.agent?.id : undefined;
  return appendFeedback(db, owner, {
    requestId: input.requestId, threadId: input.threadId, revision: input.revision,
    kind: input.action, note: input.note, actor: "owner",
    context: { ...(input.action === "attempt" ? { evidence: input.evidence } : {}), ...(run ? { run } : {}) },
  }, grantId, grantId ? projectScope : undefined);
}
