import test from "node:test";
import assert from "node:assert/strict";
import {
  downloads,
  fullName,
  slices,
  pipeSegments,
} from "../src/lib/share-tv-files.ts";
import tv from "../src/data/loftwah-tv.json" with { type: "json" };
import { tvMedia } from "../src/lib/loftwah-tv.ts";
import { existsSync } from "node:fs";

test("Loftwah TV exposes exactly the reviewed downloads and matching posters", () => {
  assert.equal(downloads.size, tv.count + tv.parts.length + 1);
  for (const [name, segments] of downloads) {
    assert.match(name, /^[a-zA-Z0-9_-]+\.(mp4|wav|webm|txt|vtt|srt|zip)$/);
    for (const s of segments)
      assert.ok(s.offset >= 0 && s.length > 0 && s.offset + s.length <= s.size);
  }
  for (const m of tvMedia) {
    assert.ok(downloads.has(m.file.split("/").pop()));
    if (m.thumb) assert.ok(existsSync("public" + m.thumb));
  }
});

test("resuming the full ZIP crosses section boundaries and includes its index", async () => {
  const parts = downloads.get(fullName);
  assert.equal(
    parts.reduce((n, s) => n + s.length, 0),
    tv.bytes,
  );
  const split = parts[0].length;
  const spans = slices(parts, split - 3, split + 1);
  assert.deepEqual(
    spans.map((s) => [s.offset, s.length]),
    [
      [split - 3, 3],
      [0, 2],
    ],
  );
  const tail = slices(parts, tv.bytes - 22, tv.bytes - 1);
  const chunks = [];
  await pipeSegments(
    [...spans, ...tail],
    async (part) => new Response(new Uint8Array(part.length)).body,
    new WritableStream({
      write(bytes) {
        chunks.push(bytes);
      },
    }),
  );
  assert.deepEqual(
    chunks.map((b) => b.length),
    [3, 2, 22],
  );
  const bytes = chunks[2];
  {
    const end = Buffer.from(bytes);
    assert.equal(end.readUInt32LE(), 0x06054b50);
    assert.equal(end.readUInt16LE(10), tv.count);
    assert.equal(end.readUInt32LE(12) + end.readUInt32LE(16) + 22, tv.bytes);
  }
});

test("all four album videos have one library entry, a playable file and matching captions", async () => {
  const { publishedMedia } = await import("../src/lib/share-library.ts");
  const library = publishedMedia([], []);
  const films = library.filter((m) => m.tags.includes("Music videos"));
  assert.equal(films.length, 5);
  assert.ok(films.some(m => m.title === "Tekz N Effect" && m.file === "/media-studio/watch/Tekz-N-Effect.mp4"));
  for (const [stem, artist] of [
    ["Get-Weird", "Loftwah"],
    ["Black-Glass", "LoftwahFM"],
    ["Change-the-Default", "Loftwah"],
    ["Who-Gets-the-Change", "Loftwah"],
  ]) {
    const film = films.find(
      (m) => m.file === "/share/downloads/" + stem + ".mp4",
    );
    assert.equal(film.credit, artist);
    assert.equal(film.captions, "/share/downloads/" + stem + ".vtt");
    assert.ok(downloads.has(stem + ".vtt"));
    assert.match(film.href, /^https:\/\/fm\.loftwah\.com\/album\//);
  }
  assert.ok(downloads.has("Credits.txt"));
  assert.ok(downloads.has("Music-videos.zip"));
});
