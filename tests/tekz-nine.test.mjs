import test from "node:test";
import assert from "node:assert/strict";
import collection from "../src/lib/tekz.json" with { type: "json" };
import { tekzNine, hipHopNine, tekzPreviewArt } from "../src/lib/tekz-nine.mjs";
import { tekz } from "../src/lib/tekz.mjs";
import { normalisePageLinks } from "../src/lib/top-nine-pages.ts";
import { publicPageCanonical } from "../src/lib/public-pages.mjs";

function readBoard(path) {
  const url = new URL(path, publicPageCanonical(tekz.path));
  assert.equal(url.pathname, "/top-nine");
  const board = JSON.parse(new URLSearchParams(url.hash.slice(1)).get("result"));
  assert.equal(board.game, "top-nine");
  assert.equal(board.profile, tekz.play);
  assert.equal(board.items.length, 9);
  assert.ok(board.items.every(label => label && label.length <= 54));
  assert.ok(board.subtitle.length <= 70);
  assert.deepEqual(normalisePageLinks(board.pages), board.pages);
  assert.equal(new Set(board.pages).size, 9);
  return board;
}

test("Each guest tile opens the corresponding Tekz cut in album order", () => {
  const board = readBoard(tekzNine);
  const guests = collection.songs.filter(s => s.feat);
  const picks = [...new Set(guests.map(s => s.feat))];
  assert.deepEqual(board.pages, picks.map(feat => guests.find(s => s.feat === feat).url));
  assert.deepEqual(board.items.map(label => label.split(" · ")[1]), picks);
});

test("The hip-hop board keeps one sleeve per artist and the original record numbers", () => {
  const board = readBoard(hipHopNine);
  const records = board.pages.map(page => collection.crate.find(r =>
    page === publicPageCanonical(tekz.path).href + "#record-" + r.rank));
  assert.equal(new Set(records.map(r => r.artist)).size, 9);
  assert.deepEqual(board.items, records.map(r => r.artist + " · " + r.title));
});

test("Only the intact Tekz boards get first-party recipient art", () => {
  for (const path of [tekzNine, hipHopNine]) {
    const board = readBoard(path);
    const art = tekzPreviewArt(board);
    assert.equal(art.length, 9);
    assert.ok(art.every(src => /^\/articles\/protektahz-live\/[\w-]+\.webp$/.test(src)));
    assert.equal(tekzPreviewArt({ ...board, profile: "https://example.com" }), null);
    assert.equal(tekzPreviewArt({ ...board, items: board.items.toReversed() }), null);
    assert.equal(tekzPreviewArt({ ...board, pages: board.pages.toReversed() }), null);
    assert.equal(tekzPreviewArt({ ...board, approvedCovers: [] }), null);
  }
});
