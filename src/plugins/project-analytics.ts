import type { D1Database } from "@cloudflare/workers-types";
import { definePlugin, PluginRouteError, type RouteContext } from "emdash";
import build from "../lib/build.json" with { type: "json" };
import {
  analyticsMcpScope,
  analyticsPluginId,
  analyticsProjectInput,
  analyticsWindowInput,
  analyticsWorkspaceInput,
  workspaceOutcomesPath,
} from "../lib/project-analytics-contract.ts";
import {
  analyticsSelection,
  analyticsWindow,
  readAnalyticsOverview,
  readProjectAnalytics,
} from "../lib/project-analytics.ts";
import { resolveFeedbackGrant } from "../lib/owner-feedback-observer.ts";
import { managePrivateOutcomes } from "../lib/private-outcomes.ts";

type Runtime = { DB?: D1Database; PUBLIC_ORIGIN?: string };
const read = {
  methods: ["POST"] as ["POST"],
  permission: "plugins:manage" as const,
  request: { body: "json" as const, maxBytes: 1024 },
};

async function checkAccess(
  ctx: RouteContext,
  runtime: Runtime,
  agent: boolean,
) {
  if (ctx.user?.role !== 50 || !ctx.user.id)
    throw new PluginRouteError(
      "FORBIDDEN",
      "Sign in as a Composer administrator.",
      403,
    );
  if (!agent) {
    if (ctx.request.headers.has("Authorization"))
      throw new PluginRouteError(
        "FORBIDDEN",
        "Use the signed-in Project analytics page.",
        403,
      );
    return;
  }
  if (!runtime.DB)
    throw new PluginRouteError(
      "UNAVAILABLE",
      "The analytics connection is unavailable.",
      503,
    );
  try {
    await resolveFeedbackGrant(
      runtime.DB,
      ctx.user.id,
      ctx.request.headers.get("Authorization"),
      analyticsMcpScope,
    );
  } catch {
    throw new PluginRouteError(
      "FORBIDDEN",
      "Use a named, unexpired token scoped only to Project analytics.",
      403,
    );
  }
}

export function projectAnalyticsPlugin(adminEntry: string, runtime: Runtime) {
  async function overview(ctx: RouteContext, agent: boolean) {
    await checkAccess(ctx, runtime, agent);
    const now = Date.now();
    const period = analyticsWindow(ctx.input, now);
    if (!period)
      throw new PluginRouteError(
        "INVALID",
        "Choose 7 or 30 closed UTC days.",
        400,
      );
    return readAnalyticsOverview(period, runtime, build.commit, now);
  }

  async function project(ctx: RouteContext, agent: boolean) {
    await checkAccess(ctx, runtime, agent);
    const now = Date.now();
    const selection = analyticsSelection(ctx.input, now);
    if (!selection)
      throw new PluginRouteError(
        "INVALID",
        "Choose a registered project and 7 or 30 closed UTC days.",
        400,
      );
    return readProjectAnalytics(selection, runtime, build.commit, now);
  }

  return definePlugin({
    id: analyticsPluginId,
    version: "1.0.0",
    admin: {
      entry: adminEntry,
      pages: [
        {
          path: "/projects",
          label: "Project analytics",
          icon: "chart",
          group: "Projects",
        },
      ],
    },
    routes: {
      overview: {
        ...read,
        input: analyticsWindowInput,
        handler: (ctx) => overview(ctx, false),
      },
      project: {
        ...read,
        input: analyticsProjectInput,
        handler: (ctx) => project(ctx, false),
      },
      agentOverview: {
        ...read,
        input: analyticsWindowInput,
        handler: (ctx) => overview(ctx, true),
      },
      agentProject: {
        ...read,
        input: analyticsProjectInput,
        handler: (ctx) => project(ctx, true),
      },
      agentWorkspace: {
        ...read,
        input: analyticsWorkspaceInput,
        async handler(ctx) {
          await checkAccess(ctx, runtime, true);
          const { days, ...filters } = analyticsWorkspaceInput.parse(ctx.input);
          const result = await managePrivateOutcomes(ctx, runtime, {
            ...filters,
            days: days === 30 ? "30" : "7",
          });
          if (!result.ok) {
            const status =
              result.code === "FORBIDDEN"
                ? 403
                : result.code === "NOT_FOUND"
                  ? 404
                  : result.code === "INVALID"
                    ? 400
                    : 503;
            throw new PluginRouteError(result.code, result.message, status);
          }
          if (!("export" in result) || !result.export)
            throw new PluginRouteError(
              "UNAVAILABLE",
              "The workspace report is unavailable.",
              503,
            );
          const params = new URLSearchParams({
            ...filters,
            days: String(days),
          });
          return {
            ok: true,
            report: result.export,
            url: `${workspaceOutcomesPath}?${params}`,
          };
        },
      },
    },
    mcp: {
      tools: {
        overview: {
          route: "agentOverview",
          input: analyticsWindowInput,
          description:
            "Read project usage and current endpoint findings. Daily values start at from in UTC. Null means missing. Capped and partial arrays hold zero-based offsets. Inspect the project for definitions and eligible comparisons. Use days (7 or 30) or exact inclusive closed UTC from/to. Project metrics have different definitions and cannot be added together.",
        },
        project: {
          route: "agentProject",
          input: analyticsProjectInput,
          description:
            "Read one project’s daily usage, eligible prior-period comparisons, endpoint history, gaps, recent failed checks and observed revision changes. A passed probe only covers the named endpoint. Links lead to the supporting evidence.",
        },
        workspace: {
          route: "agentWorkspace",
          input: analyticsWorkspaceInput,
          description:
            "Read the same private aggregate used in Workspace outcomes. Supply an explicit workspace ID and optionally a stack and app instance. Requires current workspace membership. Defaults to 7 closed UTC days and unclassified traffic.",
        },
      },
    },
  });
}
