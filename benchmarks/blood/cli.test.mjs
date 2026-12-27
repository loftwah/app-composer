import { deepStrictEqual, equal } from "node:assert";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fixture } from "./golden.mjs";

function run(input, status) {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./cli.mjs", import.meta.url))],
    { input },
  );
  equal(result.status, status, result.stderr.toString());
  return result.stdout
    .toString()
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
}
const series = JSON.stringify(fixture);
const score = { rounds: [1, 2, 3, 3], totals: [0, 1, 1, 2], winner: 3 };
test("retain record order and flush an unterminated last line", () => {
  const rows = run((series + "\r\n").repeat(9999) + series, 0);
  equal(rows.length, 10000);
  for (const row of rows) deepStrictEqual(row, score);
});
test("recover after corrupt bytes, invalid draws and huge lines", () => {
  const data = Buffer.concat([
    Buffer.from([255, 10]),
    Buffer.from(
      " ".repeat(1048577) +
        "\n" +
        JSON.stringify({ ...fixture, draws: [1, 2, 3, 0] }) +
        "\n" +
        series +
        "\n",
    ),
  ]);
  deepStrictEqual(run(data, 1), [
    { error: "json" },
    { error: "size" },
    { error: "ineligible" },
    score,
  ]);
});

test("the running tally agrees with Spin on complete and rejected games", async () => {
  const { running } = await import("./running.ts");
  const { replay } = await import("./replay.ts");
  const { workloads, correctness, labels } = await import("./workloads.mjs");
  const groups = workloads();
  for (const record of [
    ...correctness(groups),
    ...labels,
    ...Object.values(groups).flat(),
  ]) {
    deepStrictEqual(running(record), replay(record));
  }
});
