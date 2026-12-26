import { z } from "zod";

// Explicit fields only. Never display notes, source metadata or URLs from
// another application, even if its receipt is otherwise well formed.
const id = z.string().regex(/^[a-z0-9_.-]{1,80}$/i);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const n = z.number().int().nonnegative().safe();
const saved = z.object({
  id: id.nullable(),
  revision: n,
  bytes: n.nullable(),
  durationMs: n.nullable().optional(),
  sha256: hash.nullable(),
  storage: z.enum([
    "not checked",
    "file missing",
    "size mismatch",
    "size matches",
    "check unavailable",
  ]),
  linked: z.boolean(),
  activePublication: z.boolean(),
});
const job = z.object({
  schema: z.literal("studio.job/1"),
  build: id.nullable(),
  project: id,
  job: id,
  revision: hash,
  updatedAt: n,
  elapsedMs: n,
  operation: z
    .string()
    .regex(/^[a-f0-9]{20}$/)
    .nullable(),
  stage: z.enum([
    "queued",
    "sending",
    "accepted",
    "running",
    "provider finished",
    "saving",
    "stored",
    "failed",
    "cancellation requested",
    "cancelled",
    "unknown",
    "discarded",
  ]),
  provider: id.nullable(),
  model: id.nullable(),
  attempt: n.nullable(),
  attemptRef: z
    .string()
    .regex(/^[a-f0-9]{20}$/)
    .nullable()
    .optional(),
  render: z
    .object({
      phase: z.enum(["opening clip", "assembly"]),
      plannedMs: n.nullable(),
    })
    .nullable()
    .optional(),
  estimateMicro: n.nullable(),
  allocatedMicro: n.nullable(),
  chargeMicro: n.nullable(),
  history: z
    .array(
      z.tuple([
        z.enum([
          "created",
          "submitted",
          "last update",
          "completed",
          "cancelled",
        ]),
        n,
      ]),
    )
    .max(5),
  output: z
    .union([saved, z.object({ storage: z.literal("record missing") })])
    .nullable(),
  playbackFailed: z.boolean().optional(),
  stale: z.boolean().optional(),
});
const image = z.object({
  schema: z.literal("media-studio/image-receipt"),
  version: z.literal(1),
  source: z.object({ sha256: hash }),
  output: z.object({
    width: n.positive(),
    height: n.positive(),
    mime: z.enum(["image/png", "image/jpeg", "image/webp", "image/avif"]),
    bytes: n,
    sha256: hash,
  }),
  transform: z.object({
    plan: z.object({
      sourceWidth: n.positive(),
      sourceHeight: n.positive(),
      upscaled: z.boolean(),
    }),
  }),
});
export function readStudioDiagnostic(raw: string) {
  if (raw.length > 32768) throw Error("Report too large");
  return z.discriminatedUnion("schema", [job, image]).parse(JSON.parse(raw));
}
export type StudioDiagnostic = ReturnType<typeof readStudioDiagnostic>;
