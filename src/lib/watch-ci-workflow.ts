import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { observe } from "../../scripts/watch-ci-github.mjs";
import {
  selection,
  watchCiKey,
  pollWatchCi,
  selectAssertion,
  triage,
  type WatchState,
  type WatchTarget,
  type WatchRequest,
} from "./watch-ci.ts";

const workspace = z.string().regex(/^[a-z0-9-]{6,64}$/);
const read = z.strictObject({ action: z.literal("watch-ci"), workspace });
const selected = z.strictObject({
  repository: z.string(),
  ref: z.string(),
  workflow: z.string(),
  name: z.string(),
});
const command = z.strictObject({
  action: z.literal("watch-ci"),
  workspace,
  actor: z.string(),
  membership: z.string(),
  expected: z.number().int().nonnegative(),
  confirm: z.literal(true),
  operation: z.enum([
    "configure",
    "run",
    "start",
    "pause",
    "remove",
    "evidence",
    "review",
  ]),
  target: selected.optional(),
  evidence: z
    .strictObject({
      sha: z.string(),
      run: z.number().int(),
      attempt: z.number().int(),
      jobId: z.number().int(),
      step: z.number().int(),
      excerpt: z.string().max(120),
    })
    .optional(),
});
type Poll = {
  at: number;
  source: "owner" | "scheduled" | "local evidence";
  result: WatchState["result"];
  reason: WatchState["reason"];
  calls: number;
  logs: number;
  elapsedMs: number;
  missed: number;
  run?: number;
  attempt?: number;
  sha?: string;
  jobId?: number;
};
type Case = {
  at: number;
  source: Poll["source"];
  request: WatchRequest;
  reviewed?: number;
  recovered?: number;
};
type RecordData = {
  target: WatchTarget | null;
  active: boolean;
  state: WatchState | null;
  history: Poll[];
  cases: Case[];
  lease: number;
  cooldown: number;
};
type Scope = { workspace: string; actor: string; membership: string };
type Row = Scope & { revision: number; record: string; due: number | null };
const blank = (): RecordData => ({
  target: null,
  active: false,
  state: null,
  history: [],
  cases: [],
  lease: 0,
  cooldown: 0,
});
const period = 300000;
const owners = `SELECT m.workspace_id AS workspace,m.user_id AS actor,m.created_at AS membership FROM creator_members m
 JOIN users u ON u.id=m.user_id AND u.disabled=0 AND u.role IN (20,30,40,50)
 WHERE m.role='owner' AND NOT EXISTS(SELECT 1 FROM creator_platform_profiles p WHERE p.workspace_id=m.workspace_id)`;
const check = `EXISTS (${owners} AND m.workspace_id=? AND m.user_id=? AND m.created_at=?)`;
const required = (scope: Scope) => [
  scope.workspace,
  scope.actor,
  scope.membership,
];
const conflict = () =>
  new Error("Refresh the watch. Check the owner, target and latest revision.");
async function current(db: D1Database, scope: Scope) {
  const row = await db
    .prepare(
      `SELECT o.*,COALESCE(w.revision,0) AS revision,w.record,w.due FROM (${owners}) o
 LEFT JOIN composer_watch_ci w ON w.user_id=o.actor AND w.workspace_id=o.workspace AND w.membership=o.membership
 WHERE o.workspace=? AND o.actor=? AND o.membership=?`,
    )
    .bind(...required(scope))
    .first<Row>();
  if (!row) throw conflict();
  return row;
}
function unpack(row: Row): RecordData {
  return row.record ? JSON.parse(row.record) : blank();
}
async function save(db: D1Database, row: Row, data: RecordData, now: number) {
  const due = data.active
    ? Math.max(
        data.lease,
        data.cooldown,
        data.state?.nextDue ?? now,
        data.state?.retryAt ?? 0,
      )
    : null;
  const values = [JSON.stringify(data), due];
  const statement = row.revision
    ? db
        .prepare(
          `UPDATE composer_watch_ci SET record=?,due=?,revision=revision+1
 WHERE workspace_id=? AND user_id=? AND membership=? AND revision=? AND ${check} RETURNING revision`,
        )
        .bind(...values, ...required(row), row.revision, ...required(row))
    : db
        .prepare(
          `INSERT OR IGNORE INTO composer_watch_ci (record,due,workspace_id,user_id,membership,revision)
 SELECT ?,?,?,?,?,1 WHERE ${check} RETURNING revision`,
        )
        .bind(...values, ...required(row), ...required(row));
  if (!(await statement.first())) throw conflict();
  return {
    ...row,
    record: values[0] as string,
    due,
    revision: row.revision + 1,
  };
}
function view(row: Row, now: number) {
  const item = unpack(row);
  const s = item.state;
  const stale =
    !s?.lastRead ||
    now - s.lastRead >= 2 * period ||
    !!item.lease ||
    !["healthy", "investigate", "repeat", "recovered", "pending"].includes(
      s.result,
    );
  const incident =
    !stale &&
    (s?.result === "investigate" || s?.result === "repeat") &&
    s.hold === s.latest?.sha
      ? item.cases.find(
          (c) =>
            !c.recovered &&
            c.request.sha === s.hold &&
            c.request.step === s.latest?.step &&
            s.incident ===
              JSON.stringify([
                watchCiKey(c.request.target),
                c.request.sha,
                c.request.step,
                c.request.excerpt,
              ]),
        )
      : undefined;
  return {
    workspace: row.workspace,
    actor: row.actor,
    membership: JSON.stringify(required(row)),
    revision: row.revision,
    due: row.due,
    ...item,
    stale,
    brief: incident
      ? { ...incident, ...triage(incident.request.excerpt) }
      : null,
    host: "Composer",
    canOpenDecisions: false,
    modelRequests: 0,
    handoffs: 0,
    cost: null,
  };
}
export type WatchView = ReturnType<typeof view>;
async function checkJob(
  db: D1Database,
  row: Row,
  now: number,
  transport: typeof fetch,
  source: Poll["source"],
  evidence?: z.infer<typeof command>["evidence"],
) {
  const start = Date.now();
  const data = unpack(row),
    target = data.target,
    prior = data.state;
  if (
    !target ||
    data.lease > now ||
    (source !== "local evidence" &&
      (data.cooldown > now || (prior?.retryAt ?? 0) > now))
  )
    throw conflict();
  const latest = prior?.latest;
  if (
    evidence &&
    (!prior ||
      latest?.status !== "fail" ||
      prior.result !== "unknown" ||
      !data.history[0]?.logs ||
      now - data.history[0].at > period ||
      latest.sha !== evidence.sha ||
      latest.run !== evidence.run ||
      latest.attempt !== evidence.attempt ||
      latest.jobId !== evidence.jobId ||
      latest.step !== evidence.step ||
      selectAssertion(evidence.excerpt) !== evidence.excerpt ||
      evidence.excerpt.startsWith("No recognised"))
  )
    throw conflict();
  const missed =
    row.due === null ? 0 : Math.max(0, Math.floor((now - row.due) / period));
  data.lease = now + 60000;
  data.cooldown = Math.max(data.cooldown, now + 60000);
  const claim = await save(db, row, data, now);
  let state = prior && evidence ? { ...prior, retryAt: 0 } : prior;
  const counts = { calls: 0, logs: 0 };
  const stillOwned = async () => {
    if (
      (await current(db, row)).revision !== claim.revision ||
      Date.now() - start >= 55000
    )
      throw conflict();
  };
  const guarded: typeof fetch = async (input, init) => {
    await stillOwned();
    return transport(input, init);
  };
  const result = await pollWatchCi(
    target,
    {
      load: async () => state,
      compareAndSwap: async (_, revision, next) => {
        if ((state?.revision ?? 0) !== revision) return false;
        state = next;
        return true;
      },
    },
    {
      readStatus: async (previous) =>
        evidence
          ? latest
          : observe(target, previous, counts, guarded, { strict: true }, false),
      readExcerpt: async (job) => {
        if (evidence) return evidence.excerpt;
        counts.logs++;
        const response = await guarded(
          "https://api.github.com/repos/" +
            target.repository +
            "/actions/jobs/" +
            job.jobId +
            "/logs",
          {
            signal: AbortSignal.timeout(7000),
            redirect: "manual",
            headers: {
              "User-Agent": "Composer-CI-reader",
              "Cache-Control": "no-cache",
            },
          },
        );
        if (response.status !== 200) await response.body?.cancel();
        if (
          response.status === 429 ||
          (response.status === 403 &&
            (response.headers.get("x-ratelimit-remaining") === "0" ||
              Number(response.headers.get("Retry-After")) > 0))
        ) {
          const wait = Number(response.headers.get("retry-after")),
            reset = Number(response.headers.get("x-ratelimit-reset"));
          return {
            status: "429",
            retryAt: Math.max(
              now + period,
              Number.isFinite(wait)
                ? now + Date.now() - start + wait * 1000
                : 0,
              Number.isFinite(reset) ? reset * 1000 : 0,
            ),
          };
        }
        if (response.status !== 200 || !response.body)
          return { status: "denied" };
        const reader = response.body.getReader(),
          decoder = new TextDecoder();
        let text = "",
          size = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 2097152) {
            await reader.cancel();
            return { status: "incomplete" };
          }
          text += decoder.decode(value, { stream: true });
        }
        return size
          ? selectAssertion(
              (text + decoder.decode()).replace(/\x1b\[[0-9;]{0,40}m/g, ""),
            )
          : { status: "incomplete" };
      },
      sendOnce: async (_, request) => {
        if (
          !data.cases.some(
            (c) =>
              !c.recovered &&
              c.request.sha === request.sha &&
              c.request.step === request.step &&
              c.request.excerpt === request.excerpt,
          )
        )
          data.cases.unshift({ at: now, source, request });
        data.cases = data.cases.slice(0, 8);
        return "accepted";
      },
    },
    now,
  );
  const next = result.state;
  if (evidence && prior) {
    next.retryAt = prior.retryAt;
    next.nextDue = prior.nextDue;
    next.lastRead = data.history[0].at;
  }
  if (next.result === "recovered")
    for (const entry of data.cases)
      if (!entry.recovered && entry.request.sha === prior?.hold)
        entry.recovered = now;
  data.state = next;
  data.lease = 0;
  const job =
    next.result === "stale" || (next.result === "unknown" && !counts.logs)
      ? null
      : next.latest;
  data.history.unshift({
    at: now,
    source,
    missed,
    result: next.result,
    reason: next.reason,
    ...counts,
    elapsedMs: Date.now() - start,
    run: job?.run,
    sha: job?.sha,
    jobId: job?.jobId,
    attempt: job?.attempt,
  });
  data.history = data.history.slice(0, 24);
  await stillOwned();
  return save(db, claim, data, now);
}
export async function watchWorkflow(
  db: D1Database,
  actor: string,
  input: unknown,
  writing: boolean,
  now = Date.now(),
  transport: typeof fetch = fetch,
) {
  const query = writing
    ? command.parse(input)
    : { ...read.parse(input), operation: null };
  const scope = await db
    .prepare(owners + " AND m.workspace_id=? AND m.user_id=?")
    .bind(query.workspace, actor)
    .first<Scope>();
  if (!scope) throw conflict();
  const row = await current(db, scope);
  if (!query.operation) return view(row, now);
  if (
    query.actor !== actor ||
    query.membership !== JSON.stringify(required(scope)) ||
    query.expected !== row.revision
  )
    throw conflict();
  const data = unpack(row),
    op = query.operation;
  if (
    (op === "configure") !== !!query.target ||
    (op === "evidence") !== !!query.evidence
  )
    throw conflict();
  if (op === "configure" && query.target) {
    if (data.target) throw conflict();
    const { repository, ref, workflow, name } = query.target;
    data.target = {
      ...selection([repository, ref, workflow, name]),
      workspace: query.workspace,
    };
  } else {
    if (!data.target) throw conflict();
    if (op === "run" || op === "evidence") {
      await checkJob(
        db,
        row,
        now,
        transport,
        query.evidence ? "local evidence" : "owner",
        query.evidence,
      );
      return view(await current(db, scope), now);
    }
    if (op === "pause" || op === "remove") {
      data.active = false;
      data.lease = 0;
      if (data.state) data.state.result = "ready";
      if (op === "remove")
        Object.assign(data, blank(), {
          cooldown: Math.max(data.cooldown, data.state?.retryAt ?? 0),
        });
    } else if (op === "start") {
      if (data.active || data.lease > now || !data.history.length)
        throw conflict();
      data.active = true;
      if (data.state) data.state.result = "ready";
    } else if (op === "review") {
      const brief = view(row, now).brief;
      const entry = data.cases.find((c) => c.at === brief?.at);
      if (!entry || entry.reviewed) throw conflict();
      entry.reviewed = now;
    } else throw conflict();
  }
  await save(db, row, data, now);
  return view(await current(db, scope), now);
}
export async function runScheduledCI(
  db: D1Database,
  now: number,
  transport: typeof fetch = fetch,
  clock = Date.now,
) {
  const rows = await db
    .prepare(
      `SELECT workspace_id AS workspace,user_id AS actor,membership,revision,record,due FROM composer_watch_ci
 WHERE due<=? ORDER BY due,workspace_id,user_id LIMIT 2`,
    )
    .bind(now)
    .all<Row>();
  const outcomes = await Promise.allSettled(
    rows.results.map(async (row) => {
      const owner = await db
        .prepare(`SELECT 1 WHERE ${check}`)
        .bind(...required(row))
        .first();
      if (!owner) {
        const data = unpack(row);
        data.active = false;
        data.lease = 0;
        if (data.state) data.state.result = "ready";
        await db
          .prepare(
            `UPDATE composer_watch_ci SET due=NULL,revision=revision+1,record=? WHERE workspace_id=? AND user_id=? AND membership=? AND revision=? AND NOT ${check}`,
          )
          .bind(
            JSON.stringify(data),
            ...required(row),
            row.revision,
            ...required(row),
          )
          .run();
        return;
      }
      if ((await current(db, row)).revision === row.revision)
        await checkJob(db, row, Math.max(now, clock()), transport, "scheduled");
    }),
  );
  if (outcomes.some((o) => o.status === "rejected")) throw conflict();
}
