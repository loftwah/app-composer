import { mkdtempSync, copyFileSync, rmSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const cwd = mkdtempSync(join(tmpdir(), "blood-unicode-"));
try {
  const src = readFileSync(process.argv[2], "utf8");
  assert.equal(
    createHash("sha256").update(src).digest("hex"),
    "5019ffd530751a741900c849c0e010332f142a3612234639bd200b82138a87db",
  );
  for (const name of ["package.blood", "unicode.blood", "table.blood"])
    copyFileSync(join(import.meta.dirname, "native", name), join(cwd, name));
  copyFileSync(
    join(import.meta.dirname, "conformance.blood"),
    join(cwd, "main.blood"),
  );
  execFileSync(
    process.env.BLOOD ? resolve(process.env.BLOOD) : "blood",
    ["build", "--release", "-o", "verify"],
    { cwd },
  );
  const inputs = [],
    expected = [];
  for (const line of src.split("\n")) {
    if (!/^[0-9A-F]/.test(line)) continue;
    const cols = line
      .split(";")
      .slice(0, 5)
      .map((s) =>
        String.fromCodePoint(
          ...s
            .trim()
            .split(" ")
            .map((x) => parseInt(x, 16)),
        ),
      );
    inputs.push(...cols);
    expected.push(cols[1], cols[1], cols[1], cols[3], cols[3]);
  }
  assert.equal(inputs.length, 100170);
  const out = execFileSync(join(cwd, "verify"), [], {
    cwd,
    input: inputs.map((x) => JSON.stringify(x)).join("\n") + "\n",
    encoding: "utf8",
    maxBuffer: 3e7,
    timeout: 30000,
  })
    .trimEnd()
    .split("\n");
  assert.equal(out.length, inputs.length);
  expected.forEach((x, i) =>
    assert.equal(JSON.parse(out[i]), x, "NFC column check " + i),
  );
  // Cross-check all valid single scalars separately against the pinned Node ICU.
  assert.equal(process.versions.unicode, "17.0");
  let count = 0;
  for (let base = 0; base < 0x110000; base += 65536) {
    const points = [];
    for (let c = base; c < base + 65536; c++) {
      if (c < 0xd800 || c > 0xdfff) points.push(String.fromCodePoint(c));
    }
    const actual = execFileSync(join(cwd, "verify"), [], {
      cwd,
      input: points.map((c) => JSON.stringify(c)).join("\n") + "\n",
      encoding: "utf8",
      maxBuffer: 3e7,
      timeout: 30000,
    })
      .trimEnd()
      .split("\n");
    assert.equal(actual.length, points.length);
    points.forEach((c, i) =>
      assert.equal(
        JSON.parse(actual[i]),
        c.normalize("NFC"),
        "U+" + c.codePointAt(0).toString(16),
      ),
    );
    count += points.length;
  }
  assert.equal(count, 1112064);
  console.log({
    singleScalars: count,
    version: "17.0.0",
    rows: inputs.length / 5,
    passed: inputs.length,
  });
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
