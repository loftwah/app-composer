import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { parseRange, rangeResponse } from "../src/lib/byte-range.ts";

test("single ranges cover exact, open and suffix positions", () => {
  assert.equal(parseRange(null, 10), null);
  for (const [header, start, end] of [
    ["bytes=0-0", 0, 0],
    ["bytes=4-", 4, 9],
    ["bytes=-3", 7, 9],
    ["bytes=6-12", 6, 9],
    ["bytes=-19", 0, 9],
  ]) {
    assert.deepEqual(parseRange(header, 10), {
      start,
      end,
      length: end - start + 1,
    });
  }
  for (const header of [
    "units=0-2",
    "bytes=-",
    "bytes=-0",
    "bytes=2-1",
    "bytes=10-",
    "bytes=0-1,3-4",
  ])
    assert.equal(parseRange(header, 10), "invalid");
});

const url = "https://example.test/preview";
const modified = "Tue, 01 Dec 2026 00:00:00 GMT";
const headers = {
  "Content-Type": "video/mp4",
  "Content-Length": "10",
  ETag: '"reviewed"',
  "Last-Modified": modified,
};

test("a full static asset becomes a bounded stream with correct validators", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "FixedLengthStream",
  );
  globalThis.FixedLengthStream = class extends TransformStream {
    constructor() {
      super();
    }
  };
  t.after(() => {
    if (previous)
      Object.defineProperty(globalThis, "FixedLengthStream", previous);
    else delete globalThis.FixedLengthStream;
  });
  const read = (range, validator) => {
    const request = new Request(url, {
      headers: {
        Range: range,
        ...(validator ? { "If-Range": validator } : {}),
      },
    });
    return rangeResponse(request, new Response("0123456789", { headers }), 10);
  };
  for (const validator of [undefined, '"reviewed"', modified]) {
    const result = read("bytes=2-5", validator);
    assert.equal(result.status, 206);
    assert.equal(result.headers.get("content-range"), "bytes 2-5/10");
    assert.equal(result.headers.get("content-length"), "4");
    assert.equal(result.headers.get("etag"), '"reviewed"');
    assert.equal(await result.text(), "2345");
  }
  for (const validator of [
    'W/"reviewed"',
    '"other"',
    "Tue, 01 Dec 2026 00:01:00 GMT",
  ]) {
    const result = read("bytes=2-5", validator);
    assert.equal(result.status, 200);
    assert.equal(await result.text(), "0123456789");
  }
  assert.equal(await read("bytes=-3").text(), "789");
  const invalid = read("bytes=10-");
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), "bytes */10");
  assert.equal(invalid.body, null);
  const request = new Request(url, { headers: { Range: "bytes=1-4" } });
  const short = rangeResponse(request, new Response("01", { headers }), 10);
  await assert.rejects(short.text());
  let cancelled = false;
  const chunks = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
    },
    cancel() {
      cancelled = true;
    },
  });
  const part = rangeResponse(request, new Response(chunks, { headers }), 10);
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [2, 1, 2, 1]);
  assert.ok(cancelled);
});

test("the preview Worker seeks through a full Assets response without losing the trial offset", async () => {
  const req = createRequire(import.meta.resolve("wrangler"));
  const { Miniflare, convertV4MiniflareOptions, Response } = req("miniflare");
  const { build } = req("esbuild");
  const out = await build({
    stdin: {
      contents: `import {GET} from './src/pages/benchmarks/media/preview/[...path].ts'
export default {fetch(request) {return GET({request,params:{path:new URL(request.url).pathname.slice(1)}})}}`,
      resolveDir: fileURLToPath(new URL("..", import.meta.url)),
    },
    write: false,
    bundle: true,
    platform: "neutral",
    format: "esm",
    external: ["cloudflare:workers"],
  });
  const size = 2658207,
    id = "animate-a-still-v1-d20cbf5";
  const data = Uint8Array.from({ length: size }, (_, i) => i % 251);
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      host: "127.0.0.1",
      port: 0,
      script: out.outputFiles[0].text,
      modules: true,
      compatibilityDate: "2026-11-10",
      serviceBindings: {
        ASSETS: async (r) => {
          const p = new URL(r.url).pathname;
          assert.equal(p, "/benchmarks/media/animate-a-still/p01/a/clip.mp4");
          return new Response(r.method === "HEAD" ? null : data, {
            headers: {
              "Content-Type": "video/mp4",
              "Content-Length": String(size),
              ETag: '"current"',
            },
          });
        },
      },
    }),
  );
  try {
    for (const [range, validator, status, lo, hi, method = "GET"] of [
      ["bytes=0-99", null, 206, 0, 100],
      ["bytes=2000001-2000100", '"current"', 206, 2000001, 2000101],
      ["bytes=-32", null, 206, size - 32, size],
      ["bytes=0-1", '"old"', 200, 0, size],
      ["bytes=1-", 'W/"current"', 200, 0, size],
      ["bytes=" + size + "-", null, 416, 0, 0],
      ["bytes=0-1", null, 200, 0, 0, "HEAD"],
    ]) {
      const res = await mf.dispatchFetch(
        "https://example.test/" + id + "/p01/a/clip.mp4",
        {
          method,
          headers: {
            Range: range,
            ...(validator ? { "If-Range": validator } : {}),
          },
        },
      );
      const body = new Uint8Array(await res.arrayBuffer());
      assert.equal(res.status, status);
      assert.equal(body.length, hi - lo);
      assert.ok(body.every((v, i) => v === data[lo + i]));
      if (status === 206) {
        assert.equal(res.headers.get("content-length"), String(hi - lo));
        assert.equal(
          res.headers.get("content-range"),
          "bytes " + lo + "-" + (hi - 1) + "/" + size,
        );
      }
    }
  } finally {
    await mf.dispose();
  }
});
