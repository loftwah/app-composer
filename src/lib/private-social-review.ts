import { z } from "zod";

export const followingReview = "/_emdash/admin/plugins/composer-decisions/following";
export const socialImportBytes = 8 * 1024 * 1024;

const id = z.string().regex(/^[1-9][0-9]{0,19}$/);
const timestamp = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
const counts = z.record(z.string(), count);
const recommendation = z.enum(["keep", "review", "defer"]);
const activity = z.object({
  interaction: timestamp.optional(),
  accountPost: timestamp.optional(),
  accountPostId: id.optional(),
});
export const liveAccountEvidence = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("post-observed"),
    checkedAt: timestamp,
    handle: z.string().regex(/^[a-zA-Z0-9_]{1,15}$/),
    postId: id,
    postedAt: timestamp,
  }).refine(({ checkedAt, postedAt }) => Date.parse(postedAt) <= Date.parse(checkedAt), "Activity cannot post after it was checked."),
  z.object({
    status: z.enum(["protected", "no-post-returned", "unavailable"]),
    checkedAt: timestamp,
    handle: z.string().regex(/^[a-zA-Z0-9_]{1,15}$/).optional(),
  }),
]);

const profileCard = z.object({
  name: z.string().max(200),
  bio: z.string().max(800),
  tags: z.array(z.string().max(40)).max(6),
  avatar: z.url({ protocol: /^https$/, hostname: /^pbs\.twimg\.com$/ }).max(500).refine((url) => {
    const source = new URL(url);
    return !source.username && !source.password &&
      /^\/(?:profile_images|sticky\/default_profile_images)\//.test(source.pathname);
  }).optional(),
  followers: count.optional(),
  posts: count.optional(),
  createdAt: timestamp.optional(),
});

const account = z.object({
  id,
  handle: z.string().regex(/^[a-zA-Z0-9_]{1,15}$/).optional(),
  mutual: z.boolean(),
  counts: z.object({ reply: count.optional(), mention: count.optional(), repost: count.optional(), like: count.optional() }),
  recent: count.optional(),
  last: activity,
  live: liveAccountEvidence.optional(),
  profile: profileCard.optional(),
  examples: z.array(z.object({
    kind: z.enum(["reply", "mention", "repost"]), id, date: timestamp,
    excerpt: z.string().min(1).max(440).optional(),
    member: z.string().regex(/^data\/tweets(?:-part\d+)?\.js$/).optional(),
    ordinal: count.optional(),
  })).max(4),
  action: recommendation,
  reason: z.string().min(1).max(320),
  clef: z.object({
    action: recommendation,
    confidence: z.number().min(0).max(1),
  }).optional(),
});

const observation = z.object({
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(700),
  evidence: z.array(id).max(6),
});

const breakdown = z.object({
  format: counts,
  topics: counts,
  year: counts,
  hour: z.array(count).length(24),
  humour: count,
});

export const socialSnapshot = z.object({
  schema: z.literal(1),
  generated: timestamp,
  sourceSha: z.string().regex(/^[a-f0-9]{64}$/),
  partial: z.boolean(),
  coverage: z.object({
    following: count, followers: count, followingRows: count, followerRows: count,
    mutual: count, direct: count, postActivity: count, handles: count,
    formats: counts, media: counts, ranked: count, metrics: counts,
    likes: count, handleBearingLikeLinks: count, joinedLikes: count.optional(), tweetMembers: counts, likeMembers: counts,
    postMediaFiles: count, dateStart: timestamp.nullable(), dateEnd: timestamp.nullable(),
  }),
  writing: z.object({ top: breakdown, all: breakdown, observations: z.array(observation).max(12).optional() }),
  accounts: z.array(account),
  posts: z.array(z.object({
    id, date: timestamp, text: z.string(), likes: count, reposts: count,
    format: z.string(), member: z.string().regex(/^data\/tweets(?:-part\d+)?\.js$/),
    ordinal: count, topics: z.array(z.string()), hour: count.max(23), year: count, humourCue: z.boolean(),
  })).max(100),
}).refine(({ accounts, coverage, posts }) => (
  accounts.length === coverage.following &&
  accounts.filter((row) => row.mutual).length === coverage.mutual &&
  new Set(accounts.map((row) => row.id)).size === accounts.length &&
  posts.length === Math.min(coverage.ranked, 100) &&
  new Set(posts.map((row) => row.id)).size === posts.length
), "The snapshot counts did not reconcile.");

export type SocialSnapshot = z.infer<typeof socialSnapshot>;
export type SocialAccount = SocialSnapshot["accounts"][number];

export const reviewCohorts = ["both", "one-way", "quiet", "connected", "kept", "set-aside"] as const;
export type ReviewCohort = typeof reviewCohorts[number];
export const reviewCohortCopy: Record<ReviewCohort, { title: string; detail: string }> = {
  both: { title: "Didn’t follow you back, no archived interactions", detail: "You followed these accounts at export. They didn’t follow you back, and the archive shows no linked reply, mention, repost or matched like from you." },
  "one-way": { title: "Didn’t follow you back, with archived interactions", detail: "You followed these accounts at export. They didn’t follow you back, and the archive shows at least one interaction from you." },
  quiet: { title: "Followed each other, no archived interactions", detail: "You followed each other at export. The archive has no linked interaction from you." },
  connected: { title: "Followed each other, with archived interactions", detail: "You followed each other at export, and the archive shows at least one interaction from you." },
  kept: { title: "Kept or protected", detail: "Your saved keep and protect choices." },
  "set-aside": { title: "Set aside", detail: "Accounts flagged for removal review or deferred. Open any card to change its choice." },
};

export function accountHasInteraction(account: SocialAccount) {
  const { reply, mention, repost, like } = account.counts;
  return Boolean(reply || mention || repost || like);
}

export const socialChoices = ["keep", "remove", "defer", "protect"] as const;
export const socialChoiceLabels = {
  keep: "Keep following", remove: "Consider removing", defer: "Defer", protect: "Protect",
};
export const quietPostingDays = 180;
export const activityFreshDays = 30;
const dayMs = 86_400_000;

export function postingEvidence(account: SocialAccount, now: number) {
  const observation = account.live;
  if (!observation) return "unchecked";
  if (observation.status === "protected") return "protected";
  if (now - Date.parse(observation.checkedAt) > activityFreshDays * dayMs) return "stale";
  if (observation.status !== "post-observed") return "unavailable";
  return Date.parse(observation.checkedAt) - Date.parse(observation.postedAt) >= quietPostingDays * dayMs
    ? "quiet" : "recent";
}

// Clef Flash scored ten synthetic archive evidence classes on a 0–4 rubric.
// No real account identity, profile or source text was sent to the model.
export const strongImportance = 2.4;
const clefImportance = {
  oneWay: { none: 0.2019, likes: 1.1439, historical: 1.3749, recent: 1.0964, repeated: 2.4827 },
  mutual: { none: 0.596, likes: 1.656, historical: 1.6345, recent: 1.6835, repeated: 3.1478 },
};

export function documentedImportance(account: SocialAccount) {
  const direct = (account.counts.reply ?? 0) + (account.counts.mention ?? 0) + (account.counts.repost ?? 0);
  const recent = account.recent ?? 0;
  const signal = direct
    ? recent >= 2 ? "repeated" : recent ? "recent" : "historical"
    : account.counts.like ? "likes" : "none";
  const score = clefImportance[account.mutual ? "mutual" : "oneWay"][signal];
  return { score, signal };
}

export type PostingEvidence = ReturnType<typeof postingEvidence>;
export const postingFilter = z.enum(["all", "quiet", "recheck"]);
const snapshotEtag = z.string().regex(/^[a-f0-9]{32}(?:-[0-9]+)?$/);
export const socialGroupSave = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("flag"), etag: snapshotEtag, revision: count, total: count.positive() }),
  z.strictObject({ action: z.literal("undo"), revision: count.positive() }),
]);

export const socialRead = z.object({
  tab: z.enum(["review", "inventory", "posts"]).default("review"),
  page: count.optional(),
  filter: z.enum(["all", "mutual", "one-way", "unreviewed", "protected", "removal", "important"]).default("all"),
  query: z.string().trim().max(100).default(""),
  account: id.optional(),
  cohort: z.enum(reviewCohorts).optional(),
  activity: postingFilter.default("all"),
  sort: z.enum(["default", "importance"]).default("default"),
}).strict();
export const socialSave = z.object({
  account: id,
  etag: snapshotEtag,
  revision: count,
  choice: z.enum(socialChoices).optional(),
  note: z.string().trim().max(4000),
}).strict().refine(({ choice, note }) => choice || note, "Choose an answer or write a note.");

export type SocialResponse = {
  revision: number;
  choice?: typeof socialChoices[number];
  note: string;
};
export type SocialReviewResult = {
  generated: string;
  sourceSha: string;
  partial: boolean;
  etag: string;
  coverage: SocialSnapshot["coverage"];
  page: number;
  size: number;
  total: number;
  answered: number;
  profiles: number;
  removalCandidates: number;
  cohorts: Record<ReviewCohort, number>;
  outcomes: Record<typeof socialChoices[number], number>;
  cohort?: ReviewCohort;
  groupFlags: { revision: number; count: number; canUndo: boolean };
  activity: Record<PostingEvidence, number> & { quietCandidates: number };
  accounts: (SocialAccount & { response?: SocialResponse; cohort: ReviewCohort; groupFlagged: boolean; posting: PostingEvidence })[];
  posts: SocialSnapshot["posts"];
  writing?: SocialSnapshot["writing"];
};
