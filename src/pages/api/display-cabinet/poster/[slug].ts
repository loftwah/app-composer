import type { APIRoute } from "astro";
import type { D1Database } from "@cloudflare/workers-types";
import { env } from "cloudflare:workers";
import { poster, publicCabinet } from "../../../../lib/display-cabinet";
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
export const GET: APIRoute = async ({ params }) => {
  const unavailable = () => new Response(null, { status: 404, headers });
  const slug = params.slug ?? "";
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(slug)) return unavailable();
  const view = await publicCabinet(env.DB as D1Database | undefined);
  const film = view?.items.find(
    (i) => i.kind === "film" && i.source === "studio-" + slug,
  );
  if (!film) return unavailable();
  try {
    const r = await fetch(poster(slug), {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(3500),
    });
    const size = Number(r.headers.get("Content-Length"));
    if (
      r.status !== 200 ||
      r.headers.get("etag") !== '"' + film.version.split("-")[1] + '"' ||
      r.headers.get("Content-Type") !== "image/webp" ||
      !(size > 0 && size <= 512000)
    ) {
      await r.body?.cancel();
      return unavailable();
    }
    return new Response(r.body, {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return unavailable();
  }
};
