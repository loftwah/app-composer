import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import type { R2Bucket } from "@cloudflare/workers-types";
import { shortFiles } from "../../../lib/share-shorts.ts";

export const GET: APIRoute = async ({ params, request, url }) => {
  const name = params.name ?? "";
  const size = shortFiles.get(name);
  if (!size) return new Response(null, { status: 404 });
  const zip = name.endsWith(".zip");
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": zip ? "application/zip" : "video/mp4",
    "Cache-Control": "public, max-age=3600",
    "X-Robots-Tag": "noindex",
  });
  if (zip || url.searchParams.has("download"))
    headers.set("Content-Disposition", `attachment; filename="${name}"`);
  let start = 0, end = size - 1;
  const range = request.method === "GET" && request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return unsatisfied();
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    if (start > end) return unsatisfied();
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  function unsatisfied() {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  const length = end - start + 1;
  const bucket = (env as unknown as { MEDIA: R2Bucket }).MEDIA;
  const key = "share/loftwah-shorts-v1/" + name;
  const object = request.method === "HEAD" ? await bucket.head(key)
    : await bucket.get(key, { range: { offset: start, length } });
  if (object?.size !== size) return new Response(null, { status: 503 });
  headers.set("Content-Length", String(length));
  return new Response("body" in object ? object.body as ReadableStream : null,
    { headers, status: range ? 206 : 200 });
};
export const HEAD = GET;
