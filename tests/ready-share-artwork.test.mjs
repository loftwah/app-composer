import test from "node:test";
import assert from "node:assert/strict";
import { siteShareArtwork, siteShareImageType } from "../src/lib/site-share-artwork.mjs";

test("Get Ready and the guide describe the whole first-agent promise on the shared card", () => {
  const card = siteShareArtwork("/ready");
  assert.deepEqual(siteShareArtwork("/ready/guide/"), card);
  assert.equal(siteShareImageType(card.path), "image/jpeg");
  assert.match(card.alt, /Even your grandma should be able to get started\. With AI agents on Cloudflare\./);
  assert.notEqual(card.path, siteShareArtwork("/").path);
});
