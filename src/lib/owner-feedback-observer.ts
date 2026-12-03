import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { feedbackEvidenceUrl, isAgentOutcomeKind } from "./owner-feedback-contract.ts";
import { FeedbackError, appendFeedback, listThreads, readThread } from "./owner-feedback.ts";

export const observerPluginId = "composer-feedback-observer";
export const observerScope = `mcp:tools:${observerPluginId}`;
const workspace = z.literal("app-composer");
export const readFeedbackEvidence = z.strictObject({
  workspace,
  threadId: z.uuid().optional(),
  targetKey: z.string().min(1).max(240).optional(),
});
const findingFields = {
  workspace,
  threadId: z.uuid(),
  revision: z.number().int().positive(),
  requestId: z.uuid(),
  note: z.string().max(4000).refine((value) => value.trim().length > 0),
  evidence: z.array(feedbackEvidenceUrl).min(1).max(6),
};
// MCP clients expect an object at the root of the published tool schema.
export const postFeedbackFinding = z.strictObject({
  ...findingFields,
  kind: z.enum(["finding", "recommendation", "agent-question", "agent-decision", "amend-decision", "withdraw-decision"]),
  rationale: z.string().trim().min(1).max(2000).optional(),
  supersedes: z.uuid().optional(),
}).superRefine((input, ctx) => {
  if (isAgentOutcomeKind(input.kind) !== (input.rationale !== undefined))
    ctx.addIssue({ code: "custom", path: ["rationale"], message: "Supply a rationale for an agent decision, amendment or withdrawal." });
  const updatesPrior = input.kind === "amend-decision" || input.kind === "withdraw-decision";
  if (updatesPrior !== (input.supersedes !== undefined))
    ctx.addIssue({ code: "custom", path: ["supersedes"], message: "Identify the latest outcome event when amending or withdrawing it." });
});
const maxGrantLifetime = 30 * 24 * 60 * 60 * 1000;

export function resolveFeedbackObserver(db: D1Database, owner: string, authorization: string | null, now = Date.now()) {
  return resolveFeedbackGrant(db, owner, authorization, observerScope, now);
}

export async function resolveFeedbackGrant(
  db: D1Database, owner: string, authorization: string | null, scope: string, now = Date.now(),
) {
  const match = authorization?.match(/^Bearer (ec_pat_[A-Za-z0-9_-]{20,100})$/);
  if (!match) throw new FeedbackError("A named feedback observer token is required.", 403);
  const hashBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(match[1])));
  // EmDash stores the complete token digest as unpadded base64url.
  const hash = btoa(String.fromCharCode(...hashBytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const grant = await db.prepare(`SELECT id, name, scopes, expires_at AS expiresAt
    FROM _emdash_api_tokens WHERE token_hash=? AND user_id=?`).bind(hash, owner)
    .first<{ id: string; name: string; scopes: string; expiresAt: string | null }>();
  const expiry = Date.parse(grant?.expiresAt ?? "");
  if (!grant || !Number.isFinite(expiry) || expiry <= now || expiry > now + maxGrantLifetime ||
    grant.name.trim().length < 1 || JSON.stringify(JSON.parse(grant.scopes)) !== JSON.stringify([scope]))
    throw new FeedbackError("Use an expiring token with only the scope required by this tool.", 403);
  return grant;
}

export async function readObserverThreads(db: D1Database, owner: string, input: z.infer<typeof readFeedbackEvidence>) {
  if (!input.threadId) return { threads: await listThreads(db, owner, input.targetKey, "", "feedback") };
  const thread = await readThread(db, owner, input.threadId, "feedback");
  if (!thread) throw new FeedbackError("Feedback thread unavailable.", 404);
  return { thread };
}

export async function addObserverFinding(db: D1Database, owner: string, grant: { id: string; name: string },
  input: z.infer<typeof postFeedbackFinding>) {
  const thread = await readThread(db, owner, input.threadId, isAgentOutcomeKind(input.kind) ? "decision" : "feedback");
  if (!thread) throw new FeedbackError("Feedback thread unavailable.", 404);
  const retry = thread.events.some(({ id }) => id === input.requestId);
  if (!retry) {
    if (thread.events.at(-1)?.revision !== input.revision)
      throw new FeedbackError("The thread changed. Reload it before adding your finding.", 409);
    if (thread.state === "closed")
      throw new FeedbackError("The owner closed this incident.", 409);
  }
  const evidence = input.evidence.map((href) => new URL(href).href);
  let context: { evidence: string[]; outcomeId?: string; rationale?: string; supersedes?: string } = { evidence };
  if (isAgentOutcomeKind(input.kind)) {
    let outcomeId = input.requestId;
    if (input.supersedes) {
      const prior = thread.events.find(event => event.id === input.supersedes);
      if (!prior || prior.isOwner || prior.actorId !== grant.id || !isAgentOutcomeKind(prior.kind) ||
        prior.kind === "withdraw-decision" || !("outcomeId" in prior.context) || !prior.context.outcomeId)
        throw new FeedbackError("Select an active outcome recorded by this observer.", 409);
      outcomeId = prior.context.outcomeId;
      if (!retry && thread.events.some(event =>
        event.revision > prior.revision && "outcomeId" in event.context && event.context.outcomeId === outcomeId))
        throw new FeedbackError("The agent outcome changed. Read its latest event before updating it.", 409);
    }
    context = { evidence, outcomeId, rationale: input.rationale, ...(input.supersedes ? { supersedes: input.supersedes } : {}) };
  }
  return { thread: await appendFeedback(db, owner, {
    ...input, actor: grant.name, actorId: grant.id, context,
  }, grant.id) };
}
