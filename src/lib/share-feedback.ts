import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { artworkRevision, publicShareArtwork } from "./share-catalogue-asset.ts";
import { audioFeedbackReasons, briefingAudioFeedback, feedbackFilms, filmFeedbackReasons } from "./share-films.ts";

const key = {
  assetId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
};
const artworkReasons = {
  up: ["Composition", "Colour", "Worth featuring"],
  down: ["Crop or framing", "Hard to read", "Needs a different direction"],
};
const save = z.strictObject({
  ...key,
  action: z.literal("save"),
  vote: z.enum(["up", "down"]),
  reasons: z.array(z.string().max(80)).max(5),
  note: z.string().trim().max(1000),
  quality: z.number().int().min(1).max(5).nullable().optional(),
});
const remove = z.strictObject({ ...key, action: z.literal("remove") });
const quick = z.strictObject({ ...key, action: z.literal("quick-like"), liked: z.boolean() });
const filmVote = z.strictObject({ ...key, action: z.literal("film-vote"), vote: z.enum(["up", "down"]) });
const discoverySignal = z.strictObject({
  ...key,
  action: z.literal("discovery-signal"),
  signal: z.enum(["less", "skip"]),
  active: z.boolean(),
});
const mutation = z.discriminatedUnion("action", [save, remove, quick, filmVote, discoverySignal]);
const maxBody = 8192;

type Mutation = z.infer<typeof mutation>;
type ResolveArtwork = typeof publicShareArtwork;
type FeedbackAsset = { title: string; href: string; suggested: Record<"up" | "down", readonly string[]> };
type AssetResolution = { ok: true; asset: FeedbackAsset } | { ok: false; response: Response };

async function readMutation(request: Request): Promise<Mutation> {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json" ||
      Number(request.headers.get("Content-Length")) > maxBody) throw Error("Invalid input");
  const reader = request.body?.getReader();
  if (!reader) throw Error("Missing input");
  const bytes = new Uint8Array(maxBody);
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (part.value.length > maxBody - length) {
        await reader.cancel();
        throw Error("Oversized input");
      }
      bytes.set(part.value, length);
      length += part.value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return mutation.parse(JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))));
}

export interface ShareFeedback {
  assetId: string;
  revision: string;
  title: string;
  href: string;
  vote: "up" | "down";
  reasons: string[];
  note: string;
  quality: number | null;
  updatedAt: string;
  liked: boolean;
  discoverySignal: "less" | "skip" | null;
}
type StoredFeedback = Omit<ShareFeedback, "reasons" | "liked"> & { reasons: string; liked: number; quickOnly: number };
const fields = `asset_id AS assetId, asset_revision AS revision, asset_title AS title,
  asset_url AS href, vote, reasons, note, quality, updated_at AS updatedAt,
  COALESCE(quick_like,vote='up') AS liked, quick_only AS quickOnly, discovery_signal AS discoverySignal`;
const decode = ({ quickOnly: _quickOnly, ...row }: StoredFeedback): ShareFeedback => ({
  ...row,
  liked: Boolean(row.liked),
  reasons: JSON.parse(row.reasons) as string[],
});
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });

export async function readArtworkLikes(actorId: string, db?: D1Database) {
  if (!db) throw new Error("Feedback unavailable");
  const { results } = await db.prepare(`SELECT asset_id AS assetId, asset_revision AS revision FROM (
    SELECT asset_id, asset_revision, COALESCE(quick_like,vote='up') AS liked, ROW_NUMBER() OVER (
      PARTITION BY asset_id ORDER BY julianday(updated_at) DESC, vote ASC, asset_revision
    ) AS latest
    FROM composer_share_feedback
    WHERE actor_id=? AND asset_url LIKE '/share/artwork/%'
  ) WHERE latest=1 AND liked=1`).bind(actorId).all<{assetId: string; revision: string}>();
  return new Map(results.map(({ assetId, revision }) => [assetId, revision]));
}

export async function readLikedArtworkIds(actorId: string, db?: D1Database) {
  return new Set((await readArtworkLikes(actorId, db)).keys());
}

export interface DiscoveryFeedbackSignal {
  assetId: string;
  revision: string;
  vote: "up" | "down";
  liked: boolean;
  quickOnly: boolean;
  discoverySignal: "less" | "skip" | null;
  updatedAt: string;
}

export async function readDiscoverySignals(actorId: string, db?: D1Database) {
  if (!db) throw new Error("Feedback unavailable");
  const { results } = await db.prepare(`SELECT asset_id AS assetId, asset_revision AS revision,
    vote, COALESCE(quick_like,vote='up') AS liked, quick_only AS quickOnly,
    discovery_signal AS discoverySignal, updated_at AS updatedAt FROM (
      SELECT asset_id, asset_revision, vote, quick_like, quick_only, discovery_signal, updated_at,
        ROW_NUMBER() OVER (PARTITION BY asset_id ORDER BY julianday(updated_at) DESC, asset_revision DESC) AS latest
      FROM composer_share_feedback
      WHERE actor_id=? AND asset_url LIKE '/share/artwork/%'
    ) WHERE latest=1 ORDER BY updated_at DESC, assetId LIMIT 500`)
    .bind(actorId).all<{
      assetId: string; revision: string; vote: "up" | "down"; liked: number;
      quickOnly: number; discoverySignal: "less" | "skip" | null; updatedAt: string;
    }>();
  return results.map((row): DiscoveryFeedbackSignal => ({
    ...row,
    liked: Boolean(row.liked),
    quickOnly: Boolean(row.quickOnly),
  }));
}

async function readFeedback(request: Request, actorId: string, db: D1Database) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.has("assetId") || params.has("revision")) {
      const input = z.object(key).safeParse(Object.fromEntries(params));
      if (!input.success) return reply({ error: "Choose an artwork version." }, 400);
      const row = await db.prepare(`SELECT ${fields} FROM composer_share_feedback
        WHERE actor_id=? AND asset_id=? AND asset_revision=?`)
        .bind(actorId, input.data.assetId, input.data.revision).first<StoredFeedback>();
      return reply({
        item: row && !row.quickOnly ? decode(row) : null,
        liked: Boolean(row?.liked),
        signal: row?.discoverySignal ?? null,
      });
    }
    const { results } = await db.prepare(`SELECT ${fields} FROM composer_share_feedback
      WHERE actor_id=? AND quick_only=0 AND asset_url NOT LIKE '/share/artwork/%'
        AND (discovery_signal IS NULL OR discovery_signal='less')
      ORDER BY updated_at DESC, asset_id, asset_revision LIMIT 100`).bind(actorId).all<StoredFeedback>();
    return reply({ items: results.map(decode) });
  } catch {
    return reply({ error: "Your feedback could not be loaded. Try again." }, 503);
  }
}

async function resolveFeedbackAsset(input: Mutation, resolveArtwork: ResolveArtwork): Promise<AssetResolution> {
  const audio = briefingAudioFeedback.find((item) => item.id === input.assetId);
  if (audio) {
    return audio.revision === input.revision
      ? { ok: true, asset: { title: audio.title, href: audio.href, suggested: audioFeedbackReasons } }
      : { ok: false, response: reply({ error: "That recording version changed. Reload to review the current audio." }, 409) };
  }
  const film = feedbackFilms.find((item) => item.id === input.assetId && item.revision === input.revision);
  if (film) return { ok: true, asset: { title: film.title, href: film.href, suggested: filmFeedbackReasons } };
  if (feedbackFilms.some((item) => item.id === input.assetId) || input.action === "film-vote")
    return { ok: false, response: reply({ error: "That film version changed. Reload to review the current cut." }, 409) };
  const result = await resolveArtwork(input.assetId);
  if (result.status === 503)
    return { ok: false, response: reply({ error: "Artwork is temporarily unavailable." }, 503) };
  if (result.status !== 200 || await artworkRevision(result.artwork) !== input.revision)
    return { ok: false, response: reply({ error: "That artwork version changed. Reopen it to review the current piece." }, 409) };
  return {
    ok: true,
    asset: {
      title: result.artwork.title,
      href: `/share/artwork/${result.artwork.assetId}`,
      suggested: artworkReasons,
    },
  };
}

async function saveQuickLike(db: D1Database, actorId: string, input: Extract<Mutation, {action: "quick-like"}>, asset: FeedbackAsset) {
  if (!input.liked) {
    await db.prepare(`UPDATE composer_share_feedback SET quick_like=0,
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE actor_id=? AND asset_id=? AND asset_revision=?`)
      .bind(actorId, input.assetId, input.revision).run();
  } else {
    await db.prepare(`INSERT INTO composer_share_feedback
      (actor_id,asset_id,asset_revision,asset_title,asset_url,vote,reasons,note,quick_like,quick_only,updated_at)
      VALUES (?,?,?,?,?,'up','[]','',1,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      ON CONFLICT(actor_id,asset_id,asset_revision) DO UPDATE SET
      quick_like=1,updated_at=excluded.updated_at`)
      .bind(actorId, input.assetId, input.revision, asset.title, asset.href).run();
  }
  return reply({ liked: input.liked });
}

async function saveDiscoverySignal(db: D1Database, actorId: string, input: Extract<Mutation, {action: "discovery-signal"}>, asset: FeedbackAsset) {
  if (input.active) {
    await db.prepare(`INSERT INTO composer_share_feedback
      (actor_id,asset_id,asset_revision,asset_title,asset_url,vote,reasons,note,quick_like,quick_only,discovery_signal,updated_at)
      VALUES (?,?,?,?,?,'down','[]','',0,1,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      ON CONFLICT(actor_id,asset_id,asset_revision) DO UPDATE SET
      discovery_signal=excluded.discovery_signal,updated_at=excluded.updated_at`)
      .bind(actorId, input.assetId, input.revision, asset.title, asset.href, input.signal).run();
  } else {
    await db.prepare(`UPDATE composer_share_feedback SET discovery_signal=NULL,
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE actor_id=? AND asset_id=? AND asset_revision=?`)
      .bind(actorId, input.assetId, input.revision).run();
    await db.prepare(`DELETE FROM composer_share_feedback
      WHERE actor_id=? AND asset_id=? AND asset_revision=? AND quick_only=1
        AND quick_like=0 AND note='' AND reasons='[]' AND discovery_signal IS NULL`)
      .bind(actorId, input.assetId, input.revision).run();
  }
  return reply({ signal: input.active ? input.signal : null });
}

async function saveVote(db: D1Database, actorId: string, input: Extract<Mutation, {action: "save" | "film-vote"}>, asset: FeedbackAsset) {
  const reasons = input.action === "save" ? input.reasons : [];
  if (reasons.some((reason) => !asset.suggested[input.vote].includes(reason)))
    return reply({ error: "Choose reasons from the suggestions or add a note." }, 400);
  const note = input.action === "save" ? input.note : "";
  const quality = input.action === "save" ? input.quality ?? null : null;
  const updateDetails = input.action === "film-vote"
    ? "reasons=CASE WHEN composer_share_feedback.vote=excluded.vote THEN composer_share_feedback.reasons ELSE '[]' END"
    : "reasons=excluded.reasons,note=excluded.note";
  const updateQuality = input.action === "save" && input.quality !== undefined
    ? "quality=excluded.quality"
    : "quality=composer_share_feedback.quality";
  const row = await db.prepare(`INSERT INTO composer_share_feedback
    (actor_id,asset_id,asset_revision,asset_title,asset_url,vote,reasons,note,quality)
    VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(actor_id,asset_id,asset_revision) DO UPDATE SET
    vote=excluded.vote,${updateDetails},${updateQuality},quick_like=composer_share_feedback.quick_like,
    quick_only=0,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    RETURNING ${fields}`)
    .bind(actorId, input.assetId, input.revision, asset.title, asset.href, input.vote, JSON.stringify([...new Set(reasons)]), note, quality)
    .first<StoredFeedback>();
  if (!row) throw Error("Save did not return a row");
  return reply({ item: decode(row) });
}

export async function handleShareFeedback(request: Request, actorId: string | undefined, db: D1Database | undefined, resolveArtwork = publicShareArtwork) {
  if (!actorId) return reply({ error: "Sign in to give feedback." }, 401);
  if (!db) return reply({ error: "Feedback is unavailable. Try again shortly." }, 503);
  if (request.method === "GET") return readFeedback(request, actorId, db);
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return reply({ error: "Open Share directly to save feedback." }, 403);
  let input: Mutation;
  try { input = await readMutation(request); }
  catch { return reply({ error: "Check your vote and keep notes to 1,000 characters." }, 400); }

  try {
    if (input.action === "remove") {
      await db.prepare("DELETE FROM composer_share_feedback WHERE actor_id=? AND asset_id=? AND asset_revision=?")
        .bind(actorId, input.assetId, input.revision).run();
      return reply({ item: null });
    }
    const resolved = await resolveFeedbackAsset(input, resolveArtwork);
    if (!resolved.ok) return resolved.response;
    switch (input.action) {
      case "quick-like": return saveQuickLike(db, actorId, input, resolved.asset);
      case "discovery-signal": return saveDiscoverySignal(db, actorId, input, resolved.asset);
      case "save":
      case "film-vote": return saveVote(db, actorId, input, resolved.asset);
    }
  } catch {
    return reply({ error: "Feedback could not be saved. Try again." }, 503);
  }
}
