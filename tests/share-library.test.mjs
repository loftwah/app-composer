import test from "node:test";
import assert from "node:assert/strict";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import {
  combinedMedia,
  mediaPage,
  publishedMedia,
  webFile,
} from "../src/lib/share-library.ts";
const art = nativeShareArtwork();
const media = publishedMedia(
  [...art, { ...art[0], hiddenFromGallery: true, title: "Excluded piece" }],
  [{ assetId: art[0].assetId, tags: ["special-curation"] }],
);
const find = (query) => mediaPage(media, new URLSearchParams(query));
test("published library excludes hidden records and searches supplied tags", () => {
  assert.equal(find("q=excluded+piece").total, 0);
  assert.equal(find("q=special+curation").total, 1);
  assert.ok(find("project=spin&kind=social").total > 1);
  assert.equal(find("project=spin&kind=video&q=pizza").total, 1);
  assert.equal(find("project=loftwah-pro-bodyboarding&kind=video").total, 2);
  assert.equal(find("kind=audio&q=trombone").total, 1);
});
test("paging reaches the end, and files map to their project", () => {
  const last = find("page=100000");
  assert.equal((last.page - 1) * 36 + last.items.length, media.length);
  assert.equal(webFile("/campaign/spin/wheel-demo.mp4").project, "spin");
  assert.equal(
    webFile("/media-studio/watch/bodyboarding-test.mp4").project,
    "loftwah-pro-bodyboarding",
  );
});

test("combined view prefers the published record and retains prior exports", () => {
  const clip = find("project=spin&kind=video").items[0];
  const earlier = webFile("/campaign/spin/wheel-demo-20261127d.mp4");
  assert.deepEqual(combinedMedia([clip], [webFile(clip.file), earlier]), [
    clip,
    earlier,
  ]);
  assert.equal(
    earlier.thumb,
    "/campaign/spin/wheel-demo-poster-20261127d.webp",
  );
});

test("film posters open as images without repeating the film or leaking raw files", () => {
  const query = "q=developer+advocate&kind=image";
  const { items, counts } = find(query);
  assert.equal(items.length, 1);
  assert.equal(counts.image, 1);
  assert.equal(counts.video, 1);
  assert.equal(counts.all, 1);
  assert.equal(items[0].file, "/articles/developer-advocate-2027/cover.jpg");
  assert.equal(items[0].kind, "image");
  assert.equal(items[0].captions, undefined);
  assert.equal(find("q=developer-advocate-2027+cover.jpg&kind=image").total, 1);
  const cuts = find("project=loftwah-pro-bodyboarding&kind=video").items;
  assert.equal(mediaPage(cuts, new URLSearchParams("kind=image")).total, 1);
  const raw = webFile("/campaign/spin/wheel-demo-20261127d.mp4");
  assert.equal(mediaPage([raw], new URLSearchParams("kind=image")).total, 0);
});
