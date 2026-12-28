import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseFiles } from "../scripts/share-release-files.mjs";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { publishedMedia } from "../src/lib/share-library.ts";
import { releaseEvidence } from "../src/lib/share-file-evidence.ts";
import { choiceId, publicChoices } from "../src/lib/media-selection.ts";
import {
  measure,
  visualLink,
  visualComparison,
} from "../src/lib/share-visual.ts";
import table from "../src/data/share-visual.json" with { type: "json" };
const { paths, digests } = releaseFiles();
const hashes = new Map(paths.map((p, i) => [p, digests[i]]));
const media = releaseEvidence(publishedMedia(nativeShareArtwork(), []), hashes);
const essendon = media.find((m) =>
  m.href.endsWith("composer-spin-arcade-essendon"),
);
const id = await choiceId(essendon, hashes);
const compare = (query = "", data = media, source = id, map = hashes) =>
  visualComparison(data, map, source, new URLSearchParams(query));
test("every index row came from a listed native placement and has measured facts", async () => {
  const choices = publicChoices(media).filter(
    (m) => m.kind === "image" && m.sha256,
  );
  const ids = new Set(
    await Promise.all(choices.map((m) => choiceId(m, hashes))),
  );
  for (const [key, [bins, tiles]] of Object.entries(table)) {
    assert(ids.has(key), key);
    assert.equal(bins.length, 39);
    assert.equal(tiles.length, 36);
    assert.ok(tiles.every((x) => x >= 0 && x <= 255));
    assert.ok(Math.abs(bins.reduce((s, x) => s + x, 0) - 1000) < 20);
  }
});
test("distinct public digests only, scoped result choices and reproducible mode-specific evidence", async () => {
  const result = await compare();
  assert.equal(result.original.id, id);
  assert.equal(result.items.length, 6);
  assert.equal(
    new Set([result.original, ...result.items].map((m) => m.sha256)).size,
    7,
  );
  assert.equal(result.items[0].title, "South Yarra · Spin");
  assert.match(result.items[0].difference, /bottom right/);
  assert.match(result.reuse, /unconfirmed/);
  const byColour = await compare("by=colour&scope=project");
  const byLight = await compare("by=light&scope=project");
  assert.notEqual(byColour.method, byLight.method);
  assert(byColour.items.every((m) => m.project === "spin"));
  assert.notDeepEqual(
    byColour.items.map((m) => m.id),
    byLight.items.map((m) => m.id),
  );
  const third = byLight.items[2];
  assert.equal((await compare(third.compare.split("?")[1])).selected, third.id);
  const repeated = await compare("", [...media, ...media]);
  assert.deepEqual(repeated, result);
});
test("no search of private files or replacement when a placement disappears or its bytes change", async () => {
  const { items } = await compare();
  const removed = media.filter((m) => m.file !== items[0].file);
  const absent = media.filter((m) => m.file !== essendon.file);
  const stale = new Map(hashes);
  stale.set(essendon.file, "changed");
  assert.equal(await compare("", absent), null);
  assert.equal(await compare("", media, id, stale), null);
  assert.equal(
    await compare("", [{ ...essendon, category: "Web files" }]),
    null,
  );
  assert.equal(
    visualLink(id, { ...essendon, category: "Web files" }),
    undefined,
  );
  assert.equal(await compare("with=" + items[0].id, removed), null);
  assert.equal((await compare("", removed)).count, (await compare()).count - 1);
  for (const invalid of [
    "scope=all&scope=project",
    "by=light&by=colour",
    "with=&with=",
    "with=" + id,
    "by=title",
    "scope=files",
    "with=https://example.com",
  ])
    assert.equal(await compare(invalid), null);
  for (const malformed of ["__proto__", "toString", "/private", "0".repeat(64)])
    assert.equal(await compare("", media, malformed), null);
  const lone = await compare("", [essendon]);
  assert.equal(lone.count, 0);
  assert.deepEqual(lone.items, []);
});
test("same pixels give zero distance. Colour and light modes separate the signals", () => {
  const light = Array(36).fill(255),
    dark = Array(36).fill(0);
  const a = [[1000, 0], light],
    b = [[0, 1000], light],
    c = [[1000, 0], dark];
  assert.equal(measure(a, a, "both").distance, 0);
  assert.equal(measure(a, b, "colour").distance, 1);
  assert.equal(measure(a, b, "light").distance, 0);
  assert.equal(measure(a, c, "light").distance, 1);
  assert.equal(measure(a, c, "colour").distance, 0);
});
