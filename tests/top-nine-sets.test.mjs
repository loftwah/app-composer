import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTopNineSet } from "../src/lib/top-nine-sharing-package.ts";
import { nineFrame, nineText } from "../src/browser/top-nine-print.ts";
import { unzip } from "../lib/launch-kit/archive.mjs";
import { createHash } from "node:crypto";
const input = {
  dimensions: {
    square: [1080, 1080],
    portrait: [1080, 1350],
    story: [1080, 1920],
  },
  current: () => true,
  caption: "Board",
  description: "Nine entries",
  ranked: false,
  credit: false,
  render: async (format) => new Blob([format]),
};
test("downloaded set names each size and binds its exact bytes", async () => {
  const blob = await buildTopNineSet(input);
  const files = unzip(new Uint8Array(await blob.arrayBuffer()));
  const manifest = JSON.parse(
    new TextDecoder().decode(files.get("manifest.json")),
  );
  assert.equal(manifest.ranked, false);
  assert.equal(manifest.maestroCredit, false);
  assert.deepEqual(
    manifest.images.map((row) => row.format),
    ["square", "portrait", "story"],
  );
  for (const row of manifest.images) {
    const bytes = files.get(row.name);
    assert.deepEqual([row.width, row.height], input.dimensions[row.format]);
    assert.equal(row.sha256, createHash("sha256").update(bytes).digest("hex"));
  }
});
test("changed board and over-budget sets stop before the next image", async () => {
  for (const stale of [false, true]) {
    let count = 0;
    const value = await buildTopNineSet({
      ...input,
      render: async () => {
        count++;
        return new Blob([new Uint8Array(stale ? 1024 : 8 * 1024 * 1024)]);
      },
      current: () => !stale || count === 0,
    });
    assert.equal(value, null);
    assert.equal(count, 1);
  }
});
test("Story keeps the portrait grid inside overlay margins", () => {
  const story = nineFrame(1920);
  const portrait = nineFrame(1350);
  assert(story.top >= 250 && story.footer + 44 <= 1920 - 320);
  assert.equal(story.footer - story.grid - 18, 936);
  assert.equal(portrait.footer - portrait.grid - 18, 936);
});
test("long unbroken labels wrap with intact emoji and accents", () => {
  const lines = [];
  const context = {
    save() {},
    restore() {},
    measureText(text) {
      return { width: Array.from(text).length * 15 };
    },
    fillText(line) {
      lines.push(line);
    },
  };
  const copy = "👩‍💻é".repeat(9);
  nineText(context, copy, 0, 0, 165, 170, 43, 0);
  assert(lines.length > 1);
  assert.equal(lines.join(""), copy);
  assert(lines.every((line) => !line.endsWith("‍") && !line.startsWith("́")));
});
