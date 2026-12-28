import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import data from "../amber/observations.json" with { type: "json" };
import { check } from "./_checks.mjs";

export const id = "amber-01";
export const name = "Local media approval recovery";
export function run() {
  return verify(data);
}
export function verify(record) {
  const lanes = ["amber", "explicit", "workflow", "replay"];
  const scenarios = [
    "clean",
    "restart",
    "beforeWrite",
    "afterEffect",
    "revoked",
    "cancelled",
    "expired",
    "wrongTenant",
    "stale",
    "delayed",
  ];
  return [
    check("provenance", "Frozen harness and complete seed pairs", () => {
      for (const [key, file] of [
        ["worker", "worker.mjs"],
        ["runner", "run.mjs"],
      ]) {
        const hash = createHash("sha256")
          .update(readFileSync(new URL("../amber/" + file, import.meta.url)))
          .digest("hex");
        assert.equal(record[key], hash);
      }
      assert.equal(record.rows.length, 120);
      assert.equal(record.groupCpuMs.length, 13);
      return "120 local workerd records from the pinned harness.";
    }),
    ...lanes.map((lane) =>
      check(lane, lane + " approvals and read-only briefs", () => {
        const rows = record.rows.filter((r) => r.lane === lane);
        assert.equal(rows.length, 30);
        for (let seed = 1; seed <= 30; seed++) {
          const row = rows.find((r) => r.seed === seed);
          assert.ok(row, lane + " missing seed " + seed);
          const s = scenarios[(seed - 1) % 10];
          const completes = [
            "clean",
            "restart",
            "beforeWrite",
            "afterEffect",
            "delayed",
          ].includes(s);
          const broken =
            lane === "replay" && ["afterEffect", "beforeWrite"].includes(s);
          assert.equal(row.scenario, s);
          assert.equal(row.brief, true);
          assert.equal(row.completed, completes);
          assert.equal(row.match, completes && !broken);
          assert.equal(
            row.attempts,
            completes ? (s === "afterEffect" ? 2 : 1) : 0,
          );
          assert.equal(
            row.effects,
            completes ? (broken && s === "afterEffect" ? 2 : 1) : 0,
          );
          assert.equal(
            row.injected,
            ["beforeWrite", "afterEffect", "revoked"].includes(s),
          );
          assert.equal(row.rebootMs > 0, s === "restart");
          assert.ok(
            lane === "amber"
              ? row.snapshot > 0 && row.snapshot <= 65536
              : row.snapshot === null,
          );
          assert.ok(row.stored > 0 && row.stored <= 1048576);
          for (const n of [
            row.wallMs,
            row.prepareMs,
            row.resumeMs,
            row.idleMs,
            row.rebootMs,
          ])
            assert.ok(Number.isFinite(n) && n >= 0);
          assert.ok(
            Math.abs(row.wallMs - row.prepareMs - row.idleMs - row.resumeMs) <
              0.03,
          );
        }
        return lane === "replay"
          ? "Caught six changed run IDs and three extra effects."
          : "15 exact approvals, 15 stops and 30 release briefs.";
      }),
    ),
  ];
}
