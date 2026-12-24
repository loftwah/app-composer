import type { APIRoute } from "astro";
import type { D1Database } from "@cloudflare/workers-types";
import { env } from "cloudflare:workers";
import { z } from "zod";
import build from "../lib/build.json";
import { deliveryFeedback } from "../../lib/delivery/owner-email.mjs";
import paperEdit from "../../public/campaign/who-keeps-the-map/keep-a-copy-paper-v1.json";
import campaign from "../../public/campaign/who-keeps-the-map/production-notes.json";
import { adminDecisions, findSavedDecisionResponse } from "../lib/portfolio-decision-contract.ts";
import { readComposerReceiptHistory, readProjectFeedbackIdentity } from "../lib/command-centre.ts";
import { compareReleaseToProduction } from "../lib/command-centre-contract.ts";
import { acknowledgeInboxReview, compareSavedInboxReview, listSavedInboxReviews, readSavedInboxReview, saveInboxReview } from "../lib/inbox-weekly-review.ts";
import { readInboxReviewSchedule, updateInboxReviewSchedule } from "../lib/inbox-review-schedule.ts";
import { decisionHistory, getDecision } from "../lib/portfolio-decisions.ts";
import { publicPagePaths } from "../lib/public-pages.mjs";
import { artworkRevision, publicShareArtwork } from "../lib/share-catalogue-asset.ts";
import {
  feedbackKey, feedbackMutation, feedbackTarget, inboxReviewMutation, inboxScheduleMutation, projectFeedbackId, researchDecisionLink, researchFinding,
  type FeedbackTarget, type ProjectFeedbackTarget, type ProjectProductionComparison,
} from "../lib/owner-feedback-contract.ts";
import { FeedbackError, decisionAgentOutcomes, listInboxReview, listProjectEvidenceRequests, listThreads, projectAgents, readThread, saveOwnerFeedback, saveResearchFinding } from "../lib/owner-feedback.ts";

export const prerender = false;

const runtime = env as unknown as { DB?: D1Database; RESOURCE_ENVIRONMENT?: string; PUBLIC_ORIGIN?: string };
const filmRevision = campaign.outputs["keep-a-copy.mp4"].sha256;
const readInput = z.strictObject({
  thread: z.uuid().optional(),
  review: z.uuid().optional(),
  target: z.string().max(512).optional(),
  query: z.string().max(150).optional(),
  project: projectFeedbackId.optional(),
  kind: z.enum(["research", "incidents", "review", "agent-outcomes", "project-requests", "project-agents", "project-production", "weekly-threads", "weekly-releases", "weekly-saved", "weekly-comparison", "weekly-schedule"]).optional(),
});

class ProjectRevisionChanged extends FeedbackError {
  readonly currentProjectTarget: ProjectFeedbackTarget;
  constructor(currentProjectTarget: ProjectFeedbackTarget) {
    super("Production moved to another revision. Review the new source before filing your draft.", 409);
    this.currentProjectTarget = currentProjectTarget;
  }
}

async function contextFor(target: FeedbackTarget, db: D1Database, owner: string, origin: string) {
  const context = {
    environment: runtime.RESOURCE_ENVIRONMENT ?? "local",
    build: build.commit,
  };
  const stale = new FeedbackError("This target changed. Reopen it to get the current version.", 409);
  switch (target.type) {
    case "page":
      if (target.revision !== build.commit || !publicPagePaths.includes(target.path)) throw stale;
      return { ...context, project: "App Composer", title: target.path === "/" ? "App Composer home" : target.path, url: new URL(target.path, origin).href };
    case "delivery": {
      const delivery = deliveryFeedback(target.id);
      if (!delivery || target.revision !== build.commit) throw stale;
      return { ...context, project: "App Composer", title: `Delivery feedback · ${target.id}`,
        url: new URL(delivery.path, origin).href };
    }
    case "artwork": {
      const result = await publicShareArtwork(target.id);
      if (result.status === 503) throw new FeedbackError("The artwork catalogue is temporarily unavailable.", 503);
      if (result.status !== 200 || target.revision !== await artworkRevision(result.artwork)) throw stale;
      return { ...context, project: "Composer Share", title: result.artwork.title, url: new URL("/share/artwork/" + target.id, origin).href };
    }
    case "film": {
      const paper = target.revision === paperEdit.output.sha256;
      if (target.revision !== filmRevision && !paper) throw stale;
      if (target.endMs !== undefined && target.endMs <= target.startMs)
        throw new FeedbackError("Choose an end time after the start time.", 400);
      const url = new URL("/share/who-keeps-the-map", origin);
      if (paper) url.searchParams.set("cut", "paper");
      url.searchParams.set("at", String(target.startMs / 1000));
      url.hash = "trailer";
      return { ...context, project: "Who Keeps the Map?", title: paper ? "Keep a Copy · Paper ending" : "Keep a Copy", url: url.href };
    }
    case "decision": {
      const detail = await getDecision(db, owner, target.id).catch((error: unknown) => {
        if (error instanceof Error && "code" in error && error.code === "NOT_FOUND") throw stale;
        throw error;
      });
      if (detail.briefRevision !== target.revision) throw stale;
      const url = new URL(adminDecisions, origin);
      url.searchParams.set("id", target.id);
      return { ...context, project: detail.decision.project, title: detail.decision.question, url: url.href };
    }
    case "project": {
      const evidence = await readProjectFeedbackIdentity(target.id);
      if (evidence?.live.state !== "ok")
        throw new FeedbackError("The project's production revision could not be confirmed. Try again.", 503);
      if (evidence.live.revision !== target.revision)
        throw new ProjectRevisionChanged({ ...target, revision: evidence.live.revision });
      return {
        ...context,
        project: evidence.label,
        title: "Project evidence · " + evidence.label,
        url: "https://github.com/" + target.id + "/commit/" + target.revision,
      };
    }
  }
}

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

const route: APIRoute = async ({ locals, request, url }) => {
  const owner = locals.user;
  if (owner?.role !== 50 || request.headers.has("Authorization"))
    return json({ error: "Sign in as a Composer administrator to use owner feedback." }, 403);
  if (!runtime.DB) return json({ error: "Owner feedback is temporarily unavailable." }, 503);

  const db = runtime.DB;
  const schedulesAvailable = runtime.PUBLIC_ORIGIN === "https://composer.loftwah.com";
  try {
    if (request.method === "GET") {
      const { thread, target, query, kind, project, review: reviewId } = readInput.parse(Object.fromEntries(url.searchParams));
      if (kind === "project-agents") {
        if (url.searchParams.size !== 1) return json({ error: "Read the project agent list separately." }, 400);
        return json({ agents: await projectAgents(db, owner.id) });
      }
      if (kind === "project-requests") {
        if (!project || url.searchParams.getAll("project").length !== 1 || thread || target || query || reviewId)
          return json({ error: "Choose one project to read its evidence requests." }, 400);
        return json(await listProjectEvidenceRequests(db, owner.id, project));
      }
      if (project) return json({ error: "Open project evidence requests to use that project filter." }, 400);
      if (reviewId && kind !== "weekly-saved" && kind !== "weekly-comparison")
        return json({ error: "Open that record in the saved weekly reviews." }, 400);
      if (kind === "project-production") {
        if (!thread || target || query || url.searchParams.getAll("thread").length !== 1)
          return json({ error: "Open one Inbox project request to check production." }, 400);
        const item = await readThread(db, owner.id, thread);
        const saved = feedbackTarget.safeParse(item?.context.target);
        if (!saved.success || saved.data.type !== "project")
          return json({ error: "Project evidence request unavailable." }, 404);
        const { id, revision } = saved.data;
        const evidence = await readProjectFeedbackIdentity(id);
        const production: ProjectProductionComparison = evidence?.live.state === "ok"
          ? { ...compareReleaseToProduction(id, revision, evidence.live), checkedAt: evidence.live.fetchedAt }
          : { state: "unknown" };
        return json({ production });
      }
      if (kind === "weekly-schedule") {
        if (thread || target || query) return json({ error: "Open the weekly schedule without a thread or search filter." }, 400);
        return json({ available: schedulesAvailable, schedule: schedulesAvailable ? await readInboxReviewSchedule(db, owner.id) : null });
      }
      if (kind === "weekly-saved" || kind === "weekly-comparison") {
        if (thread || target || query) return json({ error: "Open the weekly review without a thread or search filter." }, 400);
        if (kind === "weekly-comparison" && !reviewId) return json({ error: "Choose a saved review to compare." }, 400);
        if (!reviewId) return json({ reviews: await listSavedInboxReviews(db, owner.id) });
        const review = await readSavedInboxReview(db, owner.id, reviewId);
        if (!review) return json({ error: "That weekly review is unavailable." }, 404);
        return kind === "weekly-comparison"
          ? json({ comparison: await compareSavedInboxReview(db, owner.id, review) })
          : json({ review });
      }
      if (kind === "agent-outcomes") {
        const decision = feedbackTarget.parse(JSON.parse(target ?? "null"));
        if (decision.type !== "decision" || thread || query)
          return json({ error: "Select a decision brief to read its agent outcomes." }, 400);
        return json({ outcomes: await decisionAgentOutcomes(db, owner.id, decision) });
      }
      if (kind === "weekly-threads" || kind === "weekly-releases") {
        if (thread || target || query) return json({ error: "Open the weekly review without a thread or search filter." }, 400);
        if (kind === "weekly-releases") return json({ history: await readComposerReceiptHistory() });
        const [review, incidents, projectRequests, research] = await Promise.allSettled([
          listInboxReview(db, owner.id, "review"),
          listInboxReview(db, owner.id, "incident-follow-up"),
          listInboxReview(db, owner.id, "project-requests"),
          listInboxReview(db, owner.id, "research"),
        ]);
        return json({
          review: review.status === "fulfilled" ? review.value : null,
          incidents: incidents.status === "fulfilled" ? incidents.value : null,
          research: research.status === "fulfilled" ? research.value : null,
          projectRequests: projectRequests.status === "fulfilled" ? projectRequests.value : null,
        });
      }
      if (thread) {
        const item = await readThread(db, owner.id, thread);
        return item ? json({ thread: item }) : json({ error: "Feedback thread unavailable." }, 404);
      }
      const key = target ? feedbackKey(feedbackTarget.parse(JSON.parse(target))) : "";
      return json({ threads: await listThreads(db, owner.id, key, query, kind) });
    }
    if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("Content-Type")?.split(";")[0] !== "application/json")
      return json({ error: "Open Composer directly to save feedback." }, 403);
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "Enter a note." }, 400);
    const decoder = new TextDecoder();
    let body = "";
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 20000) {
        await reader.cancel();
        return json({ error: "Keep the note to 4,000 characters." }, 413);
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
    const payload: unknown = JSON.parse(body);
    const action = payload && typeof payload === "object" && "action" in payload ? payload.action : null;
    if (action === "set-weekly-schedule" || action === "retry-weekly-schedule") {
      if (!schedulesAvailable) return json({ error: "Weekly preparation runs on the production workspace." }, 409);
      return json({ schedule: await updateInboxReviewSchedule(db, owner.id, inboxScheduleMutation.parse(payload)) });
    }
    if (action === "save-weekly-review" || action === "acknowledge-weekly-review") {
      const value = inboxReviewMutation.parse(payload);
      const review = value.action === "save-weekly-review"
        ? await saveInboxReview(db, owner.id, value.requestId, build.commit)
        : await acknowledgeInboxReview(db, owner.id, value.review);
      return json({ review });
    }
    if (action === "research") {
      const value = researchFinding.parse(payload);
      const thread = await saveResearchFinding(db, owner.id, value, {
        build: build.commit, environment: runtime.RESOURCE_ENVIRONMENT ?? "local",
      }, async (link) => {
        const target = researchDecisionLink(link, url.origin);
        if (!target)
          throw new FeedbackError("Use a link to a Decision in this Composer workspace.", 400);
        const { id, responseRevision } = target;
        const detail = await getDecision(db, owner.id, id).catch((error: unknown) => {
          if (error instanceof Error && "code" in error && error.code === "NOT_FOUND")
            throw new FeedbackError("That Decision is unavailable in this workspace.", 404);
          throw error;
        });
        if (responseRevision === null) return { id, revision: detail.briefRevision };
        const response = await findSavedDecisionResponse(detail, responseRevision, async (before) =>
          (await decisionHistory(db, owner.id, id, before)).revisions,
        );
        if (!response)
          throw new FeedbackError("That saved response is unavailable in this Composer workspace.", 404);
        return { id, revision: detail.briefRevision, responseRevision };
      });
      return json({ thread });
    }
    const value = feedbackMutation.parse(payload);
    return json({ thread: await saveOwnerFeedback(db, owner.id, value,
      (target) => contextFor(target, db, owner.id, url.origin)) });
  } catch (error) {
    if (error instanceof ProjectRevisionChanged)
      return json({ error: error.message, currentProjectTarget: error.currentProjectTarget }, error.status);
    if (error instanceof FeedbackError) return json({ error: error.message }, error.status);
    if (error instanceof SyntaxError || error instanceof z.ZodError)
      return json({ error: "Check the target and note, then try again." }, 400);
    console.error("Owner feedback operation failed", error instanceof Error ? error.name : "unknown");
    return json({ error: "Owner feedback is temporarily unavailable. Your draft is still here." }, 503);
  }
};

export const GET = route;
export const POST = route;
