import { workspacePublications } from "./stacks.mjs";
import { publicFacts, readEnquiryReceipts } from "./overview-recovery.ts";
import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { isCreatorRole } from "./creator-access.ts";
import {
  resolveWorkspace,
  membership,
  requireCapability,
  StackError,
} from "./stacks.mjs";
import {
  overviewSnapshot,
  overviewSources,
  type OverviewSnapshot,
} from "./overview-contract.ts";
import { APP_ID, ENVIRONMENT_ID, WORKSPACE_ID } from "./admin-scope.ts";
import { readResourceInventory } from "./resource-inventory.ts";
import { workspaceResourceFindings } from "./overview-attention.ts";
import { orderAttentionHref, readOrderAttention } from "./order-attention.ts";
import { readPluginTrustAttention } from "./plugin-trust-attention.ts";
import {
  releaseAttentionCopy,
  releaseAttentionKey,
  type ReleaseAttentionRow,
} from "./release-attention.ts";
import { appSettings } from "./app-settings.mjs";
const origin = "https://composer.loftwah.com";
const scope = {
  workspace: z.string().regex(WORKSPACE_ID).optional(),
  environment: z.string().regex(ENVIRONMENT_ID).optional(),
  app: z.string().regex(APP_ID).optional(),
};
const select = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), ...scope }).strict(),
  z
    .object({
      action: z.literal("recheck"),
      source: z.enum(overviewSources),
      ...scope,
    })
    .strict(),
]);
interface Context {
  user?: { id: string; role: number; name?: string | null };
  request: Request;
  input: unknown;
}
interface Runtime {
  DB?: D1Database;
  PUBLIC_ORIGIN?: unknown;
  RESOURCE_ACCOUNT_ID?: unknown;
  RESOURCE_ENVIRONMENT?: unknown;
}
type Source = OverviewSnapshot["sources"][number];
type SourceId = Source["id"];
type Item = OverviewSnapshot["items"][number];
type SourceResult = { source: Source; items: Item[] };
interface BaseRow {
  id: string;
  created_at: string;
  updated_at: string;
}
const LABELS: Record<SourceId, string> = {
  platform: "Internal platform",
  workflows: "Workflows",
  resources: "App resources",
  orders: "Orders",
  notifications: "Owner notifications",
  delivery: "Release receipts",
  "plugin-trust": "Plugin Trust",
};
function timestamp(input: string) {
  const text = input.includes("T") ? input : input.replace(" ", "T") + "Z";
  const time = Date.parse(text);
  if (!Number.isFinite(time)) throw Error("Invalid stored observation date");
  return new Date(time).toISOString();
}
function group(
  rows: BaseRow[],
  source: Item["source"],
  key: (row: BaseRow) => string,
  describe: (
    row: BaseRow,
  ) => Pick<Item, "title" | "summary" | "action" | "href">,
  app: (row: BaseRow) => string | null = () => null,
): Item[] {
  const items = new Map<string, Item>();
  for (const row of rows) {
    const groupKey = key(row),
      created = timestamp(row.created_at),
      updated = timestamp(row.updated_at);
    const prior = items.get(groupKey);
    if (prior) {
      prior.count++;
      prior.firstObserved =
        prior.firstObserved < created ? prior.firstObserved : created;
      prior.lastObserved =
        prior.lastObserved > updated ? prior.lastObserved : updated;
    } else
      items.set(groupKey, {
        id: source + ":" + groupKey,
        source,
        app: app(row),
        ...describe(row),
        count: 1,
        firstObserved: created,
        lastObserved: updated,
      });
  }
  return [...items.values()];
}
export async function manageOverview(ctx: Context, runtime: Runtime) {
  try {
    if (!ctx.user || !isCreatorRole(ctx.user.role))
      throw new StackError(
        "FORBIDDEN",
        "A signed-in Composer creator is required.",
        403,
      );
    if (!runtime.DB || runtime.PUBLIC_ORIGIN !== origin)
      throw new StackError(
        "UNAVAILABLE",
        "Overview is disconnected in this environment.",
      );
    if (
      ctx.request.method !== "GET" ||
      (ctx.request.headers.has("Origin") &&
        ctx.request.headers.get("Origin") !== origin)
    )
      throw new StackError(
        "FORBIDDEN",
        "Open this read-only overview from Composer administration.",
        403,
      );
    const url = new URL(ctx.request.url);
    for (const key of url.searchParams.keys())
      if (url.searchParams.getAll(key).length !== 1)
        throw new StackError("INVALID", "Choose each overview filter once.");
    const input = select.parse(ctx.input),
      db = runtime.DB,
      user = ctx.user;
    const administrator = user.role === 50;
    const workspace = await resolveWorkspace(db, user, input.workspace ?? null);
    requireCapability(workspace.role, "read");
    const target = z
      .object({
        account: z.string().regex(/^[a-zA-Z0-9-]{1,80}$/),
        environment: z.string().regex(ENVIRONMENT_ID),
      })
      .parse({
        account: runtime.RESOURCE_ACCOUNT_ID,
        environment: runtime.RESOURCE_ENVIRONMENT,
      });
    // Only scopes this workspace actually records for the configured account
    // are offered. A client-supplied value must match one of them.
    // The workspace list and recorded environments read the same resolved scope
    // but not each other. Two connections stay inside D1's concurrent budget.
    const [spaces, recorded] = await Promise.all([
      db
        .prepare(
          "SELECT w.id,w.name,m.role FROM creator_members m JOIN creator_workspaces w ON w.id=m.workspace_id WHERE m.user_id=? ORDER BY CASE WHEN w.id=(SELECT workspace_id FROM creator_personal_workspaces WHERE user_id=?) THEN 0 ELSE 1 END,w.created_at,w.id LIMIT 32",
        )
        .bind(user.id, user.id)
        .all<{ id: string; name: string; role: string }>(),
      db
        .prepare(
          "SELECT DISTINCT environment FROM creator_app_resources WHERE workspace_id=? AND account_id=? ORDER BY environment LIMIT 8",
        )
        .bind(workspace.id, target.account)
        .all<{ environment: string }>(),
    ]);
    const workspaces = spaces.results
      .filter(
        (row) =>
          WORKSPACE_ID.test(row.id) &&
          row.name.length > 0 &&
          row.name.length <= 120 &&
          (row.role === "owner" || row.role === "editor" || row.role === "viewer"),
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role as "owner" | "editor" | "viewer",
      }));
    if (!workspaces.some((row) => row.id === workspace.id))
      workspaces.unshift({
        id: workspace.id,
        name: workspace.name,
        role: workspace.role,
      });
    const environments = [
      target.environment,
      ...recorded.results
        .map((row) => row.environment)
        .filter(
          (value) => value !== target.environment && ENVIRONMENT_ID.test(value),
        ),
    ].slice(0, 8);
    if (input.environment && !environments.includes(input.environment))
      throw new StackError(
        "INVALID",
        "That environment is not recorded for this workspace. Choose one of the environments this workspace uses.",
        400,
      );
    const environment = input.environment ?? target.environment;
    const appRows = await db
      .prepare(
        "SELECT app, COUNT(*) AS resources FROM creator_app_resources WHERE workspace_id=? AND account_id=? AND environment=? GROUP BY app ORDER BY app LIMIT 20",
      )
      .bind(workspace.id, target.account, environment)
      .all<{ app: string; resources: number }>();
    const apps = appRows.results
      .filter((row) => APP_ID.test(row.app))
      .map((row) => ({ id: row.app, resources: Number(row.resources) }));
    if (input.app && !apps.some((app) => app.id === input.app))
      throw new StackError(
        "INVALID",
        "That app has no recorded resource in this workspace and environment. Choose another scope or open App resources.",
        400,
      );
    const selectedApp = input.app ?? null;
    if (
      input.action === "recheck" &&
      input.source === "notifications" &&
      workspace.role === "viewer"
    )
      throw new StackError(
        "FORBIDDEN",
        "Private Inbox signals require current owner or editor access. Ask the workspace owner.",
        403,
      );
    if (input.action === "recheck" && input.source === "plugin-trust" && !administrator)
      throw new StackError(
        "FORBIDDEN",
        "Plugin Trust review items require a signed-in administrator.",
        403,
      );
    if (input.action === "recheck" && input.source === "orders" && !administrator)
      throw new StackError(
        "FORBIDDEN",
        "Saved order exceptions require a signed-in administrator.",
        403,
      );
    const link = (
      page: string,
      fragment: string,
      resource?: string,
      item?: string,
    ) =>
      "/_emdash/admin/plugins/composer-stacks/" +
      page +
      "?" +
      new URLSearchParams({
        workspace: workspace.id,
        ...(resource ? { resource } : {}),
        ...(item ? { item } : {}),
      }) +
      "#" +
      fragment;
    function unchecked(
      id: SourceId,
      status: "restricted" | "unavailable",
      note: string,
    ): SourceResult {
      return {
        source: { id, label: LABELS[id], status, count: null, atLimit: false, note },
        items: [],
      };
    }
    async function collect(
      id: SourceId,
      read: () => Promise<Item[]>,
    ): Promise<SourceResult> {
      try {
        const found = await read();
        const n = found.reduce((total, item) => total + item.count, 0);
        const source: Source = {
          id,
          label: LABELS[id],
          status: "checked",
          count: n,
          atLimit: n >= (id === "notifications" ? 100 : id === "delivery" ? 20 : 50),
          note:
            id === "notifications"
              ? "Only the latest 30 notification records shown per visitor book, up to 100 matching records in total. Older problems may remain. Provider health and the live application are not checked."
              : id === "resources"
                ? "Saved resource findings for this account. Configuration history for archived stacks stays in App resources. This is a read of Composer records."
                : id === "delivery"
                  ? "Only recorded production release receipts that failed or lack an independent live read, newest 20. Recording is evidence, not approval; no Worker version or live source is read here."
                  : id === "orders"
                    ? "Only saved orders in this workspace and environment with a failed, expired or cancelled payment, or a retained uncertain or failed step, newest 50. No provider is contacted and no payment state is inferred."
                    : "Only problems among the latest 50 records shown in the owning screen. Older retained problems may remain. Provider health and the live application are not checked.",
        };
        return { source, items: found };
      } catch {
        return unchecked(
          id,
          "unavailable",
          "These records could not be checked. Open the owning screen or retry; unavailable is not zero.",
        );
      }
    }
    const readPlatform = () => collect("platform", async () => {
      // Request IDs are global primary keys. Scope the newest 50 to this workspace
      // once per query so SQLite can look up plans by ID instead of scanning history.
      const malformed = await db
        .prepare(
          "SELECT COUNT(*) AS n FROM creator_platform_requests WHERE id IN (SELECT id FROM creator_platform_requests WHERE workspace_id=? ORDER BY created_at DESC,id LIMIT 50) AND status='needs-attention' AND (CASE WHEN json_valid(plan_json) THEN COALESCE(json_type(plan_json,'$.target.account'),'missing') ELSE 'invalid' END != 'text' OR CASE WHEN json_valid(plan_json) THEN COALESCE(json_type(plan_json,'$.target.environment'),'missing') ELSE 'invalid' END != 'text')",
        )
        .bind(workspace.id)
        .first<{ n: number }>();
      if (malformed?.n)
        throw Error("A retained platform target cannot be assessed.");
      const rows = await db
        .prepare(
          "SELECT id,plan_json,created_at,updated_at FROM creator_platform_requests WHERE id IN (SELECT id FROM creator_platform_requests WHERE workspace_id=? ORDER BY created_at DESC,id LIMIT 50) AND status='needs-attention' AND CASE WHEN json_valid(plan_json) THEN json_extract(plan_json,'$.target.account') ELSE NULL END=? AND CASE WHEN json_valid(plan_json) THEN json_extract(plan_json,'$.target.environment') ELSE NULL END=? ORDER BY updated_at DESC,id LIMIT 50",
        )
        .bind(workspace.id, target.account, environment)
        .all<BaseRow & { plan_json: string }>();
      const matched = rows.results.filter((row) => {
        const plan = z
          .object({
            target: z.object({ account: z.string(), environment: z.string() }),
          })
          .parse(JSON.parse(row.plan_json));
        return (
          plan.target.account === target.account &&
          plan.target.environment === environment
        );
      });
      return group(
        matched,
        "platform",
        (row) => row.id,
        (row) => ({
          title: "A platform request needs attention",
          summary:
            "Inspect the saved reason and use the request’s supported reconciliation or recovery action.",
          action: "Open request",
          href: link("platform", "platform-request-" + row.id),
        }),
      );
    });
    const readWorkflows = () => collect("workflows", async () => {
      const rows = await db
        .prepare(
          "SELECT id,recipe,source_id,created_at,updated_at FROM creator_workflow_runs WHERE workspace_id=? AND account_id=? AND environment=? AND synthetic=0 AND state='needs-attention' AND id IN (SELECT id FROM creator_workflow_runs WHERE workspace_id=? AND account_id=? AND environment=? ORDER BY created_at DESC,id DESC LIMIT 50) ORDER BY updated_at DESC,id LIMIT 50",
        )
        .bind(
          workspace.id,
          target.account,
          environment,
          workspace.id,
          target.account,
          environment,
        )
        .all<BaseRow & { recipe: string; source_id: string }>();
      return group(
        rows.results,
        "workflows",
        (row) => {
          const value = row as BaseRow & { recipe: string; source_id: string };
          return value.recipe + ":" + value.source_id;
        },
        (row) => ({
          title: "A workflow needs attention",
          summary:
            "One or more runs for this source failed. Open the retained steps and use only the recipe’s supported retry.",
          action: "Open workflow run",
          href: link("workflows", "workflow-run-" + row.id),
        }),
      );
    });
    let books: OverviewSnapshot["books"];
    const readResources = () => collect("resources", async () => {
      if (selectedApp && selectedApp !== "guestbook") return [];
      // Use the same records as App resources, then select actionable work
      // for Workspace home.
      const inventory = await readResourceInventory(db, {
        workspace,
        account: target.account,
        environment: target.environment,
        installedSource: z
          .string()
          .regex(/^[a-f0-9]{40}$/)
          .nullable()
          .parse(appSettings.guestbook?.source?.commit ?? null),
        now: Date.now(),
      });
      const matching = inventory.resources.filter(
        (r) => r.account === target.account && r.environment === environment,
      );
      const publications = matching.length
        ? await workspacePublications(db, workspace.id).catch(() => null)
        : [];
      books = matching.map((book) => publicFacts(book, publications));
      return matching
        .filter((resource) => resource.status !== "in-step")
        .flatMap((resource) => {
          const findings = workspaceResourceFindings(resource, inventory.bindingsAndOperationsComplete);
          const lead = findings.find(({ severity }) => severity === "attention") ??
            findings.find(({ severity }) => severity === "unknown") ?? findings[0];
          if (!lead) return [];
          return [{
            id: "resources:" + resource.id,
            source: "resources" as const,
            app: resource.app,
            title: lead.title,
            summary: lead.detail,
            action: "Open App resources",
            href: link("resources", "ri-resource-" + resource.id),
            count: 1,
            firstObserved: resource.recordedAt,
            lastObserved:
              resource.lastConfirmedOperation?.at ?? resource.recordedAt,
          }];
        });
    });
    async function readOrders(): Promise<SourceResult> {
      if (!administrator)
        return unchecked(
          "orders",
          "restricted",
          "Saved order exceptions require a signed-in administrator. Restricted is not zero.",
        );
      return collect("orders", async () => {
        const found = await readOrderAttention(db, {
          workspace: workspace.id,
          account: target.account,
          environment,
        });
        const focused = found.filter(
          (item) => !selectedApp || !item.app || item.app === selectedApp,
        );
        return focused.map((item) => ({
          id: "orders:" + item.id,
          source: "orders" as const,
          app: item.app,
          title: item.title,
          summary: item.summary,
          action: item.action,
          href: orderAttentionHref(workspace.id, item.orderId),
          count: 1,
          firstObserved: item.firstObserved,
          lastObserved: item.lastObserved,
        }));
      });
    }
    async function readNotifications(): Promise<SourceResult> {
      if (workspace.role === "viewer")
        return unchecked(
          "notifications",
          "restricted",
          "Private Inbox signals require current owner or editor access.",
        );
      return collect("notifications", async () => {
        if (selectedApp && selectedApp !== "guestbook") return [];
        const rows = await db
          .prepare(
            // Keep resources outermost. Look up just their latest 30 rowids
            // before filtering status. NOT INDEXED on n keeps SQLite from
            // rescanning each resource's history instead of probing by rowid.
            `SELECT n.id,n.item_id,n.resource_id,r.app AS app,n.created_at,n.updated_at
             FROM creator_app_resources r
             CROSS JOIN creator_enquiry_notification_outbox n NOT INDEXED
             WHERE r.workspace_id=? AND r.account_id=? AND r.environment=? AND r.app=? AND r.state='ready'
               AND n.rowid IN (
                 SELECT rowid FROM creator_enquiry_notification_outbox
                 WHERE workspace_id=r.workspace_id AND resource_id=r.id
                 ORDER BY created_at DESC,id LIMIT 30
               )
               AND n.id IS NOT NULL AND n.workspace_id=r.workspace_id AND n.resource_id=r.id
               AND n.account_id=r.account_id AND n.environment=r.environment AND n.target=r.target
               AND n.state IN ('blocked','failed','uncertain','sending')
             ORDER BY n.updated_at DESC,n.id LIMIT 100`,
          )
          .bind(
            workspace.id,
            target.account,
            environment,
            selectedApp ?? "guestbook",
          )
          .all<BaseRow & { resource_id: string; app: string }>();
        return group(
          rows.results,
          "notifications",
          (row) => (row as BaseRow & { resource_id: string }).resource_id,
          (row) => ({
            title: "A visitor book’s notifications need attention",
            summary:
              "Check the connection or held send outcome in Inbox. Uncertain messages must be reconciled before repetition.",
            action: "Open Inbox notification",
            href: link(
              "enquiries",
              "notification-" + row.id,
              (row as BaseRow & { resource_id: string }).resource_id,
              (row as BaseRow & { item_id: string | null }).item_id ?? undefined,
            ),
          }),
          (row) => (row as BaseRow & { app: string }).app,
        );
      });
    }
    async function readDelivery(): Promise<SourceResult> {
      if (!administrator)
        return unchecked(
          "delivery",
          "restricted",
          "Recorded release receipts require a signed-in administrator. Restricted is not zero.",
        );
      return collect("delivery", async () => {
        const rows = await db
          .prepare(
            "SELECT id,commit_sha,environment,state,release_performed,verification_performed,generated_at AS created_at,recorded_at AS updated_at FROM composer_delivery_runs WHERE mode='release' AND (state='failed' OR (release_performed=1 AND verification_performed=0)) ORDER BY recorded_at DESC,id DESC LIMIT 20",
          )
          .all<BaseRow & ReleaseAttentionRow>();
        return group(
          rows.results,
          "delivery",
          (row) => releaseAttentionKey(row as BaseRow & ReleaseAttentionRow),
          (row) => ({
            ...releaseAttentionCopy(row as BaseRow & ReleaseAttentionRow),
            href: link("delivery", "delivery-run-" + row.id),
          }),
        );
      });
    }
    async function readPluginTrust(): Promise<SourceResult> {
      try {
        const attention = await readPluginTrustAttention(db, { administrator });
        if (attention.status !== "checked")
          return unchecked("plugin-trust", attention.status, attention.note);
        return {
          source: {
            id: "plugin-trust",
            label: LABELS["plugin-trust"],
            status: "checked",
            count: attention.items.reduce((total, item) => total + item.count, 0),
            atLimit: attention.atLimit,
            note: attention.note,
          },
          items: attention.items.map((item) => ({
            id: item.id,
            source: "plugin-trust" as const,
            app: null,
            title: item.title,
            summary: item.summary,
            action: item.action,
            href: item.href,
            count: item.count,
            firstObserved: item.firstObserved,
            lastObserved: item.lastObserved,
          })),
        };
      } catch {
        return unchecked(
          "plugin-trust",
          "unavailable",
          "Plugin Trust review items could not be read. Unavailable is not zero; open the Trust Centre or retry.",
        );
      }
    }
    // Resource inventory can open three connections and Plugin Trust two. Keep
    // the second group within the six-connection budget even if an inventory
    // read rejects while two other inventory reads are still pending.
    const [platform, workflows, resources, delivery] = await Promise.all([
      readPlatform(),
      readWorkflows(),
      readResources(),
      readDelivery(),
    ]);
    const [orders, notifications, pluginTrust] = await Promise.all([
      readOrders(),
      readNotifications(),
      readPluginTrust(),
    ]);
    // Source order also breaks ties in the stable timestamp sort below.
    const collected = [
      platform,
      workflows,
      resources,
      orders,
      notifications,
      delivery,
      pluginTrust,
    ];
    const sources = collected.map(({ source }) => source);
    const items = collected.flatMap(({ items }) => items);
    const enquiries =
      workspace.role !== "viewer" &&
      (!selectedApp || selectedApp === "guestbook")
        ? await readEnquiryReceipts(
            db,
            workspace.id,
            target.account,
            environment,
          ).catch(() => null)
        : undefined;
    const currentRole = await membership(db, workspace.id, user.id);
    requireCapability(currentRole, "read");
    if (currentRole === "viewer" && workspace.role !== "viewer")
      throw new StackError(
        "FORBIDDEN",
        "Private overview access changed. Refresh the selected workspace.",
        403,
      );
    const checkedAt = new Date().toISOString();
    if (input.action === "recheck") {
      const requested = sources.find((source) => source.id === input.source);
      if (!requested || requested.status !== "checked")
        return {
          ok: false as const,
          code:
            requested?.status === "restricted" ? "FORBIDDEN" : "UNAVAILABLE",
          source: input.source,
          message:
            LABELS[input.source] +
            " could not be rechecked. It remains " +
            (requested?.status === "restricted" ? "restricted" : "unavailable") +
            ", which is not zero. Retry or open its owning screen.",
        };
    }
    const snapshot = overviewSnapshot.parse({
      ok: true,
      version: "composer.overview/1",
      workspace: { ...workspace, role: currentRole },
      target: { account: target.account, environment },
      selection: { app: selectedApp },
      available: { workspaces, environments, apps },
      checkedAt,
      books,
      enquiries,
      sources,
      items: items.sort((a, b) => b.lastObserved.localeCompare(a.lastObserved)),
    });
    if (input.action === "recheck")
      snapshot.rechecked = { source: input.source, at: checkedAt };
    return snapshot;
  } catch (error) {
    return {
      ok: false as const,
      code: error instanceof StackError ? error.code : "UNAVAILABLE",
      message:
        error instanceof StackError
          ? error.message
          : "Overview could not confirm this selected workspace and target. Refresh or open its owning screens.",
    };
  }
}
