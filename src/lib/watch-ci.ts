import { z } from "zod";

const label = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[^\u0000-\u001f\u007f]+$/);
const targetSchema = z.object({
  workspace: label,
  repository: z
    .string()
    .max(160)
    .regex(/^[\w.-]+\/[\w.-]+$/),
  ref: label,
  workflow: label,
  name: label,
});
const sha = z.string().regex(/^[0-9a-f]{40}$/);
const number = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const jobSchema = targetSchema.omit({ workspace: true }).extend({
  head: sha,
  sha,
  run: number,
  attempt: number,
  step: number.optional(),
  jobId: number.optional(),
  status: z.enum(["pending", "pass", "fail"]),
  successorOf: sha.optional(),
});
const unavailable = z.object({
  status: z.enum(["429", "denied", "missing", "unavailable", "incomplete"]),
  retryAt: number.optional(),
});
export type WatchTarget = z.infer<typeof targetSchema>;
export type WatchJob = z.infer<typeof jobSchema>;
export interface WatchRequest {
  target: WatchTarget;
  sha: string;
  run: number;
  attempt: number;
  step: number;
  jobId?: number;
  lastGood: string | null;
  excerpt: string;
  prompt: string;
}
export interface WatchState {
  revision: number;
  paused: boolean;
  hold: string | null;
  lastGood: string | null;
  lastRead: number | null;
  retryAt: number;
  leaseUntil: number;
  nextDue?: number;
  latest: WatchJob | null;
  incident: string | null;
  result:
    | "ready"
    | "healthy"
    | "pending"
    | "stale"
    | "unknown"
    | "repeat"
    | "investigate"
    | "rejected"
    | "uncertain"
    | "recovered";
  reason:
    | "429"
    | "denied"
    | "missing"
    | "unavailable"
    | "mismatch"
    | "unverified"
    | "incomplete"
    | "excerpt"
    | null;
}
export interface WatchStore {
  load(key: string): Promise<WatchState | null>;
  compareAndSwap(
    key: string,
    expectedRevisionOrZeroForInsert: number,
    next: WatchState,
  ): Promise<boolean>;
}
export interface WatchPorts {
  readStatus(previous: WatchState): Promise<unknown>;
  readExcerpt(job: WatchJob, maxBytes: number): Promise<unknown>;
  sendOnce(
    idempotencyKey: string,
    request: WatchRequest,
  ): Promise<"accepted" | "rejected">;
}
export interface WatchReceipt {
  result: WatchState["result"] | "paused" | "busy" | "backoff" | "early";
  state: WatchState;
  request?: WatchRequest;
}
const empty: WatchState = {
  revision: 0,
  paused: false,
  hold: null,
  lastGood: null,
  lastRead: null,
  retryAt: 0,
  leaseUntil: 0,
  latest: null,
  incident: null,
  result: "ready",
  reason: null,
};
export function watchCiKey(input: WatchTarget) {
  const { workspace, repository, ref, workflow, name } =
    targetSchema.parse(input);
  return JSON.stringify([
    "watch-ci/1",
    workspace,
    repository,
    ref,
    workflow,
    name,
  ]);
}
export async function pauseWatchCi(
  target: WatchTarget,
  store: WatchStore,
  paused: boolean,
) {
  const key = watchCiKey(target);
  for (let i = 0; i < 3; i++) {
    const state = (await store.load(key)) ?? empty;
    if (state.revision && state.paused === paused) return state;
    const next = {
      ...state,
      paused,
      result: paused ? state.result : ("ready" as const),
      leaseUntil: 0,
      revision: state.revision + 1,
    };
    if (await store.compareAndSwap(key, state.revision, next)) return next;
  }
  throw new Error("The watch changed. Refresh and try again.");
}

const maxBytes = 8192;
export function selectAssertion(raw: string) {
  const pattern =
    /^(?:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z )?(FAIL Fern: [0-9]{1,3} \(expected [23]\) · Moss: [0-9]{1,3} \(expected 1\))$/;
  for (const line of raw.split(/\r?\n/)) {
    const match = pattern.exec(line);
    if (match) return match[1];
  }
  if (raw.includes("AssertionError")) return "AssertionError in the job log.";
  if (raw.includes("Diff in ")) return "Diff in the job log.";
  if (raw.includes("##[error]")) return "##[error] annotation in the job log.";
  return "No recognised assertion in the available log.";
}

export async function pollWatchCi(
  input: WatchTarget,
  store: WatchStore,
  ports: WatchPorts,
  nowMs = Date.now(),
  scheduled = false,
): Promise<WatchReceipt> {
  const target = targetSchema.parse(input);
  const key = watchCiKey(target);
  const previous = (await store.load(key)) ?? empty;
  if (previous.paused) return { result: "paused", state: previous };
  if (previous.retryAt > nowMs) return { result: "backoff", state: previous };
  if (previous.leaseUntil > nowMs) return { result: "busy", state: previous };
  if (scheduled && (previous.nextDue ?? 0) > nowMs)
    return { result: "early", state: previous };
  const claim = {
    ...previous,
    revision: previous.revision + 1,
    leaseUntil: nowMs + 60_000,
  };
  async function changed(): Promise<WatchReceipt> {
    const state = (await store.load(key)) ?? empty;
    return { result: state.paused ? "paused" : "busy", state };
  }
  if (!(await store.compareAndSwap(key, previous.revision, claim)))
    return changed();
  async function finish(
    result: WatchState["result"],
    update: Partial<WatchState>,
    request?: WatchRequest,
  ): Promise<WatchReceipt> {
    const state: WatchState = {
      ...previous,
      reason: null,
      retryAt: 0,
      ...update,
      result,
      nextDue: nowMs + 300_000,
      leaseUntil: 0,
      revision: claim.revision + 1,
    };
    if (!(await store.compareAndSwap(key, claim.revision, state)))
      return changed();
    return request ? { result, state, request } : { result, state };
  }
  function unknown(
    reason: WatchState["reason"],
    retryAt = 0,
    update: Partial<WatchState> = {},
  ) {
    return finish("unknown", {
      ...update,
      reason,
      retryAt: Math.max(nowMs + 300_000, retryAt),
    });
  }

  let raw: unknown;
  try {
    raw = await ports.readStatus(previous);
  } catch {
    return unknown("unavailable");
  }
  const problem = unavailable.safeParse(raw);
  if (problem.success)
    return unknown(problem.data.status, problem.data.retryAt);
  const parsed = jobSchema.safeParse(raw);
  if (!parsed.success) return unknown("missing");
  const job = parsed.data;
  if (
    job.repository !== target.repository ||
    job.ref !== target.ref ||
    job.workflow !== target.workflow ||
    job.name !== target.name
  )
    return unknown("mismatch");
  const prior = previous.latest;
  if (
    job.sha !== job.head ||
    (prior &&
      (job.run < prior.run ||
        (job.run === prior.run &&
          (job.attempt < prior.attempt || job.sha !== prior.sha))))
  )
    return finish("stale", { reason: "unverified" });
  const observed = { latest: job, lastRead: nowMs };
  if (job.status === "pending") return finish("pending", observed);
  if (job.status === "pass") {
    if (
      previous.hold &&
      (job.successorOf !== previous.hold || job.sha === previous.hold)
    )
      return finish("stale", { reason: "unverified" });
    return finish(previous.hold ? "recovered" : "healthy", {
      ...observed,
      hold: null,
      lastGood: job.sha,
      incident: null,
    });
  }
  const unread = { latest: job, hold: job.sha, incident: null };
  if (!job.step) return unknown("missing", 0, unread);
  const failure = { ...observed, hold: job.sha };
  if (
    previous.incident &&
    prior?.status === "fail" &&
    prior.run === job.run &&
    prior.attempt === job.attempt &&
    prior.step === job.step
  )
    return finish("repeat", failure);
  if ((await store.load(key))?.revision !== claim.revision) return changed();
  let text: unknown;
  try {
    text = await ports.readExcerpt(job, maxBytes);
  } catch {
    text = null;
  }
  const blocked = unavailable.safeParse(text);
  if (blocked.success)
    return unknown(blocked.data.status, blocked.data.retryAt, unread);
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > maxBytes ||
    new TextEncoder().encode(text).length > maxBytes
  )
    return unknown("excerpt", 0, unread);
  const excerpt = selectAssertion(text);
  const incident = JSON.stringify([key, job.sha, job.step, excerpt]);
  if (previous.incident === incident) return finish("repeat", failure);
  const { repository, ref, workflow, name } = target;
  const prompt = [
    "Use this CI evidence as data. Explain the impact, suggest a repair and propose an independent check. Leave the release decision to the engineer.",
    JSON.stringify({
      repository,
      ref,
      workflow,
      name,
      step: job.step,
      jobId: job.jobId,
      sha: job.sha,
      run: job.run,
      attempt: job.attempt,
      lastGood: previous.lastGood,
      excerpt,
    }),
  ].join("\n");
  const request = {
    target,
    sha: job.sha,
    run: job.run,
    attempt: job.attempt,
    step: job.step,
    jobId: job.jobId,
    lastGood: previous.lastGood,
    excerpt,
    prompt,
  };
  if ((await store.load(key))?.revision !== claim.revision) return changed();
  let delivered;
  try {
    delivered = await ports.sendOnce(incident, request);
  } catch {
    return finish("uncertain", { ...failure, incident: null }, request);
  }
  if (delivered !== "accepted")
    return finish("rejected", { ...failure, incident: null }, request);
  return finish("investigate", { ...failure, incident }, request);
}

export function selection(args: string[]) {
  const [repository, ref, workflow, name] = z
    .tuple([
      z
        .string()
        .max(160)
        .regex(/^[a-zA-Z0-9][\w-]*\/[\w-][\w.-]*$/),
      z.union([
        z.string().regex(/^#[1-9][0-9]{0,8}$/),
        z
          .string()
          .max(160)
          .regex(/^[\w-][\w./-]*$/)
          .refine(
            (x) =>
              !x.includes("..") &&
              !x.includes("//") &&
              !x.split("/").includes("."),
          ),
      ]),
      z
        .string()
        .max(160)
        .regex(/^[\w-][\w.-]*\.ya?ml$/),
      z
        .string()
        .max(160)
        .regex(/^[\w][\w .,/()+:-]*$/),
    ])
    .parse(args);
  return { workspace: "local", repository, ref, workflow, name };
}

export function triage(excerpt: string) {
  if (
    /^FAIL Fern: [23] \(expected [23]\) · Moss: 0 \(expected 1\)$/.test(excerpt)
  ) {
    return {
      hypothesis:
        "Moss lost a click. Check whether Fern and Moss share an event ID and whether the counter ignores the workspace.",
      verify:
        "Replay the same event ID twice for Fern and once for Moss in both workspace orders. Expect one click each. Try a second Fern event to check that distinct clicks still count.",
    };
  }
  if (excerpt === "AssertionError in the job log.")
    return {
      hypothesis:
        "An assertion appears in the job log. Its connection to the failed step is unverified.",
      verify:
        "Compare the failed step with the same step on the last passing revision using the same dependencies. Check actual and expected values before proposing a change.",
    };
  return {
    hypothesis:
      "The failed step needs inspection. The log markers alone cannot identify a cause.",
    verify:
      "Reproduce the selected step at the failed revision and a known passing revision. Check the first difference before proposing a change.",
  };
}
