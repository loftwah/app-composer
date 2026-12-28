import type { D1Database, RateLimit } from "@cloudflare/workers-types";
import { z } from "zod";
import { isCreatorRole } from "./creator-access.ts";
import {
  active,
  blank,
  contribute,
  digest,
  Invalid,
  moderate,
  ownerView,
  publicView,
  roomPattern,
} from "../miniapps/questions/public/model.mjs";

export const standalone = "https://app-composer-questions.loftwah.workers.dev";
const composer = "https://composer.loftwah.com";
type Runtime = {
  DB?: D1Database;
  PUBLIC_ORIGIN?: unknown;
  USAGE_LIMIT?: RateLimit;
};
type Context = {
  user?: { id: string; role: number; disabled?: boolean };
  request: Request;
  input?: unknown;
};
type Row = {
  workspace_id: string;
  user_id: string;
  public_key: string;
  revision: number;
  state: string;
};
const workspaceID = z.string().regex(/^[a-z0-9-]{6,64}$/);
const writeInput = z.strictObject({
  workspace: workspaceID,
  actor: z.string().min(1).max(128),
  review: z.string().regex(/^[a-f0-9]{64}$/),
  expected: z.number().int().nonnegative(),
  confirm: z.literal(true),
  command: z.record(z.string(), z.unknown()),
});
const owners = `SELECT m.workspace_id,m.user_id,m.created_at FROM creator_members m
 JOIN users u ON u.id=m.user_id WHERE m.role='owner' AND u.disabled=0 AND u.role IN (20,30,40,50)
 AND NOT EXISTS (SELECT 1 FROM creator_platform_profiles p WHERE p.workspace_id=m.workspace_id)`;
const eligible = `EXISTS (${owners} AND m.workspace_id=creator_questions.workspace_id AND m.user_id=creator_questions.user_id)`;
function forbidden(): never {
  throw new Invalid("Open Questions as an active workspace owner.", 403);
}
function conflict(): never {
  throw new Invalid(
    "The queue changed. Refresh and review the latest version.",
    409,
  );
}
function expiry(state: ReturnType<typeof blank>) {
  let next = Infinity;
  for (const item of state.items as { stage: string; changed: number }[])
    if (item.stage !== "published")
      next = Math.min(next, item.changed + 30 * 86400000 + 1);
  return Number.isFinite(next) ? next : null;
}
export async function questionsDesk(ctx: Context, runtime: Runtime) {
  const { request, user } = ctx;
  const db = runtime.DB,
    origin = runtime.PUBLIC_ORIGIN;
  const url = new URL(request.url),
    writing = request.method === "POST";
  if (
    !db ||
    !user?.id ||
    !isCreatorRole(user.role) ||
    user.disabled ||
    url.origin !== origin ||
    request.headers.has("Authorization") ||
    (request.headers.has("Origin") &&
      request.headers.get("Origin") !== origin) ||
    (writing
      ? request.headers.get("Origin") !== origin ||
        request.headers.get("X-EmDash-Request") !== "1" ||
        !/^application\/json(?:;|$)/i.test(
          request.headers.get("Content-Type") ?? "",
        ) ||
        url.search
      : request.method !== "GET")
  )
    forbidden();
  const actor = user.id;
  const command = writing ? writeInput.safeParse(ctx.input) : null;
  if (command && !command.success)
    throw new Invalid("Check the workspace, question and revision.");
  const data = command?.data;
  if (data && actor !== data.actor) forbidden();
  const query = url.searchParams;
  if (query.size > 1 || (query.size && !query.has("workspace"))) forbidden();
  const id = data?.workspace ?? query.get("workspace");
  const membership = (
    await db
      .prepare(
        `SELECT w.id,w.name,o.created_at FROM creator_workspaces w JOIN (${owners}) o ON o.workspace_id=w.id WHERE o.user_id=? ORDER BY w.name,w.id LIMIT 100`,
      )
      .bind(actor)
      .all<{ id: string; name: string; created_at: string }>()
  ).results;
  const workspaces = membership.map(({ id, name }) => ({ id, name }));
  if (id === null) return { actor, workspaces, workspace: null };
  const current = membership.find((item) => item.id === id);
  if (!current || !workspaceID.safeParse(id).success) forbidden();
  const review = await digest(JSON.stringify([actor, id, current.created_at]));
  if (data && review !== data.review) forbidden();
  const own = `EXISTS (${owners} AND m.workspace_id=? AND m.user_id=? AND m.created_at=?)`;
  const params = [id, actor, current.created_at];
  const read = () =>
    db
      .prepare(
        `SELECT * FROM creator_questions WHERE workspace_id=? AND user_id=? AND ${own}`,
      )
      .bind(id, actor, ...params)
      .first<Row>();
  let row = await read();
  if (data) {
    if (
      runtime.USAGE_LIMIT &&
      !(await runtime.USAGE_LIMIT.limit({ key: "questions:owner:" + actor }))
        .success
    )
      throw new Invalid("Wait a minute before changing this room again.", 429);
    if ((row?.revision ?? 0) !== data.expected) conflict();
    const next = moderate(row ? JSON.parse(row.state) : blank(), data.command);
    const values = [JSON.stringify(next), expiry(next)];
    const result = row
      ? await db
          .prepare(
            `UPDATE creator_questions SET state=?,expires_at=?,revision=revision+1 WHERE workspace_id=? AND user_id=? AND revision=? AND ${own}`,
          )
          .bind(...values, id, actor, data.expected, ...params)
          .run()
      : await db
          .prepare(
            `INSERT INTO creator_questions(workspace_id,user_id,public_key,revision,state,expires_at) SELECT ?,?,?,1,?,? WHERE ${own} ON CONFLICT(workspace_id,user_id) DO NOTHING`,
          )
          .bind(id, actor, crypto.randomUUID(), ...values, ...params)
          .run();
    if (!result.meta.changes) conflict();
    row = await read();
    if (!row || row.revision !== data.expected + 1) conflict();
  }
  return {
    actor,
    workspaces,
    workspace: id,
    review,
    key: row?.public_key ?? null,
    room: ownerView(row ? JSON.parse(row.state) : blank()),
  };
}

async function limitedJson(request: Request) {
  if (!request.body) throw new Invalid("A question is required.");
  const reader = request.body.getReader();
  const bytes = new Uint8Array(4096);
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (size + next.value.length > bytes.length)
        throw new Invalid("Use a shorter question.", 413);
      bytes.set(next.value, size);
      size += next.value.length;
    }
    return JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  } catch (e) {
    if (e instanceof Invalid) throw e;
    throw new Invalid("Send a valid Questions request.");
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export async function questionsApi(
  request: Request,
  runtime: Runtime,
  key: string,
) {
  const headers = new Headers({
    "Cache-Control": "private, no-store, no-transform",
    "CDN-Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, noarchive",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin",
  });
  const fail = (status = 404, message = "This room is unavailable.") =>
    Response.json({ error: message }, { status, headers });
  try {
    const url = new URL(request.url),
      db = runtime.DB;
    const origin = request.headers.get("Origin");
    const site = runtime.PUBLIC_ORIGIN;
    if (
      !db ||
      typeof site !== "string" ||
      url.origin !== site ||
      url.search ||
      !roomPattern.test(key) ||
      url.pathname !== "/api/questions/" + key
    )
      return fail();
    const allowed =
      origin === site || (site === composer && origin === standalone);
    if ((origin && !allowed) || request.headers.has("authorization"))
      return fail(403);
    if (origin && allowed) headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS") {
      if (!allowed) return fail(403);
      headers.set("Access-Control-Allow-Methods", "GET, POST");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      return new Response(null, { status: 204, headers });
    }
    const write = request.method === "POST";
    if (!write && request.method !== "GET") return fail(405);
    if (
      write &&
      (!allowed ||
        !/^application\/json(?:;|$)/i.test(
          request.headers.get("content-type") ?? "",
        ))
    )
      return fail(403);
    if (site === composer && !runtime.USAGE_LIMIT) return fail(503);
    if (runtime.USAGE_LIMIT) {
      const client = await digest(
        (request.headers.get("CF-Connecting-IP") ?? "unknown") +
          new Date().toISOString().slice(0, 10),
      );
      if (
        !(
          await runtime.USAGE_LIMIT.limit({
            key: "questions:" + (write ? "write" : "read") + ":" + client,
          })
        ).success
      )
        return fail(429, "Too many requests. Try again in a minute.");
    }
    const input = write ? await limitedJson(request) : null;
    const row = await db
      .prepare(
        `SELECT * FROM creator_questions WHERE public_key=? AND ${eligible}`,
      )
      .bind(key)
      .first<Row>();
    if (!row) return fail();
    const room = JSON.parse(row.state);
    if (!write)
      return Response.json(publicView(room, key, site + "/questions"), {
        headers,
      });
    const { room: next, reply } = await contribute(room, input);
    if (next !== room) {
      const result = await db
        .prepare(
          `UPDATE creator_questions SET state=?,expires_at=?,revision=revision+1 WHERE public_key=? AND revision=? AND ${eligible}`,
        )
        .bind(JSON.stringify(next), expiry(next), key, row.revision)
        .run();
      if (!result.meta.changes) conflict();
    }
    return Response.json(reply, { headers });
  } catch (e) {
    return e instanceof Invalid
      ? fail(e.status, e.message)
      : fail(503, "Questions is temporarily unavailable.");
  }
}

export async function purgeQuestions(db: D1Database, now = Date.now()) {
  const due = await db
    .prepare(
      "SELECT * FROM creator_questions WHERE expires_at<=? ORDER BY expires_at LIMIT 20",
    )
    .bind(now)
    .all<Row>();
  for (const row of due.results) {
    let next;
    try {
      next = active(JSON.parse(row.state), now);
    } catch {
      console.error("Skipped unreadable Questions data during retention.");
      continue;
    }
    next.revision++;
    await db
      .prepare(
        "UPDATE creator_questions SET state=?,expires_at=?,revision=revision+1 WHERE public_key=? AND revision=?",
      )
      .bind(JSON.stringify(next), expiry(next), row.public_key, row.revision)
      .run();
  }
}
