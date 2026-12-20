import assert from "node:assert/strict";
import test from "node:test";
import { loadCaptionText, saveCaptionText } from "../src/lib/share-caption-file.ts";

const asset = { assetId: "fixture", assetRevision: "v1", bytesSha256: "a".repeat(64), renditionUrl: "https://example.test/art.jpg", credit: "Artist" };
const caption = "Private text\n🎵";
const text = saveCaptionText("one", asset, caption);

test("private file carries only a caption and its matching references", () => {
  assert.equal(loadCaptionText("one", asset, text), caption);
  assert.deepEqual(Object.keys(JSON.parse(text)), ["format", "workspace", "artwork", "revision", "sha256", "caption"]);
});

test("a changed workspace, artwork or rendition requires a different file", () => {
  assert.throws(() => loadCaptionText("two", asset, text));
  for (const key of ["assetId", "assetRevision", "bytesSha256"])
    assert.throws(() => loadCaptionText("one", { ...asset, [key]: "different" }, text));
});

test("no import of rights, dates, extra fields or oversized input", () => {
  for (const extra of [{ rightsConfirmed: true }, { scheduledAt: null }, { caption: " " }, { caption: "a".repeat(2201) }])
    assert.throws(() => loadCaptionText("one", asset, JSON.stringify({ ...JSON.parse(text), ...extra })));
  assert.throws(() => loadCaptionText("one", asset, " ".repeat(16384) + text));
  assert.throws(() => loadCaptionText("one", asset, "broken"));
});
