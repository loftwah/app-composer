import type { R2Bucket } from "@cloudflare/workers-types";
import { downloads, slices, pipeSegments } from "./share-tv-files.ts";

const types: Record<string, string> = {
  zip: "application/zip",
  mp4: "video/mp4",
  webm: "video/webm",
  wav: "audio/wav",
  vtt: "text/vtt",
  txt: "text/plain; charset=utf-8",
  srt: "application/x-subrip",
};

// Opaque validators for the registered December 29 release. Check the pack
// against the release manifest before changing its validator. Never learn a
// replacement from a request or reuse one validator for a combined ZIP.
const validators: Readonly<Record<string, string>> = {
  "share/loftwah-shorts-v1/Chance-of-Barry.mp4":
    "0503f94763bbda178377a87e274f0dda",
  "share/loftwah-shorts-v1/Loftwah-Shorts.zip":
    "61c71c635e17f057fa46b0b83d7d77ab",
  "share/loftwah-shorts-v1/The-Wash-Cycle.mp4":
    "19551566a91ac1dedc63919b50b8f975",
  "share/loftwah-tv/After-Dark-21e62fdd0b70.zip":
    "5f54e1eb8f157ffe39a229abf25fb875",
  "share/loftwah-tv/Beats-daef69c32f99.zip": "0da040667dda30c80da69bd1fa26b8a5",
  "share/loftwah-tv/Games-40cb4abb5417.zip": "ee34d67d2883feaba3a0e9a21d61860e",
  "share/loftwah-tv/Midnight-44b8d1934f02.zip":
    "13d1bf47bc250f8e97a493f7ab9ce0f5",
  "share/loftwah-tv/Music-videos-f44602cedb8a.zip":
    "14a0c219c217af2ef50faa4155ffbfee-63",
  "share/loftwah-tv/Radio-55774b0f64b0.zip": "7b3b7c4dd6bb5a3e8709a6cfdb6a3491",
  "share/loftwah-tv/Reactions-1c91f94b5c4f.zip":
    "64a223558e80f889f4e8d1a8d1b69948",
  "share/loftwah-tv/Vertical-f15728869a50.zip":
    "ee65903559c77ae9ac54346b589739ae",
};

export async function shareDownload(
  bucket: R2Bucket,
  name: string,
  request: Request,
) {
  const url = new URL(request.url);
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

  const chunks = slices(parts, start, end);
  const status = range ? 206 : 200;
  headers.set("Content-Length", String(length));
  if (request.method === "HEAD") {
    for (const chunk of chunks) {
      if (!chunk.key) continue;
      const object = await bucket.head(chunk.key);
      if (
        object?.size !== chunk.size ||
        !validators[chunk.key] ||
        object.etag !== validators[chunk.key]
      )
        return new Response(null, { status: 503 });
    }
    return new Response(null, { headers, status });
  }
  async function read(chunk: (typeof chunks)[number]) {
    const expected = validators[chunk.key];
    if (!expected) throw Error("Unregistered media");
    const object = await bucket.get(chunk.key, {
      onlyIf: { etagMatches: expected },
      range: { offset: chunk.offset, length: chunk.length },
    });
    if (
      object?.size !== chunk.size ||
      object.etag !== expected ||
      !("body" in object)
    )
      throw Error("Missing media");
    const stream: unknown = object.body;
    if (!(stream instanceof ReadableStream))
      throw Error("Missing media stream");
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
}
