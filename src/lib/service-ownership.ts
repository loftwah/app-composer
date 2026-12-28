import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { isCreatorRole } from "./creator-access.ts";
import { resolveExistingWorkspace, StackError } from "./stacks.mjs";
import {
  ownershipChange,
  serviceAssignment,
  serviceCatalogue,
  type ServiceCatalogue,
  type ServiceRecord,
} from "./service-ownership-contract.ts";

const host = "https://composer.loftwah.com";
const workspaceId = z.string().regex(/^[a-z0-9-]{6,64}$/);
type Scope = {
  workspace: string;
  grant: string;
  account: string;
  app: string;
  environment: string;
  kind: string;
  now?: string;
};
const latest = `SELECT MAX(o.version) FROM creator_service_ownership o
 WHERE o.workspace_id=s.workspace_id AND o.service_id=s.service_id`;
function hold(): never {
  throw new StackError(
    "OWNERSHIP_HOLD",
    "Review the service target, owner and deputy before continuing.",
    409,
  );
}

// The caller must still check the reviewer's own authority and active grant.
// Reuse this predicate inside the decision write so a transfer, revocation,
// changed target or member removal cannot race the preceding read.
export async function serviceOwnershipGuard(db: D1Database, scope: Scope) {
  const { workspace, grant, account, app, environment, kind } = scope;
  const sql = `SELECT g.owner_id AS primary_id, COALESCE(a.version,0) AS version,
    w.access_revision, s.evidence
    FROM creator_agent_grants g
    JOIN creator_workspaces w ON w.id=g.workspace_id
    JOIN creator_service_sources s ON s.workspace_id=g.workspace_id AND s.service_id='grant:'||g.id
    JOIN creator_members m ON m.workspace_id=g.workspace_id AND m.user_id=g.owner_id AND m.role='owner'
    LEFT JOIN creator_service_ownership a ON a.workspace_id=s.workspace_id AND a.service_id=s.service_id AND a.version=(${latest})
    WHERE g.workspace_id=? AND g.id=? AND g.account_id=? AND g.app=? AND g.environment_id=? AND g.environment_kind=?
    AND g.revoked_at IS NULL AND julianday(g.expires_at)>julianday(?) AND g.owner_id<>g.agent_id
    AND (a.version IS NULL OR (a.evidence=s.evidence AND json_extract(a.assignment,'$.primary')=g.owner_id
       AND json_extract(a.assignment,'$.lifecycle')='active'))
    AND (
      (EXISTS (SELECT 1 FROM creator_personal_workspaces p WHERE p.workspace_id=g.workspace_id AND p.user_id=g.owner_id)
       AND NOT EXISTS (SELECT 1 FROM creator_members x WHERE x.workspace_id=g.workspace_id AND x.user_id<>g.owner_id)
       AND json_extract(a.assignment,'$.deputy') IS NULL)
      OR
      (json_extract(a.assignment,'$.deputy')=g.fallback_id AND g.owner_id<>g.fallback_id AND g.fallback_id<>g.agent_id
       AND EXISTS (SELECT 1 FROM creator_members d WHERE d.workspace_id=g.workspace_id AND d.user_id=g.fallback_id))
    )`;
  const args = [
    workspace,
    grant,
    account,
    app,
    environment,
    kind,
    scope.now ?? new Date().toISOString(),
  ];
  const row = await db
    .prepare(sql)
    .bind(...args)
    .first<{
      primary_id: string;
      version: number;
      access_revision: number;
      evidence: string;
    }>();
  if (!row) hold();
  return {
    primary: row.primary_id,
    version: row.version,
    sql: `EXISTS (${sql} AND COALESCE(a.version,0)=? AND w.access_revision=? AND s.evidence=?)`,
    bindings: [...args, row.version, row.access_revision, row.evidence],
  };
}

type Member = ServiceCatalogue["members"][number];
type History = ServiceRecord["history"][number];
type Source = Pick<
  ServiceRecord,
  | "source"
  | "app"
  | "account"
  | "environment"
  | "kind"
  | "target"
  | "rolePack"
  | "grantRoles"
> & { agent?: string };
// Read and conditional writes share the same workspace-limited sources.
// A release changes a recorded revision, not the identity of a service.
// Never pull publication bodies, recipe inputs or workflow output into this view.
const catalogueSources = `WITH selected(id) AS (VALUES (?)), sources AS (
 SELECT s.workspace_id,s.service_id,s.state,s.evidence,
   r.configuration_revision AS recorded_revision,NULL AS recorded_at
 FROM creator_service_sources s
 LEFT JOIN creator_app_resources r ON r.workspace_id=s.workspace_id AND s.service_id LIKE 'resource:%' AND r.id=substr(s.service_id,10)
 WHERE s.workspace_id=(SELECT id FROM selected)
 UNION ALL
 SELECT c.workspace_id,'stack:'||c.id,
   CASE WHEN c.status='archived' THEN 'archived'
        WHEN c.status='published' AND c.published_json=p.document_json AND json_valid(p.document_json) THEN 'published'
        ELSE 'unpublished' END,
   json_object('source','stack','app',c.slug,'account','','environment','Publication',
     'kind','Stack','target',c.slug,'instance',c.id,'rolePack',NULL,'grantRoles',NULL),
   p.revision,p.published_at
 FROM creator_stacks c
 LEFT JOIN creator_stack_publications p ON p.stack_id=c.id AND p.revision=c.published_revision
 WHERE c.workspace_id=(SELECT id FROM selected) AND (c.published_revision IS NOT NULL OR c.status='published')
 UNION ALL
 SELECT w.workspace_id,'workflow:'||w.recipe,
   CASE WHEN w.enabled=1 THEN 'configured' ELSE 'paused' END,
   json_object('source','workflow','app','Workflow','account',w.account_id,'environment',w.environment,
     'kind','Recipe','target',w.recipe,'instance',w.recipe,'rolePack',NULL,'grantRoles',NULL),
   w.revision,w.updated_at
 FROM creator_workflow_recipes w WHERE w.workspace_id=(SELECT id FROM selected)
)`;
type Row = {
  service_id: string;
  evidence: string;
  state: string;
  recorded_revision?: number | null;
  recorded_at?: string | null;
};
type Entry = {
  service_id: string;
  version: number;
  actor: string;
  recorded_at: string;
  assignment: string;
  reason: string;
  evidence: string;
};

function assess(
  record: ServiceRecord,
  members: Member[],
  personal: Member | undefined,
): [ServiceRecord["status"], string] {
  const a = record.assignment;
  if (a?.lifecycle === "retired" || record.state === "archived")
    return ["retired", "Retained for handover history."];
  if (record.history.length && record.history[0].evidence !== record.evidence)
    return [
      "conflict",
      "The source target changed. Review the new account and environment.",
    ];
  if (a?.lifecycle === "conflict")
    return ["conflict", "Resolve the conflicting ownership records."];
  if (
    a?.lifecycle === "disconnected" ||
    !["ready", "proposal-only", "published", "configured"].includes(
      record.state,
    )
  )
    return [
      "disconnected",
      "Check the source and its current state before relying on this record.",
    ];
  if (
    !a ||
    !members.some((m) => m.id === a.primary) ||
    (a.deputy && !members.some((m) => m.id === a.deputy)) ||
    (!a.deputy && !personal)
  )
    return ["orphan", "Choose a current owner and deputy."];
  const grant = record.grantRoles;
  if (
    grant &&
    (a.primary !== grant.primary ||
      (a.deputy && a.deputy !== grant.deputy) ||
      !members.some((m) => m.role === "owner" && m.id === grant.primary))
  )
    return [
      "conflict",
      "Compare the assignment with the grant contacts and workspace owner.",
    ];
  if (!record.version)
    return [
      "individual",
      "Inherited from the sole owner of this personal workspace.",
    ];
  return ["current", "Contacts match current workspace membership."];
}

export async function readServiceOwnership(
  db: D1Database,
  actorId: string,
  workspace: string,
): Promise<ServiceCatalogue> {
  const rows = (sql: string) => db.prepare(sql).bind(workspace);
  const [access, members, targets, entries, bindings, published] =
    await db.batch<Record<string, unknown>>([
      db
        .prepare(
          "SELECT m.role,w.access_revision FROM creator_members m JOIN creator_workspaces w ON w.id=m.workspace_id WHERE m.workspace_id=? AND m.user_id=?",
        )
        .bind(workspace, actorId),
      rows(`SELECT m.user_id AS id,COALESCE(NULLIF(m.display_name,''),m.user_id) AS name,m.role,
     EXISTS(SELECT 1 FROM creator_personal_workspaces p WHERE p.workspace_id=m.workspace_id AND p.user_id=m.user_id) AS personal
     FROM creator_members m WHERE m.workspace_id=? ORDER BY m.user_id`),
      rows(catalogueSources + " SELECT * FROM sources ORDER BY service_id"),
      rows(
        "SELECT * FROM creator_service_ownership WHERE workspace_id=? ORDER BY service_id,version DESC",
      ),
      rows(`SELECT b.resource_id,b.instance_id,s.slug FROM creator_stack_resource_bindings b
     JOIN creator_stacks s ON s.id=b.stack_id JOIN creator_app_resources r ON r.id=b.resource_id AND r.workspace_id=s.workspace_id
     WHERE s.workspace_id=? ORDER BY s.slug,b.instance_id`),
      // The mutable stack bindings can already point at a replacement.
      // Resolve only resource IDs from the selected immutable publication.
      rows(`SELECT DISTINCT s.id AS stack_id,r.id AS resource_id
     FROM creator_stacks s JOIN creator_stack_publications p
       ON p.stack_id=s.id AND p.revision=s.published_revision AND s.published_json=p.document_json
     JOIN json_each(CASE WHEN json_valid(p.document_json) THEN p.document_json ELSE '{}' END,'$.instances') i
     JOIN creator_app_resources r ON r.workspace_id=s.workspace_id
       AND r.id=CASE WHEN i.type='object' THEN json_extract(i.value,'$.resource.id') END
       AND r.app=CASE WHEN i.type='object' THEN json_extract(i.value,'$.app') END
     WHERE s.workspace_id=? AND s.status='published'
       AND CASE WHEN i.type='object' THEN COALESCE(json_extract(i.value,'$.visible'),1)=1 ELSE 0 END
     ORDER BY s.id,r.id`),
    ]);
  const current = access.results[0];
  if (!current)
    throw new StackError("FORBIDDEN", "Open a workspace you belong to.", 403);
  const people = members.results as unknown as (Member & {
    personal: number;
  })[];
  const personal =
    people.length === 1 && people[0].personal && people[0].role === "owner"
      ? people[0]
      : undefined;
  const all = new Map(
    (targets.results as unknown as Row[]).map((row) => [row.service_id, row]),
  );
  const history = new Map<string, History[]>();
  for (const row of entries.results as unknown as Entry[]) {
    const id = row.service_id;
    if (!all.has(id))
      all.set(id, { service_id: id, evidence: row.evidence, state: "removed" });
    const list = history.get(id) ?? [];
    list.push({
      version: row.version,
      actor: row.actor,
      at: row.recorded_at,
      reason: row.reason,
      evidence: row.evidence,
      assignment: serviceAssignment.parse(JSON.parse(row.assignment)),
    });
    history.set(id, list);
  }
  const services: ServiceRecord[] = [];
  for (const [id, row] of all) {
    const source: Source = JSON.parse(row.evidence);
    const events = history.get(id) ?? [];
    const assignment =
      events[0]?.assignment ??
      (personal
        ? serviceAssignment.parse({
            primary: personal.id,
            deputy: null,
            team: "Personal workspace",
            escalation: "Contact the workspace owner.",
            dependencies: [],
            lifecycle: "active",
          })
        : null);
    const record: ServiceRecord = {
      id,
      ...source,
      version: events[0]?.version ?? 0,
      state: row.state,
      observedRevision: row.recorded_revision ?? null,
      observedAt: row.recorded_at ?? null,
      bound:
        row.state === "published"
          ? [
              ...new Set(
                published.results
                  .filter((b) => "stack:" + b.stack_id === id)
                  .map((b) => "resource:" + b.resource_id),
              ),
            ]
          : [],
      evidence: row.evidence,
      bindings: bindings.results
        .filter((b) => "resource:" + b.resource_id === id)
        .map((b) => b.slug + " / " + b.instance_id),
      assignment,
      history: events,
      status: "orphan",
      reason: "",
    };
    [record.status, record.reason] = assess(record, people, personal);
    services.push(record);
  }
  return serviceCatalogue.parse({
    ok: true,
    viewerId: actorId,
    workspace,
    role: current.role,
    accessRevision: current.access_revision,
    members: people,
    services,
  });
}

function stale(): never {
  throw new StackError(
    "CONFLICT",
    "The assignment, workspace or target changed. Refresh and review it again.",
    409,
  );
}
function invalid(message: string): never {
  throw new StackError("INVALID", message);
}

export async function assignServiceOwnership(
  db: D1Database,
  actorId: string,
  input: unknown,
) {
  const parsed = ownershipChange.safeParse(input);
  if (!parsed.success)
    invalid("Check the contacts, runbook and reason for this change.");
  const {
    workspace,
    accessRevision,
    id,
    version,
    evidence,
    reason,
    assignment: a,
  } = parsed.data;
  const view = await readServiceOwnership(db, actorId, workspace);
  if (view.role !== "owner")
    throw new StackError(
      "FORBIDDEN",
      "Only the workspace owner can change an assignment.",
      403,
    );
  const service = view.services.find((s) => s.id === id);
  if (
    !service ||
    service.state === "removed" ||
    service.evidence !== evidence ||
    service.version !== version ||
    view.accessRevision !== accessRevision
  )
    stale();
  const primary = view.members.find((m) => m.id === a.primary);
  if (
    !primary ||
    (a.deputy && !view.members.some((m) => m.id === a.deputy)) ||
    a.primary === a.deputy ||
    (!a.deputy &&
      (view.members.length !== 1 ||
        !(await db
          .prepare(
            "SELECT 1 FROM creator_personal_workspaces WHERE workspace_id=? AND user_id=?",
          )
          .bind(workspace, a.primary)
          .first())))
  )
    invalid(
      "Choose current members and a different deputy for a shared workspace.",
    );
  const grant = service.grantRoles;
  if (
    grant &&
    a.lifecycle === "active" &&
    (primary.role !== "owner" ||
      grant.primary !== a.primary ||
      (a.deputy && grant.deputy !== a.deputy))
  )
    hold();
  const deps = a.dependencies.map((dep) =>
    view.services.find((s) => s.id === dep),
  );
  if (deps.some((s) => !s || s.id === id || s.state === "removed"))
    invalid(
      "Choose another service in this workspace or record the uncertainty.",
    );
  // A handover copies a reviewed pair of contacts once. It grants no rights,
  // creates no deployment and never follows future changes automatically.
  const from = a.handover;
  const predecessor = from && view.services.find((row) => row.id === from.id);
  if (from) {
    if (
      !predecessor ||
      predecessor.id === id ||
      predecessor.version !== from.version ||
      predecessor.evidence !== from.evidence ||
      predecessor.status !== "current" ||
      !predecessor.assignment
    )
      stale();
    if (
      predecessor.assignment.primary !== a.primary ||
      predecessor.assignment.deputy !== a.deputy
    )
      invalid(
        "Keep the original contacts for this handover or make a separate assignment.",
      );
  }
  const handoverCheck = predecessor
    ? ` AND EXISTS (
    SELECT 1 FROM sources h WHERE h.workspace_id=s.workspace_id AND h.service_id=?
    AND h.evidence=? AND h.state=? AND
    (SELECT MAX(v.version) FROM creator_service_ownership v WHERE v.workspace_id=h.workspace_id AND v.service_id=h.service_id)=?
    )`
    : "";
  // Preserve the actual target of each reviewed edge through the write.
  const predicate = deps
    .map(
      () =>
        " AND EXISTS (SELECT 1 FROM sources d WHERE d.workspace_id=s.workspace_id AND d.service_id=? AND d.evidence=? AND d.state=?)",
    )
    .join("");
  const result = await db
    .prepare(
      `INSERT INTO creator_service_ownership
    (workspace_id,service_id,version,evidence,assignment,actor,reason,recorded_at)
    ${catalogueSources}
    SELECT s.workspace_id,s.service_id,?,s.evidence,?,?,?,?
    FROM sources s JOIN creator_workspaces w ON w.id=s.workspace_id
    JOIN creator_members m ON m.workspace_id=s.workspace_id AND m.role='owner' AND m.user_id=?
    JOIN creator_members p ON p.workspace_id=s.workspace_id AND p.user_id=?
    WHERE s.workspace_id=? AND s.service_id=? AND s.evidence=? AND w.access_revision=?
    AND COALESCE((${latest}),0)=?
    AND ((? IS NOT NULL AND EXISTS (SELECT 1 FROM creator_members d WHERE d.workspace_id=s.workspace_id AND d.user_id=?))
      OR (? IS NULL AND NOT EXISTS (SELECT 1 FROM creator_members x WHERE x.workspace_id=s.workspace_id AND x.user_id<>p.user_id)
        AND EXISTS(SELECT 1 FROM creator_personal_workspaces c WHERE c.workspace_id=s.workspace_id AND c.user_id=p.user_id)))
    AND s.state=? ${handoverCheck} ${predicate}`,
    )
    .bind(
      workspace,
      version + 1,
      JSON.stringify(a),
      actorId,
      reason,
      new Date().toISOString(),
      actorId,
      a.primary,
      workspace,
      id,
      evidence,
      accessRevision,
      version,
      a.deputy,
      a.deputy,
      a.deputy,
      service.state,
      ...(predecessor
        ? [
            predecessor.id,
            predecessor.evidence,
            predecessor.state,
            predecessor.version,
          ]
        : []),
      ...deps.flatMap((d) => [d!.id, d!.evidence, d!.state]),
    )
    .run();
  if (result.meta.changes !== 1) stale();
  return readServiceOwnership(db, actorId, workspace);
}

interface Context {
  user?: { id: string; role: number; name?: string | null };
  request: Request;
  input: unknown;
}
interface Runtime {
  DB?: D1Database;
  PUBLIC_ORIGIN?: unknown;
}
export async function manageServiceOwnership(ctx: Context, runtime: Runtime) {
  try {
    const db = runtime.DB;
    if (!db || runtime.PUBLIC_ORIGIN !== host)
      throw new StackError("UNAVAILABLE", "Service ownership is unavailable.");
    const { user, request, input } = ctx;
    const origin = request.headers.get("Origin");
    if (
      !user ||
      !isCreatorRole(user.role) ||
      (origin !== null && origin !== host) ||
      (request.method !== "GET" &&
        (request.method !== "POST" ||
          origin !== host ||
          request.headers.get("X-EmDash-Request") !== "1"))
    )
      throw new StackError(
        "FORBIDDEN",
        "Open service ownership from Composer administration.",
        403,
      );
    const params = new URL(request.url).searchParams;
    if (request.method === "POST" && params.size)
      invalid("Send assignment fields in the request body.");
    if (request.method === "POST")
      return await assignServiceOwnership(db, user.id, input);
    const query = z
      .object({ action: z.literal("list"), workspace: workspaceId.optional() })
      .strict()
      .safeParse(input);
    if (!query.success) invalid("Choose a workspace.");
    for (const key of params.keys()) {
      if (
        (key !== "action" && key !== "workspace") ||
        params.getAll(key).length !== 1 ||
        params.get(key) !== query.data[key]
      )
        invalid("Choose each service filter once.");
    }
    let id = query.data.workspace;
    if (!id) {
      const row = await db
        .prepare(
          `SELECT m.workspace_id AS id FROM creator_members m WHERE m.user_id=?
        ORDER BY CASE WHEN m.workspace_id=(SELECT workspace_id FROM creator_personal_workspaces WHERE user_id=?) THEN 0 ELSE 1 END,
        m.created_at,m.workspace_id LIMIT 1`,
        )
        .bind(user.id, user.id)
        .first<{ id: string }>();
      if (!row)
        throw new StackError(
          "NOT_FOUND",
          "Open Creator stacks to choose a workspace first.",
          404,
        );
      id = row.id;
    }
    await resolveExistingWorkspace(db, user, id);
    return await readServiceOwnership(db, user.id, id);
  } catch (cause) {
    return {
      ok: false as const,
      code: cause instanceof StackError ? cause.code : "UNAVAILABLE",
      message:
        cause instanceof StackError
          ? cause.message
          : "Refresh to check service ownership again.",
    };
  }
}
