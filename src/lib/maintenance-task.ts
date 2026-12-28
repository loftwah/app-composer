import type { D1Database } from "@cloudflare/workers-types";
import { maintenanceRevision } from "./spec.mjs";
import { z } from "zod";
import { createAgentBriefing } from "./agent-proposals.ts";
import { targets, ownerSQL, grantSQL } from "./maintenance-scope.ts";
import { probeProject, projectMonitors } from "./project-monitors.ts";
import { storeDecisionBrief } from "./portfolio-decisions.ts";
import type { Decision } from "./portfolio-decision-contract.ts";

const id = z.string().regex(/^[a-z0-9-]{6,64}$/);
const read = z.strictObject({
  action: z.literal("maintenance"),
  workspace: id,
});
const configuration = z.strictObject({
  task: z.literal("verify"),
  version: z.literal(maintenanceRevision),
  app: z.enum(["showcase", "guestbook"]),
  pin: z.string().regex(/^[a-f0-9]{40}$/),
  cadence: z.enum(["manual", "once", "daily", "weekly", "release"]),
  policy: z.enum(["report", "recommend"]),
  notify: z.boolean(),
  grant: id.nullable(),
  grantRevision: z.number().int().positive().nullable(),
});
const command = read.extend({
  actor: z.string().min(1).max(128),
  scope: z.string().max(600),
  expected: z.number().int().nonnegative(),
  confirm: z.literal(true),
  operation: z.enum([
    "save",
    "enable",
    "run",
    "pause",
    "remove",
    "reply",
    "notify",
  ]),
  config: configuration.optional(),
  response: z.number().int().positive().optional(),
});
type Config = z.infer<typeof configuration>;
type Check = {
  id: string;
  at: number;
  elapsed: number;
  state: string;
  status: number | null;
  observed: string | null;
  source: "scheduled" | "owner" | "decision";
  missed: number;
  briefing?: string;
  briefingAt?: number;
  briefingError?: boolean;
};
type Task = {
  interrupted?: boolean;
  config: Config | null;
  due: number | null;
  paused: boolean;
  lease: number;
  cooldown: number;
  history: Check[];
  latest?: Check;
  decision?: string;
  notified?: boolean;
  incident?: string;
  incidentAt?: number;
};
type Owner = { workspace: string; actor: string; scope: string };
type Row = Owner & { revision: number; record: string };
type Connection = {
  id: string;
  app: string;
  name: string;
  agent: string;
  revision: number;
  environment: string;
  expires: string;
};
type Options = { send?: typeof fetch; clock?: () => number };
const changed = () =>
  Error(
    "Refresh the task. Check your workspace, app revision and connection before trying again.",
  );
const empty = (): Task => ({
  config: null,
  due: null,
  paused: true,
  lease: 0,
  cooldown: 0,
  history: [],
});
const interval = {
  manual: 0,
  once: 3600000,
  daily: 86400000,
  weekly: 604800000,
  release: 900000,
};
async function owner(db: D1Database, workspace: string, actor: string) {
  const result = await db
    .prepare(`SELECT (${ownerSQL}) AS scope`)
    .bind(workspace, actor)
    .first<{ scope: string }>();
  if (!result?.scope) throw changed();
  return { workspace, actor, scope: result.scope };
}
const admin = (row: Owner) => JSON.parse(row.scope)[2] === 50;
async function load(db: D1Database, who: Owner): Promise<Row> {
  const found = await db
    .prepare(
      "SELECT revision,scope,record FROM composer_maintenance_tasks WHERE workspace_id=? AND user_id=?",
    )
    .bind(who.workspace, who.actor)
    .first<{ scope: string; revision: number; record: string }>();
  return {
    ...who,
    ...(found ?? { record: JSON.stringify(empty()), revision: 0 }),
  };
}
async function connections(db: D1Database, who: Owner, now: number) {
  return (
    await db
      .prepare(
        `SELECT id,app,agent_name AS name,agent_id AS agent,revision,environment_id AS environment,expires_at AS expires FROM creator_agent_grants WHERE workspace_id=? AND owner_id=? AND mode='proposal-only' AND environment_kind IN ('local','preview') AND revoked_at IS NULL AND connection_hash IS NOT NULL AND expires_at>? AND app IN ('showcase','guestbook') ORDER BY issued_at DESC LIMIT 32`,
      )
      .bind(who.workspace, who.actor, new Date(now).toISOString())
      .all<Connection>()
  ).results;
}
function valid(config: Config, who: Owner, agents: Connection[]) {
  return (
    targets.some((t) => t.app === config.app && t.pin === config.pin) &&
    (!config.notify || admin(who)) &&
    config.task === "verify" &&
    config.version === maintenanceRevision &&
    (config.grant
      ? agents.some(
          (g) =>
            g.id === config.grant &&
            g.app === config.app &&
            g.revision === config.grantRevision,
        )
      : config.grantRevision === null && config.policy === "report")
  );
}
async function save(
  db: D1Database,
  row: Row,
  data: Task,
  now: number,
  answer?: number,
) {
  const scope = [row.workspace, row.actor];
  const config = data.config;
  const bindGrant = config?.grant && !data.paused;
  const current = JSON.parse(row.record) as Task;
  const guard =
    `?=(${ownerSQL})` +
    (bindGrant ? ` AND EXISTS(${grantSQL})` : "") +
    (answer
      ? ` AND ?=(SELECT MAX(revision) FROM composer_decision_responses WHERE owner_id=? AND decision_id=?)`
      : "");
  const args = [
    row.scope,
    ...scope,
    ...(bindGrant
      ? [
          ...scope,
          config.grant,
          config.app,
          config.grantRevision,
          new Date(now).toISOString(),
        ]
      : []),
    ...(answer ? [answer, row.actor, current.decision] : []),
  ];
  const values = [row.scope, JSON.stringify(data), data.lease || data.due];
  const q = row.revision
    ? db
        .prepare(
          `UPDATE composer_maintenance_tasks SET scope=?,record=?,due=?,revision=revision+1 WHERE workspace_id=? AND user_id=? AND revision=? AND ${guard} RETURNING revision`,
        )
        .bind(...values, ...scope, row.revision, ...args)
    : db
        .prepare(
          `INSERT INTO composer_maintenance_tasks(scope,record,due,workspace_id,user_id,revision) SELECT ?,?,?,?,?,1 WHERE ${guard} ON CONFLICT DO NOTHING RETURNING revision`,
        )
        .bind(...values, ...scope, ...args);
  const saved = await q.first<{ revision: number }>();
  if (!saved) throw changed();
  return { ...row, revision: saved.revision, record: JSON.stringify(data) };
}
async function response(db: D1Database, row: Row, data: Task) {
  if (!data.decision || !admin(row)) return null;
  const latest = await db
    .prepare(
      "SELECT revision,selected FROM composer_decision_responses WHERE owner_id=? AND decision_id=? ORDER BY revision DESC LIMIT 1",
    )
    .bind(row.actor, data.decision)
    .first<{ revision: number; selected: string }>();
  if (!latest) return null;
  const selected = JSON.parse(latest.selected);
  return {
    revision: latest.revision,
    action:
      selected.length === 1 && ["recheck", "pause"].includes(selected[0])
        ? (selected[0] as string)
        : null,
  };
}
async function notify(db: D1Database, row: Row, data: Task, now: number) {
  if (!data.decision || !data.latest || !admin(row) || !data.config)
    throw changed();
  const config = data.config,
    target = targets.find((t) => t.app === config.app)!;
  const decision: Decision = {
    id: data.decision,
    project: target.title,
    category: "Workflow",
    tags: ["Maintenance"],
    blindReview: true,
    maxSelections: 1,
    question: "Should we check " + target.title + " again?",
    context:
      "At " +
      new Date(data.incidentAt ?? data.latest.at).toISOString() +
      ", " +
      (data.latest.state === "different"
        ? "the public app reported a different release"
        : "the release check could not verify the public app") +
      " (" +
      data.latest.state +
      "). Expected " +
      config.pin +
      ". Observed " +
      (data.latest.observed ?? "no verified revision") +
      ". Check again to rule out a temporary failure. Confirm your choice in Workflows. A check cannot change this app.",
    options: [
      {
        id: "recheck",
        title: "Check again",
        pitch: "Read the same public endpoint once.",
        outcome: "Compare the answer with the saved revision.",
        pro: "Can confirm recovery.",
        con: "Another read may still fail.",
      },
      {
        id: "pause",
        title: "Pause this task",
        pitch: "Stop future checks and review the source.",
        outcome: "Keep the existing receipts.",
        pro: "Avoids repeated reads.",
        con: "Changes will go unobserved until you resume.",
      },
    ],
    sources: [
      {
        label: "Open this task in Workflows",
        url:
          "https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/workflows?workspace=" +
          row.workspace +
          "#maintenance",
      },
      { label: "Public health check", url: target.url },
      {
        label: "Expected source",
        url: target.repository + "/commit/" + config.pin,
      },
    ],
  };
  await storeDecisionBrief(db, row.actor, decision, undefined, {
    workspace: row.workspace,
    revision: row.revision,
    scope: row.scope,
    id: data.decision,
  });
  data.notified = true;
  return save(db, row, data, now);
}
async function run(
  db: D1Database,
  row: Row,
  data: Task,
  source: Check["source"],
  options: Options,
  answer?: number,
) {
  const clock = options.clock ?? Date.now,
    now = clock(),
    config = data.config;
  if (
    !config ||
    data.paused ||
    data.cooldown > now ||
    data.lease > now ||
    !valid(config, row, await connections(db, row, now))
  )
    throw changed();
  const period = interval[config.cadence];
  const previous = data.latest;
  const missed =
    config.cadence !== "once" && source === "scheduled" && data.due && period
      ? Math.floor((now - data.due) / period)
      : 0;
  if (source === "scheduled")
    data.due = config.cadence === "once" ? null : now + period;
  data.lease = now + 45000;
  data.cooldown = now + 30000;
  const claim = await save(db, row, data, now, answer);
  const monitor = projectMonitors.find((m) => m.app === config.app)!;
  const probe = await probeProject(monitor, now, options.send);
  if (clock() >= data.lease) throw changed();
  const state =
    probe.state !== "passed"
      ? probe.state
      : probe.revision === config.pin
        ? "matched"
        : "different";
  const check: Check = {
    id: crypto.randomUUID(),
    at: now,
    status: probe.status,
    observed: probe.revision,
    state,
    elapsed: probe.elapsedMs,
    missed,
    source,
  };
  const key = state + ":" + probe.revision;
  const repeated =
    previous &&
    previous.state === state &&
    previous.observed === probe.revision;
  const event = config.cadence === "release" && source === "scheduled";
  if (
    (await owner(db, row.workspace, row.actor)).scope !== row.scope ||
    (await load(db, row)).revision !== claim.revision
  )
    throw changed();
  if (config.grant && (!event || !repeated)) {
    const agent = (await connections(db, row, clock())).find(
      (g) => g.id === config.grant && g.revision === config.grantRevision,
    );
    if (!agent) throw changed();
    const asOf = new Date(clock()).toISOString();
    try {
      const briefing = await createAgentBriefing(
        db,
        {
          workspace: row.workspace,
          grant: agent.id,
          asOf,
          evidence: [
            {
              id: "hc-" + check.id,
              kind: "public-health",
              source: monitor.url,
              environment: agent.environment,
              observedAt: new Date(now).toISOString(),
              summary:
                (answer
                  ? "Owner confirmed a new public check from Decisions answer " +
                    answer +
                    ". "
                  : "") +
                "Compare public release " +
                config.app +
                " with " +
                config.pin +
                ". Observed " +
                (probe.revision ?? "unverified") +
                " (" +
                state +
                "). " +
                (config.policy === "report"
                  ? "Report the evidence only."
                  : "Propose an independent check for review.") +
                " No edits, release or external actions.",
            },
          ],
        },
        { workspaceRole: "owner", verifiedGrantRevision: agent.revision },
      );
      check.briefing = briefing.id;
      check.briefingAt = now;
    } catch {
      check.briefingError = true;
    }
  } else if (event && repeated && previous?.briefing) {
    check.briefing = previous.briefing;
    check.briefingAt = previous.briefingAt;
  } else if (event && repeated && previous?.briefingError) {
    check.briefingError = true;
  }
  if (state === "matched") {
    delete data.decision;
    delete data.notified;
    delete data.incident;
    delete data.incidentAt;
  } else if (data.incident !== key) {
    // A retry after the brief was stored must reconstruct that exact brief.
    data.incident = key;
    data.incidentAt = check.at;
    data.decision = config.notify ? "health-" + check.id : undefined;
    data.notified = false;
  }
  data.latest = check;
  data.history = [check, ...data.history].slice(0, 12);
  data.lease = 0;
  let next = await save(db, claim, data, clock());
  if (data.decision && !data.notified) {
    try {
      next = await notify(db, next, data, clock());
    } catch {
      /* Keep the check receipt even when Decisions is unavailable. */
    }
  }
  return next;
}
async function finding(db: D1Database, row: Row, data: Task) {
  if (!data.latest?.briefing || !data.config?.grant) return null;
  const config = data.config;
  const destination = targets.find((t) => t.app === config.app);
  if (!destination) return null;
  const receipt = await db
    .prepare(
      `SELECT p.id,p.state,p.current_version AS version,v.change_json AS change,p.digest FROM creator_agent_proposals p JOIN creator_agent_proposal_versions v ON v.proposal_id=p.id AND v.version=p.current_version AND v.digest=p.digest JOIN creator_agent_grants g ON p.grant_id=g.id AND p.proposer_id=g.agent_id WHERE p.workspace_id=? AND p.grant_id=? AND p.app=? AND p.briefing_id=? AND json_extract(v.source_json,'$.kind')='repo' AND json_extract(v.source_json,'$.repository')=? AND json_extract(v.source_json,'$.commit')=? AND g.owner_id=? AND g.revision=? ORDER BY p.submitted_at LIMIT 1`,
    )
    .bind(
      row.workspace,
      config.grant,
      config.app,
      data.latest.briefing,
      destination.repository,
      config.pin,
      row.actor,
      config.grantRevision,
    )
    .first<{
      id: string;
      state: string;
      version: number;
      change: string;
      digest: string;
    }>();
  if (!receipt) return null;
  const { change, ...rest } = receipt;
  return { ...rest, summary: String(JSON.parse(change).summary).slice(0, 400) };
}
export async function maintenanceTask(
  db: D1Database,
  user: { id: string; role: number },
  input: unknown,
  writing: boolean,
  options: Options = {},
) {
  const clock = options.clock ?? Date.now,
    now = clock();
  const request = writing ? command.parse(input) : null;
  const who = await owner(
    db,
    request?.workspace ?? read.parse(input).workspace,
    user.id,
  );
  if (JSON.parse(who.scope)[2] !== user.role) throw changed();
  let row = await load(db, who);
  let data = JSON.parse(row.record) as Task;
  const agents = await connections(db, who, now);
  const eligible = () =>
    row.scope === who.scope &&
    (!data.config || valid(data.config, who, agents));
  if (request) {
    if (
      request.expected !== row.revision ||
      request.actor !== who.actor ||
      request.scope !== who.scope
    )
      throw changed();
    const op = request.operation;
    if (op === "remove" || op === "save") {
      if (
        op === "save" &&
        (!request.config || !valid(request.config, who, agents))
      )
        throw changed();
      data = {
        ...empty(),
        config: op === "save" ? request.config! : null,
        paused: op === "remove",
        cooldown: data.cooldown,
      };
      row = await save(db, { ...row, scope: who.scope }, data, now);
    } else {
      if (!data.config) throw changed();
      if (op === "pause") {
        if (row.scope !== who.scope) throw changed();
        data.paused = true;
        data.lease = 0;
        data.due = null;
        row = await save(db, { ...row, scope: who.scope }, data, now);
      } else {
        if (!eligible() || data.lease > now) throw changed();
        if (op === "enable") {
          if (data.due !== null && !data.paused) throw changed();
          data.paused = false;
          data.lease = 0;
          delete data.interrupted;
          const wait = interval[data.config.cadence];
          if (
            wait &&
            data.config.grant &&
            !agents.some(
              (g) =>
                g.id === data.config?.grant &&
                Date.parse(g.expires) > now + wait,
            )
          )
            throw changed();
          data.due = wait ? now + wait : null;
          row = await save(db, row, data, now);
        } else if (op === "notify") {
          if (!data.decision || data.notified || data.paused) throw changed();
          row = await notify(db, row, data, now);
        } else if (op === "reply") {
          const choice = await response(db, row, data);
          if (
            !choice?.action ||
            choice.revision !== request.response ||
            data.paused
          )
            throw changed();
          delete data.decision;
          delete data.notified;
          if (choice.action === "pause") {
            data.due = null;
            data.paused = true;
            data.lease = 0;
            row = await save(db, row, data, now, choice.revision);
          } else
            row = await run(
              db,
              row,
              data,
              "decision",
              options,
              choice.revision,
            );
        } else row = await run(db, row, data, "owner", options);
      }
    }
  }
  data = JSON.parse(row.record) as Task;
  const blocked = !eligible();
  const reply = blocked ? null : await response(db, row, data);
  const proposal = blocked ? null : await finding(db, row, data);
  if ((await owner(db, who.workspace, who.actor)).scope !== who.scope)
    throw changed();
  return {
    ok: true,
    ...who,
    admin: admin(who),
    revision: row.revision,
    targets,
    agents,
    blocked,
    reply,
    proposal,
    ...data,
  };
}
export type TaskView = Awaited<ReturnType<typeof maintenanceTask>>;
export async function runScheduledMaintenance(
  db: D1Database,
  scheduledTime: number,
  options: Options = {},
) {
  const now = (options.clock ?? Date.now)();
  const list = await db
    .prepare(
      `SELECT workspace_id AS workspace,user_id AS actor,revision,scope,record FROM composer_maintenance_tasks WHERE due IS NOT NULL AND due<=? ORDER BY due LIMIT 3`,
    )
    .bind(Math.min(scheduledTime, now))
    .all<Row>();
  const results: string[] = [];
  for (const row of list.results) {
    try {
      const data = JSON.parse(row.record) as Task;
      if (
        !data.config ||
        data.paused ||
        data.lease ||
        !data.due ||
        data.due > now ||
        row.scope !== (await owner(db, row.workspace, row.actor)).scope ||
        !valid(data.config, row, await connections(db, row, now))
      ) {
        throw changed();
      }
      if (data.cooldown > now) {
        results.push("deferred");
        continue;
      }
      await run(db, row, data, "scheduled", options);
      results.push("checked");
    } catch {
      // Never replay an abandoned claim or let a blocked row starve the queue.
      // A racing pause, run or reconfiguration has already advanced revision.
      await db
        .prepare(
          `UPDATE composer_maintenance_tasks SET due=NULL,revision=revision+1,record=json_set(record,'$.paused',json('true'),'$.due',NULL,'$.lease',0,'$.interrupted',json('true')) WHERE workspace_id=? AND user_id=? AND revision=?`,
        )
        .bind(row.workspace, row.actor, row.revision)
        .run();
      results.push("held");
    }
  }
  return results;
}
