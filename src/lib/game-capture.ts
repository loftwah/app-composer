import { z } from "zod";

// Captures carry inert labels and counters. Events, images, saves and native
// replay data stay in the game. The reference lets its owner match that file.
export const maxCaptureBytes = 16384;
const label = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/)
  .refine(
    (v) =>
      !/^(?:constructor|prototype|ec_pat_.*|ec_oat_.*|github_pat_.*|gh[pousr]_.*)$/i.test(
        v,
      ),
  );
const identity = {
  project: z.enum(["fighter", "shoalshot", "bubbles", "protocol-11"]),
  environment: z.enum(["local", "preview", "production"]),
  capture: label,
};
const count = z.number().int().nonnegative();
// Only counters and known game states may cross this boundary. Keep native
// move notes, hands, shot logs and seeds with the person who made the file.
const gameFields = z.discriminatedUnion("project", [
  z.object({
    project: z.literal("bubbles"),
    content: z.literal("classic"),
    rules: z.literal("classic-1.0.0"),
    config: z.literal("default"),
    revision: z.literal(1),
    dropped: z.literal(0),
    fidelity: z.literal("partial"),
    result: z.enum(["win", "loss"]),
    steps: z.tuple([
      z.literal("play-classic"),
      z.literal("finish-round"),
      z.literal("check-replay"),
      z.literal("compare-shot-log"),
    ]),
    facts: z.strictObject({
      mode: z.literal("classic"),
      replaySchema: z.literal(1),
      saveSchema: z.literal(1),
      shots: count,
      score: count,
      remaining: count,
      current: count,
      preview: count,
      foulsLeft: count,
      finish: z.enum(["death-row", "penalty-loss", "win"]),
      matched: z.literal(true),
    }),
  }),
  z.object({
    project: z.literal("protocol-11"),
    content: z.literal("protocol11"),
    rules: z.literal("replay-1"),
    config: z.string().regex(/^table-[a-f0-9]{64}$/),
    result: z.enum(["move-observation", "replay-verified", "replay-failed"]),
    durationMs: z.literal(0),
    steps: z.union([
      z.tuple([
        z.literal("table-menu"),
        z.literal("move-snapshot"),
        z.literal("review-summary"),
      ]),
      z.tuple([
        z.literal("verify-console"),
        z.literal("checkpoint-draw"),
        z.literal("seat-reclaim"),
      ]),
    ]),
    facts: z.strictObject({
      mode: z.enum([
        "local",
        "exhibition",
        "pass-and-play",
        "remote",
        "scenario",
      ]),
      round: count,
      turn: count.max(6),
      viewer: count.max(6),
      phase: z.enum(["awaiting_draw", "after_draw", "round_over"]),
      command: z.enum([
        "idle",
        "pending",
        "accepted",
        "rejected",
        "recovering",
      ]),
      connection: z.enum(["connected", "reconnecting", "offline", "local"]),
      resynchronising: z.boolean(),
      legalCount: count,
      protocols: count,
      replay: z.enum([
        "unavailable",
        "checkpoint_opening",
        "in_progress",
        "truncated",
        "invalid",
        "complete",
      ]),
      actions: count,
      transitions: count,
      events: count,
    }),
  }),
]);
const summary = z
  .strictObject({
    schema: z.literal("composer.game-capture/1"),
    ...identity,
    source: z.string().regex(/^[a-f0-9]{40}$/),
    build: label,
    content: label,
    rules: label,
    config: label,
    session: label,
    revision: count,
    observedAt: z.iso.datetime(),
    durationMs: count.max(60000),
    fidelity: z.enum(["checkpoint", "partial", "native-comparison"]),
    dropped: count,
    result: label,
    facts: z
      .record(label, z.union([label, z.number(), z.boolean()]))
      .refine(
        (items) =>
          Object.keys(items).length > 0 && Object.keys(items).length <= 40,
      ),
    steps: z.array(label).min(1).max(10),
    nativeDigest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine((data) => {
    if (data.project === "fighter" || data.project === "shoalshot") return true;
    return (
      data.source === data.build &&
      z.uuidv4().safeParse(data.capture).success &&
      z.uuidv4().safeParse(data.session).success &&
      gameFields.safeParse(data).success
    );
  });
export type GameCapture = z.infer<typeof summary>;
export const inspection = z.strictObject({
  ...identity,
  report: z.string().max(maxCaptureBytes),
});

export function parseCapture(report: string) {
  if (new TextEncoder().encode(report).length > maxCaptureBytes)
    throw Error("Choose a summary up to 16 KiB.");
  try {
    return summary.parse(JSON.parse(report));
  } catch {
    throw Error(
      "Choose a composer.game-capture/1 summary. Keep saves and native replays in the game.",
    );
  }
}
export function inspectCapture(input: z.infer<typeof inspection>) {
  const data = parseCapture(input.report);
  if (
    data.project !== input.project ||
    data.environment !== input.environment ||
    data.capture !== input.capture
  )
    throw Error("The project, environment or capture ID does not match.");
  return {
    data,
    verification: "reported-only",
    execution: "not-performed",
  } as const;
}
