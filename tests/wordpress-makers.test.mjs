import test from "node:test";
import assert from "node:assert/strict";
import { planMakerReferences } from "../lib/wordpress/reconcile.mjs";

function fixture() {
  const rows = ["venue", "maker", "maker", "workshop"].map((type, index) => ({
    id: index + 10,
    type,
    title: type + " " + index,
    slug: type + "-" + index,
  }));
  rows[3].acf = {
    venue: 10,
    hosts: [12, 11],
    places: "0",
    notes: "",
    walkins: false,
  };
  const source = {
    schema: "composer.makers-source/1",
    wordpress: "7.1.3",
    acf: "6.8.13.1",
    rows,
  };
  const entries = rows.map((row, index) => ({
    id: String(index + 1).padStart(26, "0"),
    slug: row.slug,
    collection: row.type,
    revision: "r1",
    ...(row.acf ? { references: { hosts: [], venue: [] } } : {}),
  }));
  const matches = rows.map(({ id }, i) => ({
    wordpressId: id,
    id: entries[i].id,
    revision: entries[i].revision,
  }));
  return { source, entries, matches };
}

test("resolve ordered ACF hosts and venue through reviewed IDs, then skip a completed retry", () => {
  const f = fixture(),
    [venue, first, second, workshop] = f.entries;
  const references = { venue: [venue.id], hosts: [second.id, first.id] };
  assert.deepEqual(planMakerReferences(f), [
    { id: workshop.id, _rev: "r1", references },
  ]);
  workshop.references = references;
  assert.deepEqual(planMakerReferences(f), []);
  workshop.references.hosts.reverse();
  assert.throws(() => planMakerReferences(f), /existing/);
});
test("stop before offering any patch if IDs, revisions, shape or destination are uncertain", () => {
  for (const change of [
    (f) => f.matches.pop(),
    (f) => (f.entries[0].revision = "r2"),
    (f) => (f.source.rows[2].slug = "changed"),
    (f) => (f.source.rows[3].acf.hosts = [11, 11]),
    (f) => (f.source.rows[3].acf.hosts = [11, 10]),
    (f) => (f.source.rows[3].acf.hosts = [11, 99]),
    (f) => (f.source.rows[3].acf.venue = 12),
    (f) => (f.matches[1].id = f.matches[0].id),
    (f) => delete f.entries[3].references,
    (f) => delete f.source.rows[3].acf.notes,
    (f) => (f.source.rows[3].acf.places = null),
    (f) => (f.source.rows[3].acf.hosts = [{ id: 12 }]),
    (f) => (f.source.rows[3].acf.extra = [{ nested: [2] }]),
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => planMakerReferences(f));
  }
});
