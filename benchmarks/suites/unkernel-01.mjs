import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { check } from "./_checks.mjs";
import records from "../unkernel/observations.json" with { type: "json" };

export const id = "unkernel-01";
export const name = "Dock Drop inside browser Linux";
const sha = (data) => createHash("sha256").update(data).digest("hex");
const native =
  "4e7cbdede550b35c2db1711894a3abaaaea3e305dba2dafd0caf6ba774eec7d3";

export function run() {
  return verify(records);
}
export function verify(data) {
  const paired = () =>
    assert.deepEqual(
      data.map((r) => r.engine),
      ["chromium", "webkit"],
    );
  return [
    check(
      "inputs",
      "Two browser runs with the same script and lockfile",
      () => {
        paired();
        const script = sha(
          readFileSync(new URL("../unkernel/replay.mjs", import.meta.url)),
        );
        for (const r of data) {
          assert.equal(r.script, script);
          assert.equal(r.lock, data[0].lock);
          assert.match(r.lock, /^[0-9a-f]{64}$/);
          assert.match(r.system[0], /aarch64/);
          assert.equal(r.node, "v24.24.0");
          assert.ok(r.ranges > 0 && r.bytes > 0);
          assert.ok(r.noCache && r.locked);
          assert.deepEqual(
            r.rows.map((x) => x.exit),
            [0, 0, 0, 0, 0, 0, 1, 0, 0, 124],
          );
        }
        return "An empty cache refused the first install. Both production-only installs succeeded with the supplied lockfile.";
      },
    ),
    check("build", "Build twice and refuse a malformed route", () => {
      paired();
      for (const r of data) {
        assert.equal(r.testCount, 18);
        assert.equal(sha(r.output), native);
        assert.equal(r.repeat, r.output);
        assert.equal(r.rejected, true);
        assert.equal(r.afterBad, r.output + native + "  dist/default.js\n");
      }
      return "Each guest passed 18 tests. Both kept the exact native route bytes after rejection.";
    }),
    check("worker", "Read back the route twice from workerd", () => {
      paired();
      for (const r of data) {
        assert.match(r.workerd, /^workerd 2026-12-17/);
        assert.equal(r.preview.length, 2);
        for (const p of r.preview) {
          assert.equal(p.status, 200);
          assert.equal(
            "export default " + JSON.stringify(p.route) + ";\n",
            r.output,
          );
        }
        assert.equal(r.stop, 124);
      }
      return "Four HTTP 200 responses from the guest loopback matched North Pier. Both timed servers exited.";
    }),
  ];
}
