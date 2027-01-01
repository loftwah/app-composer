import { parseRange } from "../../../lib/byte-range.ts";
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { appComposerTourMedia } from "../../../lib/app-composer-tour.mjs";
import { files } from "../../../lib/watch-files.ts";
export { watchReleasePaths, watchMediaPaths } from "../../../lib/watch-files.ts";

type StoredMetadata = { size: number; httpEtag: string };
type StoredObject = StoredMetadata & { body: ReadableStream | null };
type Bucket = {
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<StoredObject | null>;
  head(key: string): Promise<StoredMetadata | null>;
};

const tourAttachmentNames = new Map([
  [appComposerTourMedia.film.publicName, "app-composer-platform-tour.mp4"],
  [appComposerTourMedia.captioned.publicName, "app-composer-platform-tour-captioned.mp4"],
]);

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/** Range-capable film delivery from the app's own bucket, so HTML video can
 * seek. The response is a real 206 with Content-Range; a whole-file 200 is only
 * used when the request has no Range. */
const watch: APIRoute = async ({ params, request }) => {
  const name = String(params.name ?? "");
  if (!Object.hasOwn(files, name)) return notFound();
  const file = files[name];
  const bucket = (env as unknown as { MEDIA?: Bucket }).MEDIA;
  if (!bucket) return new Response("Media storage is unavailable", { status: 503 });
  const head = await bucket.head(file.key);
  if (!head) return notFound();
  const range = parseRange(request.headers.get("range"), head.size);
  if (range === "invalid")
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${head.size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      },
    });
  const object = request.method === "HEAD" ? { size: head.size, httpEtag: head.httpEtag, body: null } : await bucket.get(
    file.key,
    range ? { range: { offset: range.start, length: range.length } } : undefined,
  );
  if (!object) return notFound();
  const headers = new Headers();
  headers.set("Content-Type", file.type);
  const attachment = tourAttachmentNames.get(name);
  if (attachment && new URL(request.url).searchParams.get("download") === "1") {
    headers.set("Content-Disposition", `attachment; filename="${attachment}"`);
  }
  headers.set("Cache-Control", file.type.startsWith("video/") ? "public, max-age=86400" : "public, max-age=3600");
  headers.set("Content-Length", String(range ? range.length : object.size));
  headers.set("Accept-Ranges", "bytes");
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${head.size}`);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("etag", object.httpEtag);
  const { body } = object;
  return new Response(body, { status: range ? 206 : 200, headers });
};

export const GET = watch;
export const HEAD = watch;
