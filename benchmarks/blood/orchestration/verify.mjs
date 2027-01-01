import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hash } from "node:crypto";
const files = process.argv.slice(2);
const digest = hash(
  "sha256",
  Array.from(
    { length: 886 },
    (_, i) => "job-" + String(i * 37).padStart(5, "0") + "\n",
  ).join(""),
);
const states = {
  analyse: "complete",
  missing: "missing",
  denied: "denied",
  cancel: "cancelled",
  timeout: "timeout",
};
function range(samples) {
  const sorted = samples.sort((a, b) => a - b).map((x) => x.toFixed(2));
  return (
    sorted[Math.floor(sorted.length / 2)] +
    " [" +
    sorted[0] +
    ", " +
    sorted.at(-1) +
    "]"
  );
}
const cold = [];
for (const file of files.length
  ? files
  : [
      "proof/ui-app4.json",
      "proof/matrix-test4.json",
      "proof/ui-app5.json",
      "proof/matrix-warm1.json",
    ]) {
  const { mode, receipts } = JSON.parse(readFileSync(file));
  assert(["ui", "matrix"].includes(mode));
  const scenarios =
    mode === "ui"
      ? ["analyse"]
      : [
          "analyse",
          "missing",
          "timeout",
          "cancel",
          "denied",
          "analyse",
          "analyse",
        ];
  const interrupted = !files.length && file === "proof/matrix-test4.json";
  assert.equal(receipts.length, interrupted ? 11 : scenarios.length * 2);
  if (!files.length && (interrupted || mode === "ui"))
    cold.push(...receipts.slice(0, 2));
  assert.equal(new Set(receipts.map((r) => r.input.id)).size, receipts.length);
  for (const [i, row] of receipts.entries()) {
    const { outcome, input, trace, native } = row;
    assert.equal(input.scenario, scenarios[Math.floor(i / 2)]);
    assert.equal(input.route, ["direct", "effect", "effect", "direct"][i % 4]);
    assert.equal(outcome.state, states[input.scenario]);
    assert.equal(row.duplicate, "same receipt, second claim refused");
    assert(row.endToEndMs >= row.ms && row.ms > 0);
    if (input.scenario === "denied") {
      assert.equal(native, null);
      assert.deepEqual(trace, ["claimed", "scope refused", "recorded"]);
    } else {
      assert.deepEqual(trace, [
        "claimed",
        "scope matched",
        "ssh",
        outcome.state,
        "recorded",
      ]);
      assert(native.ms > 0 && native.rssKiB >= 0);
      if (input.scenario === "analyse")
        assert.deepEqual(outcome, { state: "complete", count: 886, digest });
    }
    console.log(input.id, trace.join(" -> "), outcome.count ?? "");
  }
  if (interrupted) {
    console.log("Cold run interrupted after 11 receipts");
    continue;
  }
  for (const route of ["direct", "effect"]) {
    const rows = receipts.filter(
      (r) => r.input.route === route && r.input.scenario === "analyse",
    );
    console.log(
      route,
      "round trip ms",
      range(rows.map((r) => r.endToEndMs)),
      "native ms",
      range(rows.map((r) => r.native.ms)),
      "max RSS KiB",
      Math.max(...rows.map((r) => r.native.rssKiB)),
    );
  }
}
if (cold.length) {
  assert.equal(cold.length, 6);
  for (const route of ["direct", "effect"])
    console.log(
      route,
      "paired fresh SSH ms",
      range(
        cold.filter((r) => r.input.route === route).map((r) => r.endToEndMs),
      ),
    );
}
