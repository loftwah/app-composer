import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import type { R2Bucket } from "@cloudflare/workers-types";
import {
  downloads,
  slices,
  pipeSegments,
} from "../../../lib/share-tv-files.ts";

const types: Record<string, string> = {
  zip: "application/zip",
  mp4: "video/mp4",
  webm: "video/webm",
  wav: "audio/wav",
  vtt: "text/vtt",
  txt: "text/plain; charset=utf-8",
  srt: "application/x-subrip",
};

export const GET: APIRoute = async ({ params, request, url }) => {
  const name = params.name ?? "";
  const parts = downloads.get(name);
  if (!parts) return new Response(null, { status: 404 });
  const size = parts.reduce((sum, p) => sum + p.length, 0);
  const ext = name.split(".").pop()!;
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": types[ext]!,
    "Cache-Control": "public, max-age=3600",
    "X-Robots-Tag": "noindex",
  });
  if (ext === "zip" || url.searchParams.has("download"))
    headers.set("Content-Disposition", `attachment; filename="${name}"`);
  let start = 0,
    end = size - 1;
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
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  }
  const length = end - start + 1;
  const bucket = (env as unknown as { MEDIA: R2Bucket }).MEDIA;
  const chunks = slices(parts, start, end);
  const status = range ? 206 : 200;
  headers.set("Content-Length", String(length));
  if (request.method === "HEAD") {
    for (const chunk of chunks)
      if (chunk.key && (await bucket.head(chunk.key))?.size !== chunk.size)
        return new Response(null, { status: 503 });
    return new Response(null, { headers, status });
  }
  async function read(chunk: (typeof chunks)[number]) {
    const object = await bucket.get(chunk.key, {
      range: { offset: chunk.offset, length: chunk.length },
    });
    if (object?.size !== chunk.size || !("body" in object))
      throw Error("Missing media");
    const stream: unknown = object.body;
    if (!(stream instanceof ReadableStream)) throw Error("Missing media stream");
    return stream;
  }
  if (chunks.length === 1 && chunks[0]!.key) {
    try {
      return new Response(await read(chunks[0]!), { headers, status });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  const NativeStream = (
    globalThis as unknown as {
      FixedLengthStream: new (size: number) => {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
      };
    }
  ).FixedLengthStream;
  const stream = new NativeStream(length);
  // An upstream failure aborts the response instead of returning a short ZIP.
  void pipeSegments(chunks, read, stream.writable).catch(() => {});
  return new Response(stream.readable, { headers, status });
};
export const HEAD = GET;
