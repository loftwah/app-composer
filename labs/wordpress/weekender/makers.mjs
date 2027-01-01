// Fictional relationship rehearsal only. Native EmDash schema and handlers in memory.
import { createRequire } from "node:module";
import {
  makerSource,
  planMakerReferences,
} from "../../../lib/wordpress/reconcile.mjs";
import { readFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";
import { runMigrations } from "emdash/db";
import { createDialect } from "emdash/db/sqlite";
import { applySeed } from "emdash/seed";
import {
  handleContentCreate,
  handleContentGet,
  handleContentList,
  handleContentUpdate,
} from "emdash";
const { Kysely } = createRequire(import.meta.resolve("emdash"))("kysely");
const file = process.argv[2];
if (!file || statSync(file).size > 256 * 1024)
  throw Error("Select a bounded fictional source observation.");
const source = makerSource.parse(JSON.parse(readFileSync(file, "utf8")));
const db = new Kysely({ dialect: createDialect({ url: ":memory:" }) });
const types = ["venue", "maker", "workshop"];
function reference(slug, targetCollection, multiple) {
  return {
    slug,
    label: slug,
    type: "reference",
    validation: { targetCollection, multiple },
  };
}
const workshopFields = [
  reference("venue", "venue", false),
  reference("hosts", "maker", true),
  { slug: "places", label: "Places", type: "number" },
  { slug: "walkins", label: "Walk-ins", type: "boolean" },
  { slug: "notes", label: "Notes", type: "text" },
];
try {
  await runMigrations(db);
  const schema = {
    version: "1",
    collections: types.map((slug) => ({
      slug,
      label: slug,
      supports: ["drafts", "revisions"],
      fields: [
        { slug: "title", label: "Title", type: "string" },
        ...(slug === "workshop" ? workshopFields : []),
      ],
    })),
  };
  const result = await applySeed(db, schema);
  assert.equal(result.collections.created, 3);
  const matches = [];
  function confirmed(result) {
    if (!result.success) throw Error(result.error.code);
    return result.data;
  }
  for (const row of source.rows) {
    const data = { title: row.title };
    if (row.acf)
      Object.assign(data, {
        places: Number(row.acf.places),
        walkins: row.acf.walkins,
        notes: row.acf.notes,
      });
    const created = confirmed(
      await handleContentCreate(db, row.type, { slug: row.slug, data }),
    );
    assert.equal(created.item.status, "draft");
    matches.push({
      wordpressId: row.id,
      id: created.item.id,
      revision: created._rev,
    });
  }
  const get = async (type, id) =>
    confirmed(
      await handleContentGet(
        db,
        type,
        id,
        undefined,
        { includeDrafts: true },
        { exactId: true },
      ),
    );
  const selected = (item, key) => {
    const page = item.references[key];
    assert(!page.nextCursor, "Refuse a partial reference list.");
    return page.children.map((child) => child.id);
  };
  async function observe() {
    const entries = [];
    for (const match of matches) {
      const row = source.rows.find((row) => row.id === match.wordpressId);
      const { item, _rev } = await get(row.type, match.id);
      const entry = {
        id: item.id,
        collection: item.type,
        slug: item.slug,
        revision: _rev,
      };
      if (row.acf) {
        assert.equal(item.data.places, Number(row.acf.places));
        assert.equal(item.data.walkins, Number(row.acf.walkins));
        assert.equal(item.data.notes, row.acf.notes);
        entry.references = {
          venue: selected(item, "venue"),
          hosts: selected(item, "hosts"),
        };
      }
      entries.push(entry);
    }
    return { source, entries, matches };
  }
  const save = async ({ id, ...update }) =>
    handleContentUpdate(db, "workshop", id, update, { exactId: true });
  const patches = planMakerReferences(await observe());
  assert.equal(patches.length, 2);
  for (const patch of patches) {
    confirmed(await save(patch));
    const reloaded = await get("workshop", patch.id);
    assert.deepEqual(selected(reloaded.item, "hosts"), patch.references.hosts);
    assert.deepEqual(selected(reloaded.item, "venue"), patch.references.venue);
    matches.find((match) => match.id === patch.id).revision = reloaded._rev;
  }
  assert.deepEqual(planMakerReferences(await observe()), []);
  const [first, second] = patches;
  assert.deepEqual(first.references.venue, second.references.venue);
  assert.equal(first.references.hosts.length, 2);
  assert.equal(second.references.hosts.length, 2);
  assert.equal(first.references.hosts[0], second.references.hosts[1]);
  const alternative = (type) =>
    matches.find(
      (m) =>
        source.rows.some((r) => r.type === type && r.id === m.wordpressId) &&
        ![...first.references.hosts, ...first.references.venue].includes(m.id),
    ).id;
  const edited = {
    venue: [alternative("venue")],
    hosts: [alternative("maker")],
  };
  const prior = await get("workshop", first.id);
  confirmed(await save({ id: first.id, _rev: prior._rev, references: edited }));
  const stale = await save({ ...first, _rev: prior._rev });
  assert.equal(stale.success, false);
  assert.equal(stale.error.code, "CONFLICT");
  const changed = await observe();
  assert.throws(() => planMakerReferences(changed), /changed/);
  const current = await get("workshop", first.id);
  matches.find((m) => m.id === first.id).revision = current._rev;
  const reviewed = await observe();
  assert.throws(() => planMakerReferences(reviewed), /existing/);
  const directory = confirmed(
    await handleContentList(db, "workshop", { status: "draft" }),
  );
  assert.equal(directory.items.length, 2);
  for (const row of directory.items) {
    const { item } = await get("workshop", row.id);
    const expected = row.id === first.id ? edited : second.references;
    assert.deepEqual(selected(item, "venue"), expected.venue);
    assert.deepEqual(selected(item, "hosts"), expected.hosts);
  }
  console.log(
    JSON.stringify(
      {
        wordpress: source.wordpress,
        acf: source.acf,
        localOnly: true,
        collections: result.collections.created,
        entries: source.rows.length,
        patches,
        edited,
        retry: 0,
        staleRejected: true,
        ownerSelectionPreserved: true,
        workshops: directory.items.length,
      },
      null,
      2,
    ),
  );
} finally {
  await db.destroy();
}
