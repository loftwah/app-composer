import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
export const prerender = false;
export async function GET({
  locals,
}: {
  locals: { user?: { id: string; role: number } };
}) {
  const db = new DatabaseSync(process.env.EXIT_DATA + "/state.sqlite", {
    readOnly: true,
  });
  try {
    const actor = locals.user;
    const granted =
      actor?.role === 50 &&
      db
        .prepare(
          "SELECT id FROM access WHERE id='operator' AND active=1 AND role='owner' AND subject=?",
        )
        .get(actor.id);
    if (!granted) return new Response(null, { status: 403 });
    return new Response(await readFile(process.env.EXIT_DATA + "/sheet"), {
      headers: {
        "Content-Type": "text/plain",
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    db.close();
  }
}
