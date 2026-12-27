import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { readSpinExample, spinExamples } from "../src/lib/spin-examples.mjs";
import { spinDiagnostics } from "../src/lib/spin-record.mjs";
import { spinSupport } from "../src/lib/spin-support.ts";

const build = "ba".repeat(20);
const copy = (data) => JSON.stringify(data, null, 2);
const example = async (name) =>
  spinDiagnostics(
    build,
    await readSpinExample(name),
    "completed",
    true,
    "matched",
  );
const digest = (raw) => createHash("sha256").update(raw).digest("hex");

test("Spin example reports preserve the exact technical summary and its limits", async () => {
  for (const name of Object.keys(spinExamples)) {
    const input = await example(name);
    const result = spinSupport(copy(input), build);
    assert.deepEqual(result.report, input);
    assert.equal(result.fidelity, "reported-summary");
    assert.match(result.limits, /cannot replay the rounds, prove fairness/);
  }
  const input = await example("game-night");
  const open = {
    ...input,
    bestOf: 0,
    status: "open",
    winner: -1,
    animation: "spinning",
    verification: "pending",
  };
  const abandoned = {
    ...open,
    status: "abandoned",
    animation: "abandoned",
    revision: open.spins + 1,
    verification: "unavailable",
  };
  for (const report of [
    open,
    abandoned,
    { ...input, verification: "mismatch" },
  ])
    assert.deepEqual(spinSupport(copy(report), build).report, report);
});

test("private fields, malformed counts, unsupported builds and hidden duplicate keys fail closed", async () => {
  const input = await example("game-night");
  for (const patch of [
    { question: "private" },
    { seed: "private" },
    { entries: ["private"] },
    { build: "ff".repeat(20) },
    { rules: "composer.spin/2" },
    { verification: "private" },
    { animation: "private" },
    { winner: input.entries },
    { lastEligible: [0, 0] },
    { revision: input.revision + 1 },
    { bestOf: 2 },
    { totals: [1] },
    { spins: 10001 },
  ])
    assert.throws(() => spinSupport(copy({ ...input, ...patch }), build));
  assert.throws(() =>
    spinSupport(copy(input).replace("{", '{"build":"private",'), build),
  );
});

test("actual MCP client reads one selected report and refuses swaps, symlinks, deletion and extra arguments", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "spin-support-"));
  const file = join(root, "report.json");
  const input = await example("game-night");
  const raw = copy(input) + "\n";
  writeFileSync(file, raw, { mode: 0o600 });
  const client = new Client({ name: "spin-local-test", version: "1.0.0" });
  t.after(async () => {
    await client.close();
    rmSync(root, { recursive: true, force: true });
  });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["scripts/spin-support-mcp.mjs", file, digest(raw), build],
      stderr: "pipe",
    }),
  );
  const name = "inspect_spin_details";
  const tools = (await client.listTools()).tools;
  assert.deepEqual(
    tools.map((x) => x.name),
    [name],
  );
  assert.equal(tools[0].annotations.readOnlyHint, true);
  const read = (args = {}) => client.callTool({ name, arguments: args });
  const first = await read();
  assert.deepEqual(JSON.parse(first.content[0].text), {
    sha256: digest(raw),
    ...spinSupport(copy(input), build),
  });
  assert.deepEqual(await read(), first);
  assert.equal((await read({ path: file })).isError, true);
  const denied = async () => {
    const result = await read();
    assert.equal(result.isError, true);
    assert.ok(!JSON.stringify(result).includes(root));
    assert.doesNotMatch(JSON.stringify(result), /private-label/);
  };
  for (const replacement of [
    copy({ ...input, verification: "mismatch" }),
    "private-label",
    "x".repeat(8193),
  ]) {
    writeFileSync(file, replacement);
    await denied();
  }
  rmSync(file);
  await denied();
  writeFileSync(join(root, "copy.json"), raw);
  symlinkSync(join(root, "copy.json"), file);
  await denied();
});
