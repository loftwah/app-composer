import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { releaseFiles } from "../scripts/share-release-files.mjs";
import {
  releaseKits,
  withReleaseKits,
  packageRelease,
} from "../src/lib/share-release-kit.ts";
import {
  archiveCurrent,
  archiveResponse,
  archivePath,
} from "../src/lib/spin-archive.mjs";
import { publishedMedia, mediaPage } from "../src/lib/share-library.ts";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { publicChoices } from "../src/lib/media-selection.ts";
import { unzip } from "../lib/launch-kit/archive.mjs";
import gallery from "../src/lib/spin-share-20261127.json" with { type: "json" };
const { paths, digests, extras } = releaseFiles();
const hashes = new Map(paths.map((p, i) => [p, digests[i]]));
const art = nativeShareArtwork(),
  media = publishedMedia(art, []),
  extrasMap = new Map(extras);
const kits = await releaseKits(media, art, hashes, extrasMap);
const slug = "spin-arcade-wide",
  wide = kits.get(slug),
  film = kits.get("loftwah-pro-bodyboarding");
const index = withReleaseKits(media, kits);
const query = (rows, params) => mediaPage(rows, new URLSearchParams(params));
test("21 original poster kits and one two-film guide. No video or game bytes", async () => {
  assert.equal(kits.size, 22);
  assert.equal(query(index, "project=spin&has=kit&kind=video").total, 1);
  assert.equal(
    query(index, "project=loftwah-pro-bodyboarding&has=kit&kind=image").total,
    1,
  );
  for (const kit of kits.values()) {
    const bytes = await packageRelease(kit, (p) => readFileSync("public" + p));
    const files = unzip(bytes);
    assert.equal(files.size, kit === wide ? 9 : kit === film ? 2 : 6);
    assert.deepEqual(
      JSON.parse(new TextDecoder().decode(files.get("manifest.json"))),
      JSON.parse(JSON.stringify(kit)),
    );
    assert.ok([...files.keys()].every((n) => /\.(jpg|txt|vtt|json)$/.test(n)));
    assert.match(kit.terms, /unconfirmed/);
  }
  assert.deepEqual(
    wide.entries.filter((e) => e.include).map((e) => e.include),
    ["wide.jpg", "square.jpg", "portrait.jpg", "story.jpg", "demo.en.vtt"],
  );
  assert.doesNotMatch(JSON.stringify(film), /\.vtt|portrait.jpg|\.key/);
  assert.deepEqual(
    film.entries.map((e) => e.width),
    [1600, 1920, 1080],
  );
  await assert.rejects(
    packageRelease(wide, () => new Uint8Array(4)),
    /Changed/,
  );
});
test("withdrawn or changed contributors lose search, selection, preview and edition links", async () => {
  const withdrawn = art.filter((a) => a.assetId !== "composer-" + slug);
  const remaining = publishedMedia(withdrawn, []);
  const after = await releaseKits(remaining, withdrawn, hashes, extrasMap);
  const rows = withReleaseKits(remaining, after);
  assert.equal(after.has(slug), false);
  assert.equal(
    query(rows, "project=spin&kind=image").total,
    query(index, "project=spin&kind=image").total - 1,
  );
  assert.equal(query(rows, "project=spin&has=kit&kind=video").total, 0);
  assert(
    !publicChoices(rows).some(
      (m) =>
        m.file ===
        wide.entries[0].url.slice("https://composer.loftwah.com".length),
    ),
  );
  assert(!JSON.stringify(rows).includes(wide.download));
  assert(!JSON.stringify(rows).includes(archivePath));
  const rebuild = (patch) =>
    releaseKits(
      media,
      art.map((a) =>
        a.assetId === "composer-" + slug ? { ...a, ...patch } : a,
      ),
      hashes,
      extrasMap,
    );
  assert.equal((await rebuild({ formats: [] })).has(slug), false);
  assert.notEqual(
    (await rebuild({ caption: "Different caption" })).get(slug).revision,
    wide.revision,
  );
  const changed = new Map(hashes);
  changed.delete("/campaign/spin/arcade/story.jpg");
  assert(!(await releaseKits(media, art, changed, extrasMap)).has(slug));
  assert(!(await releaseKits(media, art, hashes, new Map())).has(slug));
  assert(
    !(await releaseKits(media, art, hashes, extrasMap, [])).has(film.slug),
  );
});
test("legacy archive direct GET and HEAD require unchanged contributors and exact bytes", async () => {
  const assets = {
    fetch: async () => new Response(readFileSync("public" + archivePath)),
  };
  const gone = gallery.filter((a) => a.id !== "composer-" + slug);
  assert(await archiveCurrent(gallery));
  assert(!(await archiveCurrent(gone)));
  for (const method of ["GET", "HEAD"]) {
    const req = new Request(
      "https://composer.loftwah.com" + archivePath + "?old=1",
      { method },
    );
    const ok = await archiveResponse(req, assets, gallery);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get("cache-control"), /no-store/);
    assert.equal((await archiveResponse(req, assets, gone)).status, 404);
    assert.equal(
      (
        await archiveResponse(
          req,
          { fetch: async () => new Response("wrong") },
          gallery,
        )
      ).status,
      404,
    );
  }
});

import { mkdtempSync, cpSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { guardSpinArchive } from "../scripts/lib/guard-spin-archive.mjs";
test("withdrawal removes the legacy bytes from generated assets, even at an encoded path", async () => {
  const dir = mkdtempSync(tmpdir() + "/kit-release-");
  try {
    const encoded = archivePath.replace("spin-arcade", "%73pin-arcade");
    cpSync("public/campaign/spin/arcade", dir + "/campaign/spin/arcade", {
      recursive: true,
    });
    await guardSpinArchive(dir, gallery);
    assert(existsSync(dir + archivePath));
    await guardSpinArchive(
      dir,
      gallery.filter((a) => a.id !== "composer-" + slug),
    );
    assert(!existsSync(dir + decodeURIComponent(encoded)));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("explicitly private wide composition retires its originals, variants, thumbnails and source entries only", async () => {
  const dir = mkdtempSync(tmpdir() + "/kit-private-");
  const folder = "/campaign/spin/arcade/";
  try {
    cpSync("public" + folder, dir + folder, { recursive: true });
    const change = (fields) =>
      gallery.map((a) =>
        a.id === "composer-" + slug ? { ...a, ...fields } : a,
      );
    await guardSpinArchive(dir, change({ hiddenFromGallery: true }));
    assert(existsSync(dir + folder + "wide.jpg"));
    const records = change({ visibility: "private" });
    const shared = records.find((a) => a.id === "composer-" + slug).formats[1];
    await guardSpinArchive(dir, [
      ...records,
      { id: "other", visibility: "public", original: shared },
    ]);
    for (const name of ["wide", "story", "square"]) {
      assert(!existsSync(dir + folder + name + ".jpg"));
      assert(!existsSync(dir + folder + name + "-thumb.webp"));
    }
    assert(existsSync(dir + folder + "portrait.jpg"));
    assert(existsSync(dir + folder + "fast-food.jpg"));
    assert.equal(
      JSON.parse(readFileSync(dir + folder + "artwork.json")).artwork.length,
      21,
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});
