import type { D1Database } from "@cloudflare/workers-types";
import { env } from "cloudflare:workers";
import { writingPlugin } from "./writing.ts";

export function createPlugin(options: { adminEntry: string }) {
  return writingPlugin(options, (env as { DB?: D1Database }).DB);
}
