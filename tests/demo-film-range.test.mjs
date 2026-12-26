import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { publicFilmAsset } from "../src/lib/public-film-assets.ts";

const origin = "https://composer.loftwah.com";
const config = JSON.parse(
  await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
);

test("reviewed demos use their committed bytes and digest for range requests", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "FixedLengthStream",
  );
  Object.defineProperty(globalThis, "FixedLengthStream", {
    configurable: true,
    value: class extends TransformStream {
      constructor() {
        super();
      }
    },
  });
  t.after(() => {
    if (previous)
      Object.defineProperty(globalThis, "FixedLengthStream", previous);
    else delete globalThis.FixedLengthStream;
  });

  for (const name of [
    "after-hours-audio-trim",
    "after-hours-audio-trim-phone",
    "fighter-after-hours",
    "pippa-clip-workflow",
  ]) {
    const path = "/media-studio/demos/" + name + "-20261115.mp4";
    assert.ok(config.assets.run_worker_first.includes(path), path);
    const bytes = await readFile(new URL("../public" + path, import.meta.url));
    const digest = createHash("sha256").update(bytes).digest("hex");
    const key = origin + path + "?film-sha256=" + digest;
    const assets = {
      async fetch() {
        return new Response(bytes, {
          headers: {
            "content-type": "video/mp4",
            "content-length": String(bytes.length),
          },
        });
      },
    };
    let cached;
    const cache = {
      async put(request, response) {
        assert.equal(request.url, key);
        cached = Buffer.from(await response.arrayBuffer());
      },
      async match(request) {
        assert.equal(request.url, key);
        if (!cached) return;
        if (request.headers.get("range") === "bytes=" + bytes.length + "-")
          return new Response(null, {
            status: 416,
            headers: { "content-range": "bytes */" + cached.length },
          });
        assert.equal(request.headers.get("range"), "bytes=0-1023");
        return new Response(cached.subarray(0, 1024), {
          status: 206,
          headers: {
            "content-type": "video/mp4",
            "content-range": "bytes 0-1023/" + cached.length,
            "content-length": "1024",
          },
        });
      },
    };
    const seek = (range) =>
      publicFilmAsset(
        new Request(origin + path, { headers: { range } }),
        assets,
        { open: async () => cache },
      );
    const response = await seek("bytes=0-1023");
    assert.equal(response.status, 206, path);
    assert.equal(response.headers.get("content-type"), "video/mp4");
    assert.equal(
      response.headers.get("content-range"),
      "bytes 0-1023/" + bytes.length,
    );
    assert.deepEqual(
      Buffer.from(await response.arrayBuffer()),
      bytes.subarray(0, 1024),
    );
    const invalid = await seek("bytes=" + bytes.length + "-");
    assert.equal(invalid.status, 416, path);
    assert.equal(
      invalid.headers.get("content-range"),
      "bytes */" + bytes.length,
    );
  }
});

test("an unlisted film bypasses the range handler", async () => {
  assert.equal(
    await publicFilmAsset(new Request(origin + "/not-public.mp4"), {}, {}),
    null,
  );
});
