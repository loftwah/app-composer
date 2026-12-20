import test from "node:test";
import assert from "node:assert/strict";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import {
  createStack,
  publishStack,
  saveStack,
  workspaceForUser,
} from "../src/lib/stacks.mjs";
import {
  approvalPackageForItem,
  sharePackageJson,
} from "../src/lib/share-package.ts";
import { manageShareCalendar } from "../src/lib/share-calendar-admin.ts";
import { studioShareDraft } from "../scripts/studio-share-draft.mjs";
import { zip, unzip } from "../lib/launch-kit/archive.mjs";
import { createHash } from "node:crypto";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const parse = (bytes) => JSON.parse(Buffer.from(bytes).toString("utf8"));

// Exercise Studio's UTF-8 ZIP flag and header checks without a browser decoder.
function pair(revision = 1, title = "Which gear turns faster?") {
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d4948445200000500000002d0",
    "hex",
  );
  const manifest = {
    format: "media-studio-thumbnail-handoff/v1",
    cutSha256: hash("cut"),
    revision,
    preferredPair: "a",
    title,
    alt: "",
    sourceImageSha256: hash("still"),
    thumbnail: {
      width: 1280,
      height: 720,
      file: "thumbnail.png",
      bytes: png.length,
      sha256: hash(png),
    },
  };
  const bytes = Buffer.from(
    zip(
      new Map([
        ["handoff.json", Buffer.from(JSON.stringify(manifest))],
        ["thumbnail.png", png],
        ["title.txt", Buffer.from(title)],
      ]),
    ),
  );
  let pos = bytes.readUInt32LE(bytes.length - 6);
  for (let i = 0; i < 3; i++) {
    bytes.writeUInt16LE(2048, bytes.readUInt32LE(pos + 42) + 6);
    bytes.writeUInt16LE(2048, pos + 8);
    pos += 46 + bytes.readUInt16LE(pos + 28);
  }
  return bytes;
}
const origin = "https://composer.loftwah.com";
const schema = [
  "0003_stacks.sql",
  "0004_stack_publications.sql",
  "0031_share_calendar.sql",
  "0032_share_calendar_packages.sql",
  "0034_share_approvals.sql",
  "0035_bluesky_deliveries.sql",
  "0037_portfolio_no_stack.sql",
  "0039_share_x_export_caption.sql",
  "0038_queue_presets.sql",
  "0058_studio_share_handoffs.sql",
]
  .map(migration)
  .join("\n");
const owner = { id: "fictional-calendar-owner", role: 20 };
const other = { id: "fictional-calendar-other", role: 20 };
function sample(name, description = "A published stack for the calendar.") {
  return {
    version: 1,
    name,
    description,
    theme: "midnight",
    instances: [
      {
        id: "fictional-calendar-instance",
        app: "hello",
        label: "Hello World",
      },
    ],
  };
}

async function seeded(db, user = owner, name = "Calendar example") {
  const workspace = await workspaceForUser(db, user);
  const draft = await createStack(db, workspace.id, name);
  const saved = await saveStack(
    db,
    workspace.id,
    draft.id,
    sample(name),
    draft.revision,
  );
  const published = await publishStack(
    db,
    workspace.id,
    saved.id,
    saved.revision,
  );
  return { workspace, stack: published };
}

function input(db, user, value, method = "POST", workspace) {
  const read = method === "GET";
  return manageShareCalendar(
    {
      user,
      input: { ...value, ...(workspace ? { workspace } : {}) },
      request: new Request(
        origin +
          "/_emdash/api/plugins/composer-stacks/" +
          (read ? "shareCalendarRead" : "shareCalendarWrite"),
        {
          method,
          headers: read
            ? {}
            : {
                Origin: origin,
                "X-EmDash-Request": "1",
                "Content-Type": "application/json",
              },
        },
      ),
    },
    { DB: db, PUBLIC_ORIGIN: origin },
  );
}

const read = (db, user = owner, workspace) =>
  input(db, user, { action: "list" }, "GET", workspace);
const write = (db, user, value, workspace) =>
  input(db, user, value, "POST", workspace);

test("an exact Studio pair stays attached to the local packet when a newer draft is prepared", async () => {
  const db = sqliteD1({ schema });
  try {
    const { workspace, stack } = await seeded(db);
    const build = (source) =>
      studioShareDraft(source, workspace.id, stack.id, "linkedin");
    const source = pair();
    const packet = await build(source);
    const files = unzip(packet);
    assert.deepEqual(Buffer.from(files.get("studio.zip")), Buffer.from(source));
    const receipt = parse(files.get("receipt.json"));
    const command = parse(files.get("calendar-create.json"));
    assert.equal(receipt.sourceSha256, hash(source));
    assert.equal(
      receipt.commandSha256,
      hash(files.get("calendar-create.json")),
    );
    assert.ok(command.destination.endsWith(receipt.sourceSha256));
    assert.equal(command.caption, receipt.title);
    assert.equal((await write(db, other, command)).ok, false);
    const created = await write(db, owner, command);
    assert.equal(created.ok, true);
    const item = created.items[0];
    assert.equal(item.state, "draft");
    const queued = await write(db, owner, {
      action: "save",
      item: item.id,
      expectedRevision: item.revision,
      channel: command.channel,
      destination: command.destination,
      caption: command.caption,
      link: command.link,
      scheduledAt: "2030-11-20T09:30:00.000Z",
    });
    assert.equal(queued.items[0].state, "scheduled");
    const exported = (snapshot) =>
      sharePackageJson(approvalPackageForItem(snapshot, snapshot.items[0]));
    const before = exported(queued);
    assert.ok(before.includes(receipt.sourceSha256));
    const replacement = await build(pair(2, "Count the turns"));
    assert.notEqual(
      parse(unzip(replacement).get("calendar-create.json")).destination,
      command.destination,
    );
    const reopened = await read(db, owner);
    assert.equal(reopened.items.length, 1);
    assert.equal(exported(reopened), before);
    assert.deepEqual(await build(source), packet);
  } finally {
    db.cleanup();
  }
});

test("refuse damaged ZIPs, unsupported channels and a title that changes on save", async () => {
  const build = (bytes, channel = "facebook") =>
    studioShareDraft(bytes, "workspace-id", "stack-id", channel);
  const broken = pair();
  broken[59] ^= 1;
  await assert.rejects(build(broken));
  await assert.rejects(build(pair(), "bluesky"));
  await assert.rejects(build(pair(1, " trim")));
  await assert.rejects(build(pair(1, "a".repeat(2201))));
});

test("lost Studio reply reopens one draft, never revives a deletion or exposes a different author's retry", async () => {
  let drop = true;
  const db = sqliteD1({
    schema,
    afterBatch(statements) {
      if (
        drop &&
        statements.some((s) =>
          s.sql.includes("INSERT INTO creator_studio_share_handoffs"),
        )
      ) {
        drop = false;
        throw Error("lost response after commit");
      }
    },
  });
  try {
    const { workspace, stack } = await seeded(db);
    const files = unzip(
      await studioShareDraft(pair(), workspace.id, stack.id, "facebook"),
    );
    const command = parse(files.get("calendar-create.json"));
    const send = (extra = {}) => write(db, owner, { ...command, ...extra });
    assert.equal((await send({ channel: "bluesky" })).ok, false);
    assert.equal((await send({ link: origin })).ok, false);
    assert.equal(
      (await send({ scheduledAt: "2030-11-20T09:30:00.000Z" })).ok,
      false,
    );
    assert.equal((await send({ studioSourceSha256: hash("other") })).ok, false);
    assert.equal((await send()).code, "UNAVAILABLE");
    assert.equal(drop, false);
    const first = await send();
    assert.equal(first.items.length, 1);
    const item = first.items[0];
    assert.equal(first.changed, item.id);
    const retry = await send({ caption: "Do not replace this caption." });
    assert.deepEqual(retry.items, first.items);
    await db
      .prepare(
        "INSERT INTO creator_members (workspace_id,user_id,role) VALUES (?,?,'owner')",
      )
      .bind(workspace.id, other.id)
      .run();
    const conflict = await write(db, other, command);
    assert.equal(conflict.code, "CONFLICT");
    assert.equal(conflict.items, undefined);
    assert.equal(
      (
        await write(db, owner, {
          action: "delete",
          item: item.id,
          expectedRevision: item.revision,
        })
      ).ok,
      true,
    );
    assert.equal((await send()).code, "CONFLICT");
    assert.equal((await read(db, owner)).items.length, 0);
    assert.deepEqual(
      await db
        .prepare("SELECT item_id FROM creator_studio_share_handoffs")
        .first(),
      { item_id: null },
    );
    await db
      .prepare("DELETE FROM creator_workspaces WHERE id=?")
      .bind(workspace.id)
      .run();
    assert.equal(
      await db.prepare("SELECT * FROM creator_studio_share_handoffs").first(),
      null,
    );
  } finally {
    db.cleanup();
  }
});

test("same package races converge and explicit edits survive a retry", async () => {
  const db = sqliteD1({ schema });
  try {
    const { workspace, stack } = await seeded(db);
    const command = parse(
      unzip(
        await studioShareDraft(pair(), workspace.id, stack.id, "linkedin"),
      ).get("calendar-create.json"),
    );
    const send = () => write(db, owner, command);
    const [first, second] = await Promise.all([send(), send()]);
    assert.equal(first.items.length, 1);
    assert.equal(first.changed, second.changed);
    const edited = await write(db, owner, {
      action: "save",
      item: first.changed,
      expectedRevision: 1,
      caption: "Owner edit",
      destination: "Launch",
      channel: "linkedin",
      link: "",
    });
    assert.equal(edited.items[0].revision, 2);
    assert.deepEqual((await send()).items, edited.items);
  } finally {
    db.cleanup();
  }
});
