import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { PluginRouteError } from "emdash";
import type { z } from "zod";
import type { Decision } from "./portfolio-decision-contract.ts";
import { getBrief, recordDecision, storeDecisionBrief } from "./portfolio-decisions.ts";
import {
  accountHasInteraction, followingReview, socialChoiceLabels, socialChoices, socialSnapshot,
  type ReviewCohort, type socialRead, type socialSave, type SocialAccount, type SocialResponse, type SocialReviewResult, type SocialSnapshot,
} from "./private-social-review.ts";

const decisionId = (id: string) => `x-follow-${id}`;
// The reserved backups prefix is excluded from EmDash's generic media file route.
const snapshotKey = (owner: string) => `backups/private/social-review/v1/${encodeURIComponent(owner)}.json`;
const reviewSize = 10;
const postSize = 20;

function unavailable() {
  return new PluginRouteError("UNAVAILABLE", "The private snapshot store is unavailable.", 503);
}

async function readSnapshot(bucket: R2Bucket | undefined, owner: string) {
  if (!bucket) throw unavailable();
  const object = await bucket.get(snapshotKey(owner));
  if (!object) return null;
  return { data: await object.json<SocialSnapshot>(), etag: object.etag };
}

export async function importSocialSnapshot(bucket: R2Bucket | undefined, owner: string, input: unknown) {
  if (!bucket) throw unavailable();
  const parsed = socialSnapshot.safeParse(input);
  if (!parsed.success)
    throw new PluginRouteError("INVALID_SNAPSHOT", "This file did not match the archive snapshot or its counts.", 400);
  const key = snapshotKey(owner);
  const previous = await bucket.head(key);
  if (previous?.customMetadata?.generated &&
      Date.parse(previous.customMetadata.generated) > Date.parse(parsed.data.generated))
    throw new PluginRouteError("STALE_SNAPSHOT", "A newer archive is already in Decisions.", 409);
  const written = await bucket.put(key, JSON.stringify(parsed.data), {
    httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" },
    customMetadata: { generated: parsed.data.generated },
    onlyIf: previous ? { etagMatches: previous.etag } : { etagDoesNotMatch: "*" },
  });
  if (!written)
    throw new PluginRouteError("SNAPSHOT_CHANGED", "The snapshot changed. Reload before importing.", 409);
  return { generated: parsed.data.generated, following: parsed.data.coverage.following };
}

async function responses(db: D1Database, owner: string) {
  const records = await db.prepare(`
    SELECT decision_id, revision, selected, note
    FROM composer_decision_responses AS response
    WHERE owner_id = ? AND decision_id GLOB 'x-follow-[0-9]*'
      AND revision = (
        SELECT MAX(latest.revision) FROM composer_decision_responses latest
        WHERE latest.owner_id = response.owner_id AND latest.decision_id = response.decision_id
      )
  `).bind(owner).all<{ decision_id: string; revision: number; selected: string; note: string }>();
  return new Map(records.results.map((row) => {
    const first = (JSON.parse(row.selected) as string[])[0];
    return [row.decision_id.slice("x-follow-".length), {
      revision: row.revision, note: row.note, choice: socialChoices.find((choice) => choice === first),
    }] as const;
  }));
}

function accountCohort(account: SocialAccount, response?: SocialResponse): ReviewCohort {
  if (response?.choice === "protect" || response?.choice === "keep") return "kept";
  if (response?.choice) return "set-aside";
  if (account.mutual) return accountHasInteraction(account) ? "connected" : "quiet";
  return accountHasInteraction(account) ? "one-way" : "both";
}

export async function getSocialReview(
  db: D1Database, bucket: R2Bucket | undefined, owner: string, input: z.infer<typeof socialRead>,
): Promise<SocialReviewResult | null> {
  const stored = await readSnapshot(bucket, owner);
  if (!stored) return null;
  const { coverage, generated, partial, sourceSha, writing, accounts, posts } = stored.data;
  const saved = await responses(db, owner);
  const cohorts = { both: 0, "one-way": 0, quiet: 0, connected: 0, kept: 0, "set-aside": 0 };
  const outcomes = { keep: 0, remove: 0, defer: 0, protect: 0 };
  let profiles = 0;
  const classified = accounts.map((account) => {
    if (account.profile) profiles++;
    const response = saved.get(account.id);
    const cohort = accountCohort(account, response);
    cohorts[cohort]++;
    if (response?.choice) outcomes[response.choice]++;
    return { ...account, response, cohort };
  });
  const answered = cohorts.kept + cohorts["set-aside"];
  const common = { coverage, generated, partial, sourceSha, etag: stored.etag, answered, cohorts, outcomes, profiles };

  if (input.tab === "posts") {
    const page = Math.min(input.page ?? 0, Math.max(0, Math.ceil(posts.length / postSize) - 1));
    return { ...common, page, size: postSize, total: posts.length, accounts: [], writing,
      posts: posts.slice(page * postSize, (page + 1) * postSize) };
  }
  const needle = input.query.toLowerCase().replace(/^@/, "");
  const cohort = input.tab === "review" && !input.account ? input.cohort ?? "both" : undefined;
  const filtered = classified.filter((row) => (

    (!cohort || row.cohort === cohort) &&
    (!needle || [
      row.id, row.handle, row.live?.handle, row.profile?.name, row.profile?.bio, ...(row.profile?.tags ?? []),
    ].some((value) => value?.toLowerCase().includes(needle))) &&
    (input.filter === "all" ||
      (input.filter === "mutual" && row.mutual) ||
      (input.filter === "one-way" && !row.mutual) ||
      (input.filter === "unreviewed" && !saved.get(row.id)?.choice) ||
      (input.filter === "protected" && saved.get(row.id)?.choice === "protect"))
  ));
  if (input.account && !filtered.some((row) => row.id === input.account))
    throw new PluginRouteError("ACCOUNT_MISSING", "That account is absent from this view.", 404);

  const matching = input.account ? filtered.filter((row) => row.id === input.account) : filtered;
  if (cohort === "both" || cohort === "quiet") {
    // Prefer accounts with a usable identity, followed by stable archive order.
    matching.sort((a, b) => Number(Boolean(b.live?.handle || b.handle)) - Number(Boolean(a.live?.handle || a.handle)));
  }
  if (cohort === "one-way") {
    matching.sort((a, b) =>
      (a.recent ?? 0) - (b.recent ?? 0) ||
      (a.last.interaction ?? "").localeCompare(b.last.interaction ?? ""),
    );
  }
  const page = Math.min(input.page ?? 0, Math.max(0, Math.ceil(matching.length / reviewSize) - 1));
  return {
    ...common, cohort, page, size: reviewSize, total: matching.length, posts: [],
    accounts: matching.slice(page * reviewSize, (page + 1) * reviewSize),
  };
}

const pitches = {
  keep: "Keep this account in your feed.",
  remove: "Record a candidate for your own individual review on X.",
  defer: "Come back to this account when you have more evidence.",
  protect: "Preserve this follow in future reviews.",
};

export async function saveSocialReview(
  db: D1Database, bucket: R2Bucket | undefined, owner: string, input: z.infer<typeof socialSave>,
): Promise<SocialResponse> {
  const current = await readSnapshot(bucket, owner);
  if (!current || current.etag !== input.etag)
    throw new PluginRouteError("SNAPSHOT_CHANGED", "The archive changed. Reload before saving.", 409);
  if (!current.data.accounts.some(({ id }) => id === input.account))
    throw new PluginRouteError("ACCOUNT_MISSING", "The account is absent from this snapshot.", 404);

  const id = decisionId(input.account);
  try {
    await getBrief(db, owner, id);
  } catch (error) {
    if (!(error instanceof PluginRouteError) || error.code !== "NOT_FOUND") throw error;
    const brief: Decision = {
      id, project: "X following review", category: "Working preferences", tags: ["Following review"],
      question: `What would you do with X account ${input.account}?`,
      context: "Use the private following review to compare the evidence and add your reason. Choices here only record your judgement.",
      maxSelections: 1,
      sources: [
        { label: "Private following evidence", url: `https://composer.loftwah.com${followingReview}?account=${input.account}` },
        { label: "Open the account on X", url: `https://x.com/i/user/${input.account}` },
      ],
      options: socialChoices.map((choice) => ({
        id: choice, title: socialChoiceLabels[choice], pitch: pitches[choice],
        outcome: "Your answer stays in Decisions.", pro: pitches[choice], con: "You can update this choice later.",
      })),
    };
    await storeDecisionBrief(db, owner, brief);
  }
  const saved = await recordDecision(db, owner, {
    id, revision: input.revision, selected: input.choice ? [input.choice] : [], note: input.note,
  });
  return { revision: saved.revision, choice: input.choice, note: saved.note };
}
