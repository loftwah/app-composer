import { env } from "cloudflare:workers";
import { projectAnalyticsPlugin } from "./project-analytics.ts";

export function createPlugin(options: { adminEntry: string }) {
  return projectAnalyticsPlugin(options.adminEntry, env);
}
