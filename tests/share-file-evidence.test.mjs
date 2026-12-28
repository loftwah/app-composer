import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { releaseEvidence } from "../src/lib/share-file-evidence.ts";
import {
  publishedMedia,
  webFile,
  mediaPage,
  fileProperties,
  matchParts,
} from "../src/lib/share-library.ts";
import splice from "../src/data/broadcast-kit-edit-splice.json" with { type: "json" };
import lettering from "../src/data/share-lettering.json" with { type: "json" };
const art = nativeShareArtwork(),
  base = publishedMedia(art, []);
const files = [
  ...base.flatMap((m) => [m.thumb, m.file]),
  ...splice.masters.map((m) => m.path),
];
const digests = new Map(
  [...new Set(files)]
    .filter((file) => file?.startsWith("/") && existsSync("public" + file))
    .map((file) => [
      file,
      hash("sha256", readFileSync("public" + file), "base64"),
    ]),
);
const published = releaseEvidence(base, digests);
const find = (q, items = published) => mediaPage(items, new URLSearchParams(q));
test("Only current, listed images carry reviewed lettering. Ordinary browsing stays unchanged", () => {
  assert.equal(find("").total, base.length);
  assert.equal(
    find("").items.some((m) => m.match),
    false,
  );
  const rows = find("where=lettering").items;
  assert.equal(rows.length, Object.keys(lettering).length);
  for (const row of rows) {
    const review = lettering[digests.get(row.file)];
    assert.equal(row.match.text, review.text);
    assert.equal(row.transparency, "opaque");
    assert.equal(row.kind, "image");
    assert.equal(
      row.sha256,
      Buffer.from(digests.get(row.file), "base64").toString("hex"),
    );
  }
  const q = "project=spin&q=where+should+we+eat";
  assert.equal(find(q + "&where=metadata").total, 1);
  assert.equal(find(q + "&where=lettering&alpha=opaque").total, 5);
  assert.equal(find(q + "&where=lettering&alpha=transparent").total, 0);
  const body = "project=loftwah-pro-bodyboarding&q=wrong+way+right";
  assert.equal(find(body + "&where=metadata").total, 0);
  assert.equal(find(body + "&kind=video").total, 0);
  assert.equal(find(body).items[0].poster, true);
  assert.equal(
    find("project=loftwah-pro-bodyboarding&kind=image&q=mp4").total,
    0,
  );
});
test("Withdrawal, same URL replacement, another project or a private Web file cannot return the reviewed image", () => {
  const q = "q=baldivis+where+should+we+eat";
  const exact = find(q).items[0];
  const current = base.find((m) => m.file === exact.file);
  assert.ok(current);
  const hidden = publishedMedia(
    art.map((a) =>
      a.previewUrl.endsWith(exact.file) ? { ...a, hiddenFromGallery: true } : a,
    ),
    [],
  );
  assert.equal(find(q, releaseEvidence(hidden, digests)).total, 0);
  const changed = new Map(digests);
  changed.set(exact.file, Buffer.alloc(32).toString("base64"));
  const stale = releaseEvidence([current], changed);
  assert.equal(find(q, stale).total, 0);
  assert.equal(find("alpha=opaque", stale).total, 0);
  assert.equal(find("alpha=unknown", stale).total, 1);
  for (const m of [
    webFile(exact.file),
    { ...current, project: "other" },
    { ...current, href: "/other" },
  ])
    assert.equal(
      find("where=lettering", releaseEvidence([m], digests)).total,
      0,
    );
});
test("Only the checked masters and scripts count. Finished reuse always stays unknown", () => {
  const q = "editable=script&rights=source-cc0";
  const items = find(q).items;
  assert.equal(items.length, 5);
  for (const m of items) {
    assert.equal(fileProperties(m).reuse, "unknown");
    assert.match(
      m.editable,
      /\/blob\/[a-f0-9]{40}\/examples\/build-desk\/broadcast\/render-(carts|stinger)\.py$/,
    );
  }
  const alpha = q + "&alpha=transparent";
  assert.equal(find(alpha).items[0].alphaMasters.length, 2);
  const changed = new Map(digests);
  for (const [i, m] of splice.masters.entries()) {
    changed.delete(m.path);
    const next = find(alpha, releaseEvidence(base, changed));
    assert.equal(next.items[0]?.alphaMasters.length ?? 0, 1 - i);
  }
  const expired = releaseEvidence(base, new Map());
  for (const p of [
    q,
    "editable=script",
    "rights=source-cc0",
    "has=cc0",
    "has=recipe",
  ])
    assert.equal(find(p, expired).total, 0);
  const spliceOnly = published.filter((m) => m.href === splice.share);
  assert.equal(find("rights=unknown", spliceOnly).items[0].poster, true);
  assert.equal(find("kind=image&editable=script").total, 0);
  assert.equal(find("rights=cleared").total, 0);
});
test("Highlight words without injecting markup or matching or in for", () => {
  const marks = (s, q) =>
    matchParts(s, q)
      .filter((t) => t.hit)
      .map((t) => t.text);
  assert.deepEqual(marks("For game night or dinner", "game night or dinner"), [
    "game",
    "night",
    "or",
    "dinner",
  ]);
  assert.deepEqual(marks("What’s for dinner?", "whats"), ["What’s"]);
  assert.deepEqual(marks("Hello", "[.*]"), []);
});
