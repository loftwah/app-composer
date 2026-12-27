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
  project: z.enum(["fighter", "shoalshot"]),
  environment: z.enum(["local", "preview", "production"]),
  capture: label,
};
const count = z.number().int().nonnegative();
const summary = z.strictObject({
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
