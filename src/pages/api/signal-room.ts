import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import build from "../../lib/build.json";
import { readSignalRoom, signalQuery } from "../../lib/signal-room";

export const GET: APIRoute = async ({ url }) => {
  const selection = signalQuery(url.searchParams);
  if (!selection) return Response.json({ error: "Choose a supported project and seven closed UTC days." }, { status: 400 });
  const snapshot = await readSignalRoom(selection, env, build.commit);
  return Response.json(snapshot, {
    status: snapshot.status === "reported" ? 200 : 503,
    headers: { "Cache-Control": snapshot.status === "reported" ? "public, max-age=60" : "no-store" },
  });
};
