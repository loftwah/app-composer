import test from "node:test";
import assert from "node:assert/strict";
import { boardPath, publicBoard } from "../src/lib/artwork-board.ts";
import {
  calendarMonth,
  shareCalendarAgenda,
} from "../src/lib/share-calendar-agenda.ts";
import { composerShareCollection } from "../src/lib/share-catalogue-asset.ts";
import { manageShareArtwork } from "../src/lib/share-gallery-admin.ts";
import { readArtworkCuration } from "../src/lib/share-gallery.ts";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";

test("board links preserve order and reject duplicate, withdrawn, missing and oversized selections", () => {
  const gallery = composerShareCollection("maestro-brand");
  const ids = gallery
    .slice(0, 4)
    .map((item) => item.assetId)
    .reverse();
  const roundTrip = new URL(
    boardPath(ids),
    "https://composer.test",
  ).searchParams
    .get("board")
    .split(",");
  assert.deepEqual(
    publicBoard(gallery, roundTrip).map((item) => item.id),
    ids,
  );
  for (const bad of [
    [],
    [ids[0], ids[0]],
    ["missing"],
    [...ids, gallery[4].assetId],
  ])
    assert.equal(publicBoard(gallery, bad), null);
  assert.equal(
    publicBoard(
      [{ ...gallery[0], hiddenFromGallery: true }],
      [gallery[0].assetId],
    ),
    null,
  );
});

test("month counts follow Melbourne midnight and handle leap years and December rollover", () => {
  const agenda = shareCalendarAgenda(
    [null, "2024-02-29T12:59:00Z", "2024-02-29T13:00:00Z"].map(
      (scheduledAt) => ({ scheduledAt }),
    ),
  );
  const feb = calendarMonth("2024-02", agenda);
  assert.equal(feb.cells.length, 29);
  assert.equal(feb.offset, 3);
  assert.equal(feb.cells.at(-1).count, 1);
  assert.equal(calendarMonth(feb.next, agenda).cells[0].count, 1);
  assert.equal(calendarMonth("2026-12", []).next, "2027-01");
  assert.equal(calendarMonth("2027-01", []).previous, "2026-12");
});

test("a stale artwork editor cannot overwrite, clear or recreate another tab's saved curation", async () => {
  const db = sqliteD1({ schema: migration("0041_share_artwork_curation.sql") });
  const assetId = composerShareCollection("maestro-brand")[0].assetId;
  const request = new Request(
    "https://composer.test/_emdash/api/plugins/composer-stacks/shareArtworkWrite",
    {
      method: "POST",
      headers: { Origin: "https://composer.test", "X-EmDash-Request": "1" },
    },
  );
  const save = (previous, featured, tags) =>
    manageShareArtwork(
      {
        user: { role: 50 },
        request,
        input: { assetId, previous, featured, tags },
      },
      db,
    );
  const first = { featured: true, tags: ["design"] };
  const next = { featured: false, tags: ["badge"] };
  try {
    await save(null, true, ["Design", "design"]);
    await assert.rejects(save(null, false, ["stale"]), /another tab/);
    await save(first, false, ["badge"]);
    await assert.rejects(save(first, false, []), /another tab/);
    await assert.rejects(save(first, true, ["stale"]), /another tab/);
    assert.deepEqual(await readArtworkCuration(db), [{ assetId, ...next }]);
    await save(next, false, []);
    await assert.rejects(save(next, true, []), /another tab/);
    assert.deepEqual(await readArtworkCuration(db), []);
  } finally {
    db.cleanup();
  }
});

test("agenda preserves equal instants and orders the repeated Melbourne hour by instant", () => {
  const rows = [
    "2027-04-04T02:10:00+10:00",
    null,
    "bad",
    "2027-04-04T02:45:00+11:00",
    "2027-04-03T15:45:00Z",
    "2027-04-02T09:00:00Z",
  ].map((scheduledAt, id) => Object.freeze({ id, scheduledAt }));
  const result = shareCalendarAgenda(Object.freeze(rows));
  assert.deepEqual(result, [
    { date: "2027-04-02", items: [rows[5]] },
    { date: "2027-04-04", items: [rows[3], rows[4], rows[0]] },
  ]);
});
