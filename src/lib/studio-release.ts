import { z } from "zod";

const id = z.string().regex(/^[a-z0-9_]{1,80}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const label = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const revision = z.number().int().positive().safe();
const track = z.object({
  planId: id,
  revision,
  workId: id,
  workRevision: revision,
  title: label,
  assetId: id,
  sha256: hash,
  mime: z.string().regex(/^audio\/[a-z0-9.+-]{1,40}$/),
  durationMs: revision.nullable(),
  source: z.enum(["upload", "generation", "import", "generated", "other"]),
});
const release = z.object({
  schema: z.literal("studio.release/1"),
  projectId: id,
  releaseId: z.string().regex(/^rel_[0-9a-f]{32}$/),
  revision,
  state: z.enum(["draft", "proposed", "declined", "approved", "withdrawn"]),
  availability: z.enum(["present", "missing", "changed", "unchecked"]),
  ready: z.boolean(),
  reason: label.or(z.literal("")),
  spec: z.object({
    title: label,
    artist: label,
    edition: label,
    kind: z.enum(["single", "ep", "album", "compilation"]),
    tracks: z.array(track).min(1).max(16),
    cover: z.object({ id, sha256: hash }).nullable(),
  }),
});
export type Release = z.infer<typeof release>;
export function readRelease(raw: string) {
  if (raw.length > 32768) throw Error();
  const r = release.parse(JSON.parse(raw));
  if (
    r.ready !== (r.state === "approved" && r.availability === "present") ||
    new Set(r.spec.tracks.map((t) => t.planId)).size !== r.spec.tracks.length
  )
    throw Error();
  return r;
}
export function sourceLink(r: Release) {
  return (
    "https://media.loftwah.com/studio?release=" +
    r.releaseId +
    "&revision=" +
    r.revision +
    "#/p/" +
    r.projectId +
    "/assemble/song/" +
    r.spec.tracks[0].planId
  );
}

// Treat exported metadata as a private historical claim. Only locally
// matched files enter the candidate. No Studio ID, approval or ACL travels.
export function albumCandidate(
  r: Release,
  files: Map<string, string>,
  slug: string,
  date: string,
) {
  const { spec: s } = r;
  if (
    !r.ready ||
    !s.cover ||
    !/^([a-z0-9]+-)*[a-z0-9]+$/.test(slug) ||
    slug.length > 72 ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    return null;
  const cover = files.get(s.cover.sha256);
  const tracks = s.tracks.map((t) => ({
    title: t.title,
    file: files.get(t.sha256),
  }));
  const valid = (name: string | undefined) =>
    !!name && /^[\p{L}\p{N}][\p{L}\p{N}_ ().-]{0,160}$/u.test(name);
  if (
    !valid(cover) ||
    !cover?.match(/\.(png|jpe?g|webp)$/i) ||
    tracks.some(
      (t, i) =>
        !valid(t.file) ||
        !t.file?.match(/\.mp3$/i) ||
        s.tracks[i].mime !== "audio/mpeg",
    )
  )
    return null;
  const names = new Map<string, string>();
  for (const [digest, name] of files) {
    if (names.has(name.toLowerCase())) return null;
    names.set(name.toLowerCase(), digest);
  }
  return {
    public: false,
    slug,
    title: s.title,
    artist: s.artist,
    releaseType: s.kind,
    releaseDate: date,
    cover,
    tracks,
  };
}
