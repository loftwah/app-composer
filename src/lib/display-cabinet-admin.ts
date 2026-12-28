import type { D1Database } from "@cloudflare/workers-types";
import { PluginRouteError } from "emdash";
import {
  cabinet,
  cabinetState,
  cabinetSources,
  updatePlacement,
  change,
} from "./display-cabinet.ts";
type Context = {
  user?: { id?: string; role: number; disabled?: boolean };
  request: Request;
  input?: unknown;
};
function denied(): never {
  throw new PluginRouteError(
    "FORBIDDEN",
    "Open this collection as an installation administrator.",
    403,
  );
}
function stale(): never {
  throw new PluginRouteError(
    "STALE",
    "The collection, source or your access changed. Reload to check the saved version.",
    409,
  );
}
const admin =
  "EXISTS (SELECT 1 FROM users WHERE id=? AND disabled=0 AND role=50)";
export async function manageCabinet(
  { user, request, input }: Context,
  runtime: { DB?: D1Database; PUBLIC_ORIGIN?: unknown },
) {
  const db = runtime.DB;
  if (
    !cabinet.enabled ||
    !db ||
    !user?.id ||
    user.role !== 50 ||
    user.disabled ||
    request.headers.has("Authorization") ||
    new URL(request.url).origin !== runtime.PUBLIC_ORIGIN
  )
    denied();
  const actor = user.id;
  if (
    request.method === "POST" &&
    (request.headers.get("Origin") !== runtime.PUBLIC_ORIGIN ||
      request.headers.get("X-EmDash-Request") !== "1")
  )
    denied();
  if (
    !(await db
      .prepare("SELECT 1 WHERE " + admin)
      .bind(actor)
      .first())
  )
    denied();
  const { rows, revision } = await cabinetState(db);
  const { works, delayed } = await cabinetSources();
  const summary = {
    actor,
    name: cabinet.name,
    path: cabinet.path,
    delayed,
    works: [...works.values()],
  };
  if (request.method === "GET") return { ...summary, rows, revision };
  if (request.method !== "POST") denied();
  const parsed = change.safeParse(input);
  if (
    !parsed.success ||
    parsed.data.actor !== actor ||
    parsed.data.revision !== revision
  )
    stale();
  let next;
  try {
    next = updatePlacement(rows, works, parsed.data);
  } catch {
    stale();
  }
  const statement =
    revision === 0
      ? db.prepare(`INSERT OR IGNORE INTO composer_display_cabinet
 (placements,updated_by,updated_at,installation,revision) SELECT ?,?,?,?,1 WHERE ${admin} RETURNING revision`)
      : db.prepare(`UPDATE composer_display_cabinet SET placements=?,updated_by=?,updated_at=?, revision=revision+1
 WHERE installation=? AND ${admin} AND revision=? RETURNING revision`);
  const result = await statement
    .bind(
      JSON.stringify(next),
      actor,
      new Date().toISOString(),
      cabinet.installation,
      actor,
      ...(revision ? [revision] : []),
    )
    .first();
  if (!result) stale();
  return { ...summary, rows: next, revision: revision + 1 };
}
