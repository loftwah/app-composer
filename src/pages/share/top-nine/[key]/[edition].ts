import type { APIRoute } from "astro";
import type { D1Database, RateLimit } from "@cloudflare/workers-types";
import { env } from "cloudflare:workers";
import { initWasm } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm?module";
import font from "../../../../assets/fonts/SpaceGrotesk.ttf.bin";
import { shareImageReady } from "../../../../lib/share-image-ready.ts";
import { renderInsightCard } from "../../../../lib/insight-card-render.ts";
import { publicBoard } from "../../../../lib/top-nine-store.ts";
import { publicBoardPath } from "../../../../lib/top-nine-publication.ts";
import { readerHtml, readerSvg } from "../../../../lib/top-nine-reader.ts";

export const GET: APIRoute = async ({ request, params, url }) => {
  const { DB, PUBLIC_ORIGIN, USAGE_LIMIT } = env as unknown as {
    DB: D1Database;
    PUBLIC_ORIGIN: string;
    USAGE_LIMIT?: RateLimit;
  };
  const key = params.key ?? "",
    edition = params.edition ?? "";
  const png = edition.endsWith(".png"),
    revision = png ? edition.slice(0, -4) : edition;
  const respond = (
    body: string | Uint8Array<ArrayBuffer> | null,
    status: number,
    type = "text/plain",
  ) =>
    new Response(request.method === "HEAD" ? null : body, {
      status,
      headers: {
        "Content-Type": type,
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Cache-Control": "private, no-store, no-transform",
        "CDN-Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'self'; script-src 'none'; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      },
    });
  const missing = () =>
    png
      ? respond(null, 404)
      : respond(readerHtml(null, "", ""), 404, "text/html; charset=utf-8");
  try {
    if (
      url.origin !== PUBLIC_ORIGIN ||
      url.pathname !==
        publicBoardPath(key, Number(revision)) + (png ? ".png" : "")
    )
      return missing();
    if (
      USAGE_LIMIT &&
      !(
        await USAGE_LIMIT.limit({
          key:
            "top-nine-read:" +
            (request.headers.get("CF-Connecting-IP") ?? "local"),
        })
      ).success
    )
      return respond("Please try again later.", 429);
    const board = await publicBoard(DB, key, revision);
    if (!board) return missing();
    if (!png)
      return respond(
        readerHtml(
          board,
          PUBLIC_ORIGIN + publicBoardPath(key, Number(revision)),
          revision,
        ),
        200,
        "text/html; charset=utf-8",
      );
    if (request.method === "HEAD") return respond(null, 200, "image/png");
    await shareImageReady(() => initWasm(wasm));
    const bytes = renderInsightCard(readerSvg(board), new Uint8Array(font));
    if (!(await publicBoard(DB, key, revision))) return missing();
    return respond(bytes, 200, "image/png");
  } catch {
    return respond("This board is temporarily unavailable.", 503);
  }
};
export const HEAD = GET;
