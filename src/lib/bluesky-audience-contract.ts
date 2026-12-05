import { z } from "zod";

export const audiencePluginId = "composer-audience";
export const audienceScope = `mcp:tools:${audiencePluginId}`;
export const audienceApi = `/_emdash/api/plugins/${audiencePluginId}`;
export const audiencePage = `/_emdash/admin/plugins/${audiencePluginId}/inbox`;
export const audienceLimit = 12;
export const audienceStatuses = ["needs_reply", "waiting", "done"] as const;

export const audienceList = z.object({ workspace: z.string().uuid().optional() }).strict();
export const audienceRead = audienceList.extend({
  item: z.string().uuid(),
  approval: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export const audienceSave = audienceRead.extend({
  replyUri: z.string().min(1).max(1024),
  replyCid: z.string().min(1).max(256),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  requestId: z.string().uuid(),
  status: z.enum(audienceStatuses),
  note: z.string().trim().max(1000),
  draft: z.string().trim().max(3000),
});

export type AudienceTarget = z.infer<typeof audienceRead>;
export type AudienceSave = z.infer<typeof audienceSave>;
export type AudienceStatus = (typeof audienceStatuses)[number];
export type AudienceWork = {
  status: AudienceStatus;
  note: string;
  draft: string;
  revision: number;
  sourceChanged: boolean;
};

export type AudienceActor = { did: string; handle: string; profileUrl: string };
export type AudienceCounts = {
  likes: number | null;
  replies: number | null;
  reposts: number | null;
  quotes: number | null;
};
export type AudiencePost = {
  item: string;
  approval: number;
  account: string;
  publishedAt: string;
  permalink: string;
  text: string | null;
  counts: AudienceCounts | null;
};
export type AudienceList = {
  workspace: string | null;
  posts: AudiencePost[];
  checkedAt: string;
};
export type AudienceMessage = {
  uri: string;
  cid: string;
  actor: AudienceActor;
  text: string;
  indexedAt: string;
  permalink: string;
};
export type AudienceReply = AudienceMessage & {
  responses: AudienceMessage[];
  answeredOnBluesky: boolean;
  work: AudienceWork | null;
};
export type AudienceConversation = {
  post: AudiencePost;
  workspace: string;
  checkedAt: string;
  replies: AudienceReply[] | null;
  likes: { people: AudienceActor[]; hasMore: boolean } | null;
};

export type AudienceInboxReply = { post: AudiencePost; reply: AudienceReply };
export type AudienceInbox = AudienceList & {
  replies: AudienceInboxReply[];
  uncheckedPosts: number;
};

export function audienceReplyStatus(reply: AudienceReply): AudienceStatus {
  if (reply.work?.sourceChanged) return "needs_reply";
  if (reply.work?.status === "waiting") return "waiting";
  if (reply.answeredOnBluesky) return "done";
  return reply.work?.status ?? "needs_reply";
}
