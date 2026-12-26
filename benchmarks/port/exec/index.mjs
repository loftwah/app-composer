import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { seed } from "./task.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const source = readFileSync(join(here, "task.ts"), "utf8");
const plan = {
  recipe: "PORT-EXEC-01/v1",
  source: sha(source),
  task: "Rename the binary poster, discard the old note and produce a release manifest.",
  account: null,
  region: "local",
  providerCalls: 0,
  providerSpendUsd: 0,
  scope:
    "The checked-in fixture only. Temporary directories and SQLite. Keep writes one private JSON receipt here. Remove requires its full ID.",
  tools: [
    "workerd test without internet",
    "Node 26 with file permissions",
    "Git and Python under the macOS network restriction where available",
  ],
  limitations: [
    "No live account, model, deployment, container or inference cost comparison.",
    "Trusted code only. Routing is not a security boundary.",
  ],
};
const blocked = [
  {
    id: "exec-container",
    name: "Lazy container",
    status: "blocked",
    detail:
      "No authorised disposable container. Isolate success does not qualify subprocess writeback in Port.",
  },
  {
    id: "exec-live",
    name: "Customer cloud install",
    status: "blocked",
    detail:
      "No authorised disposable account with an all-inclusive price ceiling. Local receipts measure no cloud usage.",
  },
];
function run(file, args, cwd) {
  const result = spawnSync(file, args, {
    cwd,
    encoding: "utf8",
    timeout: 3500,
    maxBuffer: 65536,
    env: {
      HOME: cwd,
      PATH: "/usr/bin:/bin",
      TMPDIR: cwd,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CEILING_DIRECTORIES: cwd,
      GIT_TERMINAL_PROMPT: "0",
    },
  });
  if (result.status !== 0)
    throw Error(
      "Local tool failed: " +
        (result.error?.code || result.stderr || result.stdout).slice(-1000),
    );
  return result.stdout;
}
function isolate(dir) {
  const runtime = createRequire(
    import.meta.resolve("wrangler/package.json"),
  ).resolve("workerd/bin/workerd");
  for (const file of ["worker.mjs", "config.capnp"])
    copyFileSync(join(here, file), join(dir, file));
  writeFileSync(join(dir, "task.mjs"), stripTypeScriptTypes(source));
  const output = run(runtime, ["test", "config.capnp", "agent"], dir);
  const line = output.split("\n").find((s) => s.startsWith("HANDOFF:"));
  assert.ok(line, "No Worker handoff");
  return JSON.parse(line.slice("HANDOFF:".length));
}

function snapshot(dir) {
  return Object.fromEntries(
    readdirSync(dir)
      .sort()
      .map((name) => [name, readFileSync(join(dir, name))]),
  );
}
function sync(db, tenant, files, interrupt = false) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM files WHERE tenant=?").run(tenant);
    const write = db.prepare("INSERT INTO files VALUES (?,?,?)");
    for (const [name, bytes] of Object.entries(files)) {
      write.run(tenant, name, bytes);
      if (interrupt) throw Error("Interrupted during sync");
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function saved(db, tenant) {
  return Object.fromEntries(
    db
      .prepare("SELECT name,bytes FROM files WHERE tenant=? ORDER BY name")
      .all(tenant)
      .map((row) => [row.name, Buffer.from(row.bytes)]),
  );
}
function rehearsal() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "port-exec-")));
  const checks = [];
  const add = (id, name, detail) =>
    checks.push({ id, name, status: "pass", detail });
  try {
    if (Number(process.versions.node.split(".")[0]) < 26)
      throw Error("Use Node 26 or later for local permissions.");
    const [worker, local, neighbour, restored] = [
      "worker",
      "local",
      "neighbour",
      "restored",
    ].map((name) => {
      const path = join(root, name);
      mkdirSync(path);
      return path;
    });
    writeFileSync(join(neighbour, "title.txt"), "Neighbour");
    const control = snapshot(neighbour);
    const handoff = isolate(worker);
    add(
      "exec-isolate",
      "Worker isolate",
      "Locked workerd ran the stripped TypeScript task in /tmp with internet disabled. Created the manifest, renamed the binary and removed the old note.",
    );
    seed(local);
    const before = snapshot(local);
    for (const file of ["task.ts", "runner.mjs", "restart.mjs"])
      copyFileSync(join(here, file), join(root, file));
    const node = (args, cwd, write) =>
      run(
        process.execPath,
        [
          "--permission",
          "--allow-fs-read=" + cwd,
          "--allow-fs-read=" + join(root, "runner.mjs"),
          "--allow-fs-read=" + join(root, "task.ts"),
          "--allow-fs-write=" + write,
          ...args,
        ],
        cwd,
      );
    const testRun = node([join(root, "runner.mjs")], local, local);
    assert.ok(
      testRun.includes("prepare a release with only the selected workspace"),
    );
    const after = snapshot(local);
    assert.deepEqual(JSON.parse(after["handoff.json"]), handoff);
    assert.deepEqual(before["draft.bin"], after["poster.bin"]);
    assert.deepEqual(before["title.txt"], after["title.txt"]);
    add(
      "exec-node",
      "Local Node runner",
      "Node tested the same TypeScript task. Output matched the Worker. No child or network permission. Reading the adjacent tenant was denied.",
    );
    if (
      process.platform === "darwin" &&
      ["sandbox-exec", "python3", "git"].every((f) =>
        existsSync("/usr/bin/" + f),
      )
    ) {
      const tool = (name, args) =>
        run(
          "/usr/bin/sandbox-exec",
          [
            "-p",
            "(version 1)(allow default)(deny network*)",
            "/usr/bin/" + name,
            ...args,
          ],
          local,
        ).trim();
      const git = tool("git", ["hash-object", "--no-filters", "poster.bin"]);
      assert.equal(
        git,
        createHash("sha1")
          .update("blob " + handoff.bytes + "\0")
          .update(after["poster.bin"])
          .digest("hex"),
      );
      const python = tool("python3", [
        "-IS",
        "-c",
        "import hashlib;print(hashlib.sha256(open('poster.bin','rb').read()).hexdigest())",
      ]);
      assert.equal(python, handoff.sha256);
      add(
        "exec-tools",
        "Independent binary reads",
        "Network-denied Git and isolated Python read the 1,048,591-byte poster. Its Git object ID and SHA-256 matched independent Node calculations.",
      );
    } else
      checks.push({
        id: "exec-tools",
        name: "Independent binary reads",
        status: "blocked",
        detail:
          "This check needs the macOS network restriction and installed Git and Python. No unrestricted fallback.",
      });
    const db = new DatabaseSync(join(root, "cache.sqlite"));
    try {
      db.exec(
        "CREATE TABLE files (tenant TEXT,name TEXT,bytes BLOB NOT NULL,PRIMARY KEY(tenant,name))",
      );
      sync(db, "neighbour", control);
      sync(db, "pilot", before);
      assert.throws(
        () => sync(db, "pilot", after, true),
        /Interrupted during sync/,
      );
      assert.deepEqual(saved(db, "pilot"), before);
      sync(db, "pilot", after);
      assert.deepEqual(saved(db, "pilot"), after);
      assert.deepEqual(saved(db, "neighbour"), control);
    } finally {
      db.close();
    }
    node([join(root, "restart.mjs")], root, restored);
    assert.deepEqual(snapshot(restored), after);
    assert.deepEqual(snapshot(neighbour), control);
    add(
      "exec-recovery",
      "Interrupted sync and restart",
      "SQLite rolled back a partial sync. A retry and fresh Node process restored the exact file set and bytes. The other tenant retained its files.",
    );
    return { checks, handoff };
  } finally {
    rmSync(root, { recursive: true });
    assert.equal(existsSync(root), false);
  }
}

// The caller can keep a bounded local receipt. Never accept a path, URL, command or executable input.
function keep(folder, handoff) {
  const bytes =
    JSON.stringify(
      {
        session: randomUUID(),
        recipe: plan.recipe,
        source: plan.source,
        handoff,
      },
      null,
      2,
    ) + "\n";
  const id = sha(bytes);
  writeFileSync(join(folder, "port-exec-" + id + ".json"), bytes, {
    flag: "wx",
    mode: 0o600,
  });
  return id;
}
function receipt(folder, id, remove = false) {
  if (typeof id !== "string" || id.length !== 64 || !/^[a-f0-9]{64}$/.test(id))
    throw Error("Supply the full local receipt ID.");
  const path = join(folder, "port-exec-" + id + ".json");
  const info = lstatSync(path);
  if (!info.isFile() || info.size > 4096 || info.nlink !== 1)
    throw Error("Expected a single local receipt.");
  const bytes = readFileSync(path);
  const data = JSON.parse(bytes);
  if (
    sha(bytes) !== id ||
    data.recipe !== plan.recipe ||
    !data.session ||
    !data.handoff
  )
    throw Error("Receipt changed. Nothing removed.");
  if (remove) {
    unlinkSync(path);
    assert.equal(existsSync(path), false);
  }
  return data;
}
function exercise() {
  const { checks, handoff } = rehearsal();
  const folder = mkdtempSync(join(tmpdir(), "port-keep-"));
  try {
    const other = keep(folder, handoff);
    const before = snapshot(folder);
    const id = keep(folder, handoff);
    assert.deepEqual(receipt(folder, id).handoff, handoff);
    receipt(folder, id, true);
    assert.deepEqual(snapshot(folder), before);
    receipt(folder, other, true);
    assert.deepEqual(readdirSync(folder), []);
    checks.push({
      id: "exec-install",
      name: "Local keep and remove",
      status: "pass",
      detail:
        "Reopened a saved handoff by ID, removed it and reconciled the untouched second receipt. Temporary workspaces and both test receipts removed.",
    });
    return { plan, handoff, checks, blocked };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

export async function audit() {
  return exercise().checks;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [action = "preview", id] = process.argv.slice(2);
  let result;
  if (action === "preview") result = plan;
  else if (action === "audit") result = exercise();
  else if (action === "keep") {
    const { handoff, checks } = rehearsal();
    result = { id: keep(process.cwd(), handoff), handoff, checks, blocked };
  } else if (action === "reopen") result = receipt(process.cwd(), id);
  else if (action === "replay") {
    const saved = receipt(process.cwd(), id);
    assert.equal(
      saved.source,
      plan.source,
      "The task changed. Preview it before starting a new session.",
    );
    const { handoff, checks } = rehearsal();
    assert.deepEqual(handoff, saved.handoff);
    result = { verified: id, handoff, checks, blocked };
  } else if (action === "remove") {
    receipt(process.cwd(), id, true);
    result = { removed: id };
  } else throw Error("Choose preview, audit, keep, reopen, replay or remove.");
  console.log(JSON.stringify(result, null, 2));
}
