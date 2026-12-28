import type { D1Database } from "@cloudflare/workers-types";

// The EmDash session identifies the caller. The account must still be
// enabled at its authenticated role when a delayed action runs.
export async function enabledMember(
  db: D1Database,
  user: { id: string; role: number },
) {
  return Boolean(
    await db
      .prepare(
        "SELECT 1 FROM users WHERE id=? AND role=? AND disabled=0 AND role IN (10,20,30,40,50)",
      )
      .bind(user.id, user.role)
      .first(),
  );
}
