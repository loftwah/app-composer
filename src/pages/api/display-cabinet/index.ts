import type { D1Database } from "@cloudflare/workers-types";
import { env } from "cloudflare:workers";
import { cabinet, publicCabinet } from "../../../lib/display-cabinet";
export async function GET() {
  const result = await publicCabinet(env.DB as D1Database | undefined);
  return Response.json(result ?? { error: "Collection unavailable" }, {
    status: result ? 200 : cabinet.enabled ? 503 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
