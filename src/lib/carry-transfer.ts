import type { RouteContext } from "emdash";
import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { carryFile, transferLimit } from "./carry-file.ts";
const origin = "https://composer.loftwah.com";
const base = {
  workspace: z.string().regex(/^[a-z0-9-]{6,64}$/),
  access: z.number().int().positive(),
};
const expected = z.string().min(1).max(128);
const scope = z.string().regex(/^[a-f0-9]{64}$/);
type Copy = { file: string | null; version: string; retired: string | null };
const commands = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("inspect") }).strict(),
  z
    .object({ ...base, action: z.literal("download"), scope, expected })
    .strict(),
  z
    .object({
      ...base,
      scope,
      action: z.literal("reset"),
      expected,
      confirm: z.literal(true),
    })
    .strict(),
  z
    .object({
      ...base,
      scope,
      action: z.literal("save"),
      expected: expected.nullable(),
      file: z.string().max(transferLimit),
    })
    .strict(),
]);
export async function carryTransfer(
  ctx: RouteContext,
  runtime: { DB?: D1Database; PUBLIC_ORIGIN?: unknown },
) {
  const denied = { ok: false, code: "access" } as const,
    conflict = { ok: false, code: "changed" } as const;
  const unavailable = { ok: false, code: "unknown" } as const,
    invalid = { ok: false, code: "file" } as const;
  try {
    const { request, user } = ctx,
      { DB: db } = runtime;
    const h = request.headers;
    if (
      !db ||
      runtime.PUBLIC_ORIGIN !== origin ||
      new URL(request.url).origin !== origin ||
      request.method !== "POST" ||
      h.get("origin") !== origin ||
      h.has("authorization") ||
      h.get("X-EmDash-Request") !== "1" ||
      !/^application\/json(?:;|$)/i.test(h.get("content-type") ?? "") ||
      user?.role !== 50 ||
      !user.id
    )
      return denied;
    const input = commands.safeParse(ctx.input);
    if (!input.success) return invalid;
    const cmd = input.data;
    const check = `SELECT 1 FROM creator_members m JOIN users u ON m.user_id=u.id JOIN creator_workspaces w ON w.id=m.workspace_id
 WHERE m.workspace_id=? AND w.access_revision=? AND m.user_id=? AND m.role='owner' AND u.role=50 AND u.disabled=0`;
    const args = [cmd.workspace, cmd.access, user.id];
    const authorized = () =>
      db
        .prepare(check)
        .bind(...args)
        .first();
    if (!(await authorized())) return denied;
    const key = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify([user.id, cmd.workspace])),
        ),
      ),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    if (cmd.action !== "inspect" && cmd.scope !== key) return denied;
    const load = () =>
      db
        .prepare(
          `SELECT file,version,retired FROM composer_carry_transfers WHERE workspace_id=? AND user_id=? AND EXISTS(${check})`,
        )
        .bind(cmd.workspace, user.id, ...args)
        .first<Copy>();
    let row = await load();
    const previous = row;
    const current = carryFile(previous?.file);
    if (row && previous?.file !== null && !current) return unavailable;
    if (cmd.action !== "inspect" && cmd.expected !== (row?.version ?? null))
      return conflict;
    if (cmd.action === "download" && !current) return conflict;
    if (cmd.action === "save" || cmd.action === "reset") {
      const file = cmd.action === "save" ? cmd.file : null;
      if (file === null) {
        if (!current) return conflict;
      } else {
        const next = carryFile(file);
        if (!next) return invalid;
        if (
          current
            ? next.slot !== current.slot ||
              next.revision !== current.revision + 1
            : next.revision !== 1 ||
              (previous?.file === null && next.slot === previous.retired)
        )
          return conflict;
      }
      // Membership and the head of this file must still match at the write.
      const version = crypto.randomUUID();
      const values = [
        version,
        file,
        file === null ? current!.slot : null,
        cmd.workspace,
        user.id,
      ];
      const statement = row
        ? db
            .prepare(
              `UPDATE composer_carry_transfers SET version=?,file=?,retired=? WHERE workspace_id=? AND user_id=? AND version=? AND EXISTS(${check})`,
            )
            .bind(...values, row.version, ...args)
        : db
            .prepare(
              `INSERT INTO composer_carry_transfers (version,file,retired,workspace_id,user_id)
 SELECT ?,?,?,?,? WHERE EXISTS(${check}) ON CONFLICT(workspace_id,user_id) DO NOTHING`,
            )
            .bind(...values, ...args);
      const result = await statement.run();
      if (result.meta.changes !== 1) return conflict;
      row = await load();
      if (!row || row.version !== version || row.file !== file) return conflict;
    }
    const file = row?.file ?? null;
    const info = carryFile(file);
    if ((file !== null && !info) || !(await authorized())) return denied;
    return {
      ok: true,
      scope: key,
      retired: row?.retired ?? null,
      version: row?.version ?? null,
      info,
      ...(cmd.action === "download" ? { file } : {}),
    };
  } catch {
    return unavailable;
  }
}
