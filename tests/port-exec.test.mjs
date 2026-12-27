import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  unlinkSync,
  readdirSync,
  symlinkSync,
  linkSync,
  lstatSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { audit } from "../benchmarks/port/exec/index.mjs";

const entry = fileURLToPath(
  new URL("../benchmarks/port/exec/index.mjs", import.meta.url),
);
test("PORT-EXEC-01 compares the same task, rolls back partial sync and recovers exact bytes", async () => {
  const rows = await audit();
  assert.deepEqual(
    rows.map((r) => r.id),
    [
      "exec-isolate",
      "exec-node",
      "exec-tools",
      "exec-recovery",
      "exec-install",
    ],
  );
  for (const row of rows) {
    assert.ok(
      row.status === "pass" ||
        (row.id === "exec-tools" && row.status === "blocked"),
    );
    assert.ok(row.detail.length < 180);
  }
});

test("preview has no side effects and a kept result reopens across processes", () => {
  const dir = mkdtempSync(join(tmpdir(), "composer-port-test-"));
  function cli(...args) {
    return JSON.parse(
      execFileSync(process.execPath, [entry, ...args], {
        cwd: dir,
        timeout: 12000,
        env: {
          HOME: dir,
          TMPDIR: dir,
          PATH: "/usr/bin:/bin",
          PORT_TEST_CREDENTIAL: "sentinel",
        },
        stdio: "pipe",
      }),
    );
  }
  try {
    const plan = cli("preview");
    assert.equal(plan.providerCalls, 0);
    assert.deepEqual(readdirSync(dir), []);
    const { id, handoff, blocked } = cli("keep");
    assert.deepEqual(
      blocked.map((x) => x.status),
      ["blocked", "blocked"],
    );
    const file = join(dir, "port-exec-" + id + ".json");
    const bytes = readFileSync(file);
    assert.equal(bytes.includes("sentinel"), false);
    assert.deepEqual(cli("reopen", id).handoff, handoff);
    assert.equal(cli("replay", id).verified, id);
    assert.deepEqual(readFileSync(file), bytes);
    assert.equal(cli("reopen", id).source, plan.source);
    assert.throws(() => cli("remove", "../other"));
    assert.throws(() => cli("remove", id.slice(0, 8)));
    assert.throws(() => cli("remove"));
    writeFileSync(file, Buffer.concat([bytes, Buffer.from("\n")]));
    assert.throws(() => cli("remove", id));
    assert.equal(lstatSync(file).size, bytes.length + 1);
    const protectedFile = join(dir, "other.json");
    writeFileSync(protectedFile, bytes);
    unlinkSync(file);
    if (process.platform !== "win32") {
      symlinkSync(protectedFile, file);
      assert.throws(() => cli("remove", id));
      unlinkSync(file);
    }
    linkSync(protectedFile, file);
    assert.throws(() => cli("remove", id));
    unlinkSync(file);
    writeFileSync(file, bytes);
    assert.deepEqual(cli("remove", id), { removed: id });
    assert.throws(() => cli("reopen", id));
    assert.deepEqual(readFileSync(protectedFile), bytes);
    assert.deepEqual(readdirSync(dir), ["other.json"]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
