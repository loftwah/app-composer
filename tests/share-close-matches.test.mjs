import test from "node:test";
import assert from "node:assert/strict";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import {
  publishedMedia,
  mediaPage,
  webFile,
} from "../src/lib/share-library.ts";
const art = nativeShareArtwork();
const media = publishedMedia(art, []);
const find = (q, params = {}, rows = media, cues) =>
  mediaPage(
    rows,
    new URLSearchParams({ project: "spin", kind: "image", q, ...params }),
    cues,
  );
test("Suggestions preserve the exact result list and identify a missing connector or content word", () => {
  for (const [text, name, absent] of [
    ["Moss on the playground slide", "kwinana.jpg", "on"],
    ["Moss and Pippa riding the tram", "essendon.jpg", "riding"],
  ]) {
    const { total, items, counts, suggestions } = find(text);
    assert.equal(total, 0);
    assert.equal(counts.image, 0);
    assert.deepEqual(items, []);
    assert.equal(suggestions.length, 1);
    assert.ok(suggestions[0].file.endsWith(name));
    assert.equal(suggestions[0].match.basis, "metadata");
    assert.deepEqual(suggestions[0].overlap.missing, [absent]);
  }
  assert.equal(find("Moss playground slide").suggestions.length, 0);
});
test("Distinct whole words in one field, with abstention for weak evidence and unsafe inputs", () => {
  for (const q of [
    "dolphins by the pier",
    "Moss",
    "Moss moss moss nowhere",
    "hot air balloon on mars",
    "Moss and the missing",
    "Moss Pippa not here",
    "Moss Pippa -pizza",
    "Moss Pippa https://example.org",
    "<Moss> Pippa tea",
    "Moss Pippa coffee dinner pizza train",
  ]) {
    assert.equal(find(q).suggestions.length, 0, q);
  }
  const sample = {
    ...media.find((m) => m.project === "spin" && m.kind === "image"),
    title: "Today",
    detail: "Coffeepot team",
    alt: "Coffee",
  };
  assert.equal(find("coffee team date", {}, [sample]).suggestions.length, 0);
  const repeated = Array.from({ length: 6 }, (_, i) => ({
    ...sample,
    file: String(i),
    detail: "Coffee team",
  }));
  assert.equal(
    find("coffee team date", {}, [...repeated, ...repeated]).suggestions.length,
    3,
  );
});
test("Filters, permissions, withdrawal and stale moments still apply before a suggestion", () => {
  const q = "Moss and Pippa riding the tram";
  for (const filter of [
    { kind: "audio" },
    { project: "other" },
    { where: "lettering" },
    { where: "captions" },
    { category: "other" },
    { tag: "missing" },
    { duration: "short" },
    { rights: "source-cc0" },
    { alpha: "transparent" },
    { editable: "script" },
    { has: "captions" },
    { source: "files" },
    { moment: "expired" },
  ])
    assert.equal(find(q, filter).suggestions.length, 0, JSON.stringify(filter));
  const raw = {
    ...webFile("/campaign/spin/arcade/essendon.jpg"),
    project: "spin",
    title: "Moss Pippa tram",
  };
  const revoked = publishedMedia(
    art.map((a) =>
      a.assetId === "composer-spin-arcade-essendon"
        ? { ...a, hiddenFromGallery: true }
        : a,
    ),
    [],
  );
  assert.equal(find(q, {}, [...revoked, raw]).suggestions.length, 0);
});
test("Nearby caption fragments retain cue times, and never become poster evidence", () => {
  const film = media.find(
    (m) => m.project === "spin" && m.kind === "video" && m.captions,
  );
  const cues = new Map([
    [film.captions, [{ start: 2, text: "Turn the wheel." }]],
  ]);
  const findCue = (kind) =>
    find("turn wheel quickly", { kind, where: "captions" }, [film], cues)
      .suggestions;
  assert.equal(findCue("video")[0].cue.start, 2);
  assert.equal(findCue("image").length, 0);
});

test("Common exclusions never offer the very Spin artwork a search rejects", () => {
  for (const phrase of [
    "excluding tram", "omitting tram", "tram-free", "tram free",
    "EXCLUDED tram", "avoid tram", "avoiding tram", "skip tram",
    "minus tram", "without tram", "don’t include tram", "isn't a tram",
    "non-tram", "except for tram", "no tram", "royalty-free tram",
  ]) {
    const result = find("Moss Pippa " + phrase, { near: "1" });
    assert.equal(result.suggestions.length, 0, phrase);
  }
});
