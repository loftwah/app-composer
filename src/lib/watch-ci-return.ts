import type { WatchJob, WatchRequest } from "./watch-ci.ts";
import { z } from "zod";

const sentence = z
  .string()
  .trim()
  .min(10)
  .max(400)
  .regex(/^[^\p{Cc}\p{Cf}<>]+$/u);
const review = z.object({
  ready: z.literal(true),
  caseKey: z.string().min(1).max(2400),
  target: z.object({
    workspace: z.literal("local"),
    repository: z.string(),
    ref: z.string(),
    workflow: z.string(),
    name: z.string(),
  }),
  observation: z.object({
    sha: z.string(),
    run: z.number(),
    attempt: z.number(),
    jobId: z.number(),
    step: z.number(),
    status: z.literal("fail"),
  }),
  request: z.object({ excerpt: z.string(), sha: z.string(), step: z.number() }),
  finding: z.object({
    caseKey: z.string(),
    jobId: z.number(),
    state: z.literal("proposed"),
    source: z.enum(["Apple Foundation Models", "Local MCP agent"]),
    hypothesis: sentence,
    verify: sentence,
  }),
});
// This compares two reports, not their authors. Never transmit the agent's
// text or treat a locally edited JSON file as a verified service response.
export function localProposal(
  input: unknown,
  job: WatchJob,
  request: WatchRequest,
) {
  const {
    caseKey,
    target,
    observation,
    request: reported,
    finding,
  } = review.parse(input);
  if (
    job.status !== "fail" ||
    ["repository", "workflow", "ref", "name"].some(
      (key) =>
        target[key as keyof typeof target] !==
        request.target[key as keyof typeof target],
    ) ||
    observation.sha !== job.sha ||
    observation.run !== job.run ||
    observation.attempt !== job.attempt ||
    observation.jobId !== job.jobId ||
    observation.step !== job.step ||
    job.sha !== request.sha ||
    job.step !== request.step ||
    reported.sha !== request.sha ||
    reported.step !== request.step ||
    reported.excerpt !== request.excerpt ||
    finding.jobId !== job.jobId ||
    caseKey !== finding.caseKey
  )
    throw Error("The job changed.");
  return {
    source: finding.source,
    hypothesis: finding.hypothesis,
    verify: finding.verify,
  };
}
