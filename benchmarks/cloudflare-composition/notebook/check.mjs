import { createDialect } from "emdash/db/sqlite";
import { runMigrations } from "emdash/db";
import {
  applySeed,
  handleContentCreate,
  handleContentUpdate,
  handleContentGet,
  SchemaRegistry,
} from "emdash";
import { createRequire } from "node:module";
import { emdashSeed } from "../../../lib/content-model/index.mjs";
import { contentProjectFiles } from "../../../lib/content-model/project.mjs";
const { Kysely } = await import(
  createRequire(import.meta.resolve("emdash")).resolve("kysely")
);
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { membership, requireCapability } from "../../../src/lib/stacks.mjs";
import { withHandoffs } from "../../operations/computer/handoff.mjs";

const { model, entries, extra } = JSON.parse(
  readFileSync(new URL("brief.json", import.meta.url)),
);
const v2 = { ...model, fields: [...model.fields, extra] };
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const config = {
  projects: ["lantern", "bell"],
  path: "benchmarks/cloudflare-composition/notebook/brief.json",
  app: "private-notes",
  summary: "A private project notebook with one optional location.",
  change: {
    kind: "actions",
    summary: "Add a place to the project notebook.",
    actions: [
      {
        op: "create",
        target: "notes.place",
        detail:
          "Add an optional Place field without replacing the existing draft.",
      },
    ],
  },
};
const success = (result) => {
  assert(result.success, result.error?.message);
  assert.equal(result.data.item.status, "draft");
  return result.data;
};
async function database(files, run) {
  const db = new Kysely({ dialect: createDialect({ url: ":memory:" }) });
  try {
    await runMigrations(db);
    await applySeed(db, JSON.parse(files["seed/seed.json"]));
    await run(db);
  } finally {
    await db.destroy();
  }
}

await withHandoffs(async (jobs, f) => {
  const [a, b] = jobs;
  f.sqlite
    .prepare(
      "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,?)",
    )
    .run(a.workspace, b.owner.id, "viewer");
  for (const [index, project] of jobs.entries()) {
    const start = performance.now();
    const { workspace, owner } = project;
    const other = jobs[1 - index];
    const source = contentProjectFiles(model).files;
    await database(source, async (db) => {
      const requireRole = async (actor, operation) =>
        requireCapability(
          await membership(f.db, workspace, actor.id),
          operation,
        );
      const create = async (actor) => {
        await requireRole(actor, "save");
        return success(
          await handleContentCreate(db, "notes", { data: entries[index] }),
        );
      };
      const note = await create(owner);
      const read = async (actor) => {
        await requireRole(actor, "read");
        return success(await handleContentGet(db, "notes", note.item.id));
      };
      const reopened = await read(owner);
      assert.deepEqual(reopened.item.data, entries[index]);
      const firstReadMs = Math.round(performance.now() - start);
      const edited = {
        ...entries[index],
        body: entries[index].body + " Check again on Friday.",
      };
      const save = async (actor, rev, data) => {
        await requireRole(actor, "save");
        return handleContentUpdate(db, "notes", note.item.id, {
          _rev: rev,
          data,
        });
      };
      if (index === 0)
        assert.deepEqual((await read(other.owner)).item.data, entries[index]);
      else await assert.rejects(read(other.owner), { code: "FORBIDDEN" });
      await assert.rejects(save(other.owner, note._rev, edited), {
        code: "FORBIDDEN",
      });
      await assert.rejects(project.authorise(other.workspace), {
        code: "PROPOSAL_NOT_FOUND",
      });
      const updated = success(await save(owner, note._rev, edited));
      assert.equal(
        (await save(owner, note._rev, entries[index])).error.code,
        "CONFLICT",
      );
      // Execute the approved local change once, with the owner in control.
      await requireRole(owner, "save");
      await project.authorise(workspace);
      const next = contentProjectFiles(v2).files;
      await new SchemaRegistry(db).createField(
        "notes",
        emdashSeed(v2).collections[0].fields.at(-1),
      );
      const current = await read(owner);
      assert.equal(current.item.data.body, edited.body);
      assert.equal(current.item.data.title, edited.title);
      assert.equal(current._rev, updated._rev);
      const final = { ...edited, place: "Hall " + (index + 1) };
      success(await save(owner, current._rev, final));
      await project.revoke();
      await assert.rejects(project.authorise(workspace), {
        code: "GRANT_REVOKED",
      });
      const payload = JSON.stringify({
        source: Object.fromEntries(
          Object.entries(next).map(([path, file]) => [
            path,
            Buffer.from(file).toString("base64"),
          ]),
        ),
        data: (await read(owner)).item.data,
      });
      const restored = JSON.parse(payload);
      assert.deepEqual(restored.data, final);
      restored.source = Object.fromEntries(
        Object.entries(restored.source).map(([path, file]) => [
          path,
          Buffer.from(file, "base64"),
        ]),
      );
      assert.deepEqual(Object.keys(restored.source), Object.keys(next));
      for (const [path, file] of Object.entries(next))
        assert.deepEqual(restored.source[path], Buffer.from(file));
      assert.notEqual(hash(source), hash(next));
      await database(restored.source, async (fresh) => {
        const copy = success(
          await handleContentCreate(fresh, "notes", { data: restored.data }),
        );
        const independent = success(
          await handleContentGet(fresh, "notes", copy.item.id),
        );
        assert.deepEqual(independent.item.data, final);
        console.log(
          JSON.stringify({
            project: config.projects[index],
            firstReadMs,
            v1: hash(source),
            v2: hash(next),
            data: hash(final),
            bytes: Buffer.byteLength(payload),
            draft: true,
          }),
        );
      });
    });
  }
}, config);
