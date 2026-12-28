import { z } from "zod";

export const analyticsPluginId = "composer-analytics";
export const analyticsMcpScope = `mcp:tools:${analyticsPluginId}`;
export const analyticsPath = `/_emdash/admin/plugins/${analyticsPluginId}/projects`;
export const workspaceOutcomesPath =
  "/_emdash/admin/plugins/composer-stacks/outcomes";

const day = z.iso.date();
const windowFields = {
  days: z.union([z.literal(7), z.literal(30)]).optional(),
  from: day.optional(),
  to: day.optional(),
};
export const analyticsWindowInput = z.strictObject(windowFields);
export const analyticsProjectInput = z.strictObject({
  ...windowFields,
  project: z.string().regex(/^[a-z0-9-]{1,48}$/),
});
const id = z.string().regex(/^[a-z0-9-]{6,64}$/);
export const analyticsWorkspaceInput = z.strictObject({
  workspace: id,
  stack: id.optional(),
  instance: id.optional(),
  days: z.union([z.literal(7), z.literal(30)]).default(7),
  end: z.enum(["today", "yesterday"]).default("yesterday"),
  traffic: z.enum(["unclassified", "demo", "all"]).default("unclassified"),
});

export const probeStateLabels = {
  passed: "Responding",
  http: "HTTP failure",
  contract: "Unexpected response",
  timeout: "Timed out",
  network: "Connection failed",
} as const;

// A producer may label a total exact even when its daily breakdown is
// incomplete. Match the additive check used by comparePortfolioMetric.
export function dailyCoverage(metric: {
  quality: "exact" | "partial" | "bounded" | "sampled" | "unavailable";
  value: number | null;
  daily: (number | null)[];
  partial: number[];
  capped: number[];
}) {
  if (metric.quality === "unavailable" || metric.value === null)
    return "unavailable";
  if (metric.quality === "bounded") return "bounded";
  if (metric.quality === "sampled") return "sampled";
  if (metric.capped.length) return "capped";
  if (
    metric.quality === "partial" ||
    metric.partial.length ||
    metric.daily.includes(null)
  )
    return "partial";
  const total = metric.daily.reduce<number>(
    (sum, value) => sum + (value ?? 0),
    0,
  );
  return total === metric.value ? "exact" : "mismatch";
}
