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
