import { z } from "zod";
import { spinChoiceLimit, spinVersion } from "./spin-protocol.mjs";

const index = z
  .number()
  .int()
  .min(0)
  .max(spinChoiceLimit - 1);
const count = z.number().int().min(0).max(10000);
const details = z
  .object({
    build: z.string().regex(/^[a-f0-9]{40}$/),
    rules: z.literal(spinVersion),
    example: z.boolean(),
    animation: z.enum([
      "pending",
      "spinning",
      "open",
      "completed",
      "abandoned",
    ]),
    verification: z.enum(["pending", "matched", "mismatch", "unavailable"]),
    status: z.enum(["open", "completed", "abandoned"]),
    revision: z.number().int().min(0).max(10001),
    bestOf: z.number().int().min(0).max(21),
    entries: z.number().int().min(2).max(spinChoiceLimit),
    equalWeights: z.literal(true),
    spins: count,
    lastEligible: z.array(index).max(spinChoiceLimit),
    winner: z
      .number()
      .int()
      .min(-1)
      .max(spinChoiceLimit - 1),
    totals: z.array(count).max(spinChoiceLimit),
  })
  .strict();

export function spinSupport(raw: string, expectedBuild: string) {
  const r = details.parse(JSON.parse(raw));
  const closed = r.status !== "open";
  const extra = r.status === "abandoned" || (closed && r.bestOf === 0);
  if (
    raw !== JSON.stringify(r, null, 2) ||
    r.build !== expectedBuild ||
    (r.bestOf !== 0 && r.bestOf % 2 !== 1) ||
    r.revision !== r.spins + Number(extra) ||
    r.totals.length !== r.entries ||
    r.totals.reduce((sum, score) => sum + score, 0) !== r.spins ||
    r.winner >= r.entries ||
    (r.status !== "completed" && r.winner !== -1) ||
    (r.status === "completed" && !r.spins) ||
    (!closed && r.verification !== "pending") ||
    Boolean(r.spins) !== Boolean(r.lastEligible.length) ||
    r.lastEligible.some(
      (n, i, all) => n >= r.entries || (i > 0 && n <= all[i - 1]!),
    )
  )
    throw Error("Unsupported Spin report.");
  return {
    operation: "spin.inspect-details/1",
    scope: "local-file",
    fidelity: "reported-summary",
    report: r,
    limits:
      "This summary records what Spin displayed. It cannot replay the rounds, prove fairness or establish current session state. Check the original draw record and a previously witnessed draw code separately.",
  };
}
