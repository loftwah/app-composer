import test from "node:test";
import assert from "node:assert/strict";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import {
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
