import type { D1Database, RateLimit } from "@cloudflare/workers-types";
import { z } from "zod";
import { isCreatorRole } from "./creator-access.ts";
import {
  publicationBoard,
  publicBoardPath,
  type BoardDesk,
  type OwnerSlot,
} from "./top-nine-publication.ts";

const workspace = z.string().regex(/^[a-z0-9-]{6,64}$/);
const selection = {
  workspace,
  review: z.string().regex(/^[0-9a-f]{64}$/),
  actor: z.string().min(1).max(128),
  expected: z.number().int().min(0).max(2147483646),
  confirm: z.literal(true),
};
const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...selection,
    action: z.literal("publish"),
    board: publicationBoard,
  }),
  z.strictObject({ ...selection, action: z.literal("unlist") }),
  z.strictObject({ ...selection, action: z.literal("delete") }),
]);
type Context = {
  user?: { id: string; role: number; disabled?: boolean };
  input?: unknown;
  request: Request;
};
type Runtime = {
  DB?: D1Database;
  PUBLIC_ORIGIN?: unknown;
  USAGE_LIMIT?: RateLimit;
};
type Row = {
  revision: number;
  state: OwnerSlot["state"];
  public_key: string | null;
  board_json: string | null;
  previous_json: string | null;
  changed_at: string;
  last_command: string;
};

// Rechecked in the mutation itself. Never create a workspace or trust a
// workspace/actor supplied by the browser as proof of ownership.
const owners = `SELECT m.workspace_id,m.user_id,m.created_at FROM creator_members m
 JOIN users u ON u.id=m.user_id
 WHERE u.disabled=0 AND u.role IN (20,30,40,50) AND m.role='owner'
 AND NOT EXISTS (SELECT 1 FROM creator_platform_profiles p WHERE p.workspace_id=m.workspace_id)`;
const owned =
  "EXISTS (" +
  owners +
  " AND m.workspace_id=? AND m.user_id=? AND m.created_at=?)";
export class PublicationError extends Error {
  readonly status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}
const denied = () =>
  new PublicationError(
    "Open Top Nine as the owner of an active creator workspace.",
  );
const conflict = () =>
  new PublicationError(
    "This slot changed. Reload the review before trying again.",
    409,
  );
function parseBoard(json: string | null) {
  if (!json) return null;
  try {
    return publicationBoard.parse(JSON.parse(json));
  } catch {
    return null;
  }
}
function view(row: Row | null): OwnerSlot {
  const board = parseBoard(row?.board_json ?? null),
    previous = parseBoard(row?.previous_json ?? null);
  return {
    unreadable: Boolean(
      (row?.board_json != null && !board) ||
      (row?.previous_json != null && !previous),
    ),
    revision: row?.revision ?? 0,
    state: row?.state ?? "empty",
    publicPath: row?.public_key
      ? publicBoardPath(row.public_key, row.revision)
      : null,
    board,
    previous,
    changed: row?.changed_at ?? null,
  };
}
async function digest(data: unknown) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function boardDesk(
  ctx: Context,
  runtime: Runtime,
): Promise<BoardDesk> {
  const { user, request } = ctx;
  const origin = runtime.PUBLIC_ORIGIN,
    db = runtime.DB;
  if (
    !user?.id ||
    user.disabled ||
    !isCreatorRole(user.role) ||
    request.headers.has("authorization") ||
    !db ||
    typeof origin !== "string" ||
    new URL(request.url).origin !== origin ||
    (request.headers.has("Origin") && request.headers.get("Origin") !== origin)
  )
    throw denied();
  const writing = request.method === "POST";
  if (!writing && request.method !== "GET") throw denied();
  if (
    writing &&
    (request.headers.get("Origin") !== origin ||
      request.headers.get("X-EmDash-Request") !== "1" ||
      !/^application\/json(?:;|$)/i.test(
        request.headers.get("Content-Type") ?? "",
      ))
  )
    throw denied();
  const actor = user.id;
  if (
    writing &&
    runtime.USAGE_LIMIT &&
    !(
      await runtime.USAGE_LIMIT.limit({
        key:
          (["unlist", "delete"].includes(
            (ctx.input as { action?: string })?.action ?? "",
          )
            ? "top-nine-withdraw:"
            : "top-nine-write:") + actor,
      })
    ).success
  )
    throw new PublicationError(
      "Too many changes. Wait a moment and try again.",
      429,
    );
  const write = writing ? command.safeParse(ctx.input) : null;
  if (write && !write.success)
    throw new PublicationError(
      "Review the title, nine items, public pages and confirmation.",
      400,
    );
  const data = write?.data;
  if (data && actor !== data.actor) throw denied();
  const selection = new URL(request.url).searchParams.getAll("workspace");
  if (selection.length > 1 || (writing && selection.length)) throw denied();
  const selected = data?.workspace ?? selection[0] ?? null;
  const memberships = (
    await db
      .prepare(
        `SELECT w.id,w.name,o.created_at FROM creator_workspaces w JOIN (${owners}) o ON w.id=o.workspace_id WHERE o.user_id=? ORDER BY w.name,w.id LIMIT 100`,
      )
      .bind(actor)
      .all<{ id: string; name: string; created_at: string }>()
  ).results;
  const workspaces = memberships.map(({ id, name }) => ({ id, name }));
  if (selected === null)
    return { actor, workspaces, workspace: null, slot: null, review: null };
  if (
    !workspace.safeParse(selected).success ||
    !workspaces.some((item) => item.id === selected)
  )
    throw denied();
  const joined = memberships.find((m) => m.id === selected)!.created_at;
  const review = await digest([actor, selected, joined]);
  if (data && data.review !== review) throw denied();
  const read = () =>
    db
      .prepare(
        `SELECT * FROM creator_top_nine WHERE workspace_id=? AND user_id=? AND ${owned}`,
      )
      .bind(selected, actor, selected, actor, joined)
      .first<Row>();
  let row = await read();
  if (data) {
    const stamp = await digest(data);
    if (row?.last_command !== stamp) {
      if ((row?.revision ?? 0) !== data.expected) throw conflict();
      const publish = data.action === "publish",
        deleted = data.action === "delete";
      if (
        !publish &&
        (!row ||
          row.state === "deleted" ||
          (!deleted && row.state !== "published"))
      )
        throw conflict();
      const state = publish ? "published" : deleted ? "deleted" : "unlisted";
      const key = publish ? crypto.randomUUID() : null;
      const board =
        data.action === "publish"
          ? JSON.stringify(data.board)
          : deleted
            ? null
            : row!.board_json;
      const previous = deleted
        ? null
        : publish && row?.board_json !== board
          ? (row?.board_json ?? null)
          : (row?.previous_json ?? null);
      const fields = [
        state,
        key,
        board,
        previous,
        new Date().toISOString(),
        stamp,
      ];
      if (row) {
        await db
          .prepare(
            `UPDATE creator_top_nine SET state=?,public_key=?,board_json=?,previous_json=?,changed_at=?,last_command=?,revision=revision+1
 WHERE workspace_id=? AND user_id=? AND revision=? AND ${owned}`,
          )
          .bind(
            ...fields,
            selected,
            actor,
            data.expected,
            selected,
            actor,
            joined,
          )
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO creator_top_nine (workspace_id,user_id,revision,state,public_key,board_json,previous_json,changed_at,last_command)
 SELECT ?,?,1,?,?,?,?,?,? WHERE ${owned} ON CONFLICT(workspace_id,user_id) DO NOTHING`,
          )
          .bind(selected, actor, ...fields, selected, actor, joined)
          .run();
      }
      row = await read();
      if (row?.last_command !== stamp || row.revision !== data.expected + 1)
        throw conflict();
    }
  }
  return { actor, workspaces, workspace: selected, slot: view(row), review };
}

export async function publicBoard(
  db: D1Database,
  key: string,
  revision: string,
) {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      key,
    ) ||
    !/^[1-9][0-9]{0,9}$/.test(revision)
  )
    return null;
  const row = await db
    .prepare(
      `SELECT b.board_json FROM creator_top_nine b JOIN (${owners}) o ON o.workspace_id=b.workspace_id AND o.user_id=b.user_id
 WHERE b.public_key=? AND b.revision=? AND b.state='published'`,
    )
    .bind(key, Number(revision))
    .first<{ board_json: string }>();
  return parseBoard(row?.board_json ?? null);
}
