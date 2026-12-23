// macOS, offline. All comparisons use the same generated inputs and exact output bytes.
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  statSync,
  copyFileSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { verify } from "./golden.mjs";
import { replay } from "./replay.ts";
import { workloads, correctness, labels, seed } from "./workloads.mjs";
const cwd = mkdtempSync(join(tmpdir(), "spin-blood-"));
const compiler = process.env.BLOOD ? resolve(process.env.BLOOD) : "blood";
const exe = join(cwd, "spin");
const cli = join(import.meta.dirname, "cli.mjs");
const extended = process.argv.includes("--extended");
const bun = process.env.BUN || "bun";
const file = (name) => join(cwd, name);
const engines = process.argv.includes("--lumen");
assert.ok(!(engines && extended));
const lumen = engines ? resolve(process.env.LUMEN) : null;
const commands = engines
  ? {
      interp: [lumen, "--tier=interp", file("spin.mjs"), "--running"],
      bytecode: [lumen, "--tier=bytecode", file("spin.mjs"), "--running"],
      jit: [lumen, "--tier=jit", file("spin.mjs"), "--running"],
      node: [process.execPath, file("spin.mjs"), "--running"],
      bun: [bun, file("spin.mjs"), "--running"],
      blood: [exe],
    }
  : {
      reference: [process.execPath, cli],
      running: [process.execPath, cli, "--running"],
      blood: [exe],
      ...(extended
        ? {
            bundled: [process.execPath, file("node.mjs"), "--running"],
            bun: [bun, cli, "--running"],
            compiled: [file("bun-spin"), "--running"],
            full: [file("full")],
            trained: [file("trained")],
          }
        : {}),
    };
const names = Object.keys(commands);
const passes = extended ? 16 : 12;
const lines = (rows) =>
  Buffer.from(rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
const hash = (b) => createHash("sha256").update(b).digest("hex");
function fresh(cmd, input = "", status = 0) {
  const start = performance.now();
  const child = spawnSync("/usr/bin/time", ["-l", ...cmd], {
    cwd,
    input,
    timeout: 30000,
    maxBuffer: 32 * 1024 ** 2,
  });
  const ms = performance.now() - start;
  if (child.error) throw child.error;
  assert.equal(child.status, status, child.stderr.toString());
  const rssBytes = Number(
    /(\d+)\s+maximum resident set size/.exec(child.stderr)?.[1],
  );
  assert.ok(rssBytes > 0);
  const warnings = child.stderr
    .toString()
    .split("\n")
    .filter((x) => /warning:|re-collect/.test(x));
  if (warnings.length) console.error(warnings.join("\n"));
  return { warnings, output: child.stdout, ms, rssBytes };
}
function check(actual, expected, label) {
  if (actual.equals(expected)) return;
  const a = actual.toString().split("\n"),
    b = expected.toString().split("\n");
  const i = b.findIndex((v, i) => v !== a[i]);
  throw Error(
    label +
      " output differs on row " +
      (i + 1) +
      " expected " +
      b[i]?.slice(0, 160) +
      " received " +
      a[i]?.slice(0, 160),
  );
}
const children = new Map();
async function warm(name, job) {
  const child = children.get(name);
  const start = performance.now();
  child.stdin.write(job.input);
  const chunks = [];
  let length = 0;
  while (length < job.expected.length) {
    const chunk = child.stdout.read();
    if (chunk) {
      chunks.push(chunk);
      length += chunk.length;
    } else {
      if (child.stdout.readableEnded)
        throw Error("Short response from " + name);
      await once(child.stdout, "readable");
    }
  }
  const ms = performance.now() - start;
  check(Buffer.concat(chunks), job.expected, name + " warm " + job.id);
  return { ms };
}
try {
  assert.equal(process.platform, "darwin");
  assert.equal(verify(), 18);
  const version = spawnSync(compiler, ["-V"], { encoding: "utf8" });
  assert.equal(version.status, 0, "Set BLOOD to the compiler executable");
  const tool = (version.stdout + version.stderr).trim();
  assert.ok(tool.startsWith("blood 0.0.19 "));
  for (const file of [
    "package.blood",
    "main.blood",
    "unicode.blood",
    "table.blood",
  ])
    copyFileSync(join(import.meta.dirname, "native", file), join(cwd, file));
  const { ms: buildMs, rssBytes: buildRSS } = fresh([
    compiler,
    "build",
    "--release",
    "-o",
    exe,
  ]);
  const builds = {};
  if (engines) {
    builds.bun = fresh([bun, "--version"]).output.toString().trim();
    builds.lumenSHA256 = hash(readFileSync(lumen));
    fresh([bun, "build", cli, "--target=node", "--outfile", file("spin.mjs")]);
    builds.bundleSHA256 = hash(readFileSync(file("spin.mjs")));
  }
  if (extended) {
    builds.bun = fresh([bun, "--version"]).output.toString().trim();
    builds.llvm = fresh(["xcrun", "llvm-profdata", "--version"])
      .output.toString()
      .trim();
    function build(name, command) {
      const { ms, warnings } = fresh([...command, file(name)]);
      builds[name] = { ms, warnings, bytes: statSync(file(name)).size };
    }
    build("node.mjs", [bun, "build", cli, "--target=node", "--outfile"]);
    build("bun-spin", [bun, "build", cli, "--compile", "--outfile"]);
    const opt = [compiler, "build", "--release", "--opt", "3", "--lto", "full"];
    build("full", [...opt, "-o"]);
    build("train", [...opt, "--pgo", "generate=" + cwd, "-o"]);
    builds.trainingSeed = seed + 1;
    const { varied, international, wide, long } = workloads(
      builds.trainingSeed,
    );
    const training = [...varied, ...international, ...wide, ...long];
    check(
      fresh([file("train")], lines(training)).output,
      lines(training.map(replay)),
      "training",
    );
    const raw = readdirSync(cwd).filter((x) => x.endsWith(".profraw"));
    assert.ok(raw.length);
    fresh(["xcrun", "llvm-profdata", "merge", ...raw, "-o", "profile"]);
    build("trained", [...opt, "--pgo", "use=" + file("profile"), "-o"]);
  }
  const groups = workloads();
  const rows = [...correctness(groups), ...labels];
  // Keep raw spellings that would disappear during a JSON round trip.
  const game =
    '{"version":"spin-tally/1","choices":["A","B"],"bestOf":1,"draws":[1]}';
  const wire = [
    "\ufeff" + game,
    game.slice(0, -1) + ',"draws":[0]}',
    game.slice(0, -1) + ',"dr\\u0061ws":[0]}',
    game.replace("[1]", "[1e0]"),
    game.replace("[1]", "[-0]"),
    game + " trailing",
    game.slice(0, -1),
    game.replace("[1]", "[1,]"),
    game.replace("[1]", "[01]"),
    "null",
    "[]",
    "",
    " ",
    game + "\r",
  ];
  const input = Buffer.concat([
    Buffer.from([255, 10]),
    Buffer.from(" ".repeat(1048577) + "\n"),
    Buffer.from(wire.join("\n") + "\n"),
    lines(rows),
  ]);
  const expected = lines([
    { error: "json" },
    { error: "size" },
    ...wire.map((line) => {
      try {
        return replay(JSON.parse(line.replace(/^\ufeff/, "")));
      } catch (error) {
        if (error instanceof SyntaxError) return { error: "json" };
        throw error;
      }
    }),
    ...rows.map(replay),
  ]);
  const jobs = Object.entries(groups).map(([id, rows]) => {
    const scores = rows.map(replay);
    assert.ok(scores.every((x) => !x.error));
    const input = lines(rows);
    const expected = lines(scores);
    return {
      id,
      rows: rows.length,
      draws: rows.reduce((n, r) => n + r.draws.length, 0),
      input,
      expected,
    };
  });
  // Optional separate diagnostic. Never include a mismatching runtime in timings.
  if (engines && process.env.LUMEN_STOCK) {
    const stock = resolve(process.env.LUMEN_STOCK);
    const cmd = [stock, file("spin.mjs"), "--running"];
    const got = fresh(cmd, input, 1).output.toString().split("\n");
    const want = expected.toString().split("\n");
    assert.equal(got.length, want.length);
    const differences = want.flatMap((line, i) =>
      line === got[i] ? [] : [{ row: i + 1, expected: line, actual: got[i] }],
    );
    for (const job of jobs)
      check(fresh(cmd, job.input).output, job.expected, "stock " + job.id);
    builds.stock = {
      sha256: hash(readFileSync(stock)),
      differences,
      workloadParity: true,
    };
    console.error("Stock validation differences", differences);
  }
  for (const [name, cmd] of Object.entries(commands)) {
    check(fresh(cmd, input, 1).output, expected, name + " validation");
    for (const job of jobs)
      check(fresh(cmd, job.input).output, job.expected, name + " " + job.id);
  }
  const summary = jobs.map(({ id, rows, draws, input, expected }) => ({
    id,
    rows,
    draws,
    bytes: input.length,
    inputSHA256: hash(input),
    outputSHA256: hash(expected),
  }));
  console.error(
    "Exact parity on",
    rows.length + wire.length + 2,
    "validation rows and",
    summary.reduce((n, j) => n + j.rows, 0),
    "workload rows",
  );
  const samples = [];
  // Each program occupies each position equally often. Rotate workload order too.
  for (const mode of ["fresh", "warm"]) {
    if (mode === "warm") {
      for (const name of names) {
        const [cmd, ...args] = commands[name];
        const child = spawn(cmd, args, {
          cwd,
          timeout: 600000,
          stdio: ["pipe", "pipe", "inherit"],
        });
        children.set(name, child);
        for (let i = 0; i < 3; i++)
          for (const job of jobs) await warm(name, job);
      }
    }
    for (let pass = 0; pass < passes; pass++) {
      for (let j = 0; j < jobs.length; j++) {
        const job = jobs[(pass + j) % jobs.length];
        for (let k = 0; k < names.length; k++) {
          const name =
            names[
              (pass +
                j +
                (Math.floor(pass / names.length) % 2 ? names.length - k : k)) %
                names.length
            ];
          let result;
          if (mode === "fresh") {
            result = fresh(commands[name], job.input);
            check(result.output, job.expected, name + " fresh " + job.id);
          } else result = await warm(name, job);
          samples.push({
            mode,
            job: job.id,
            pass,
            name,
            ms: +result.ms.toFixed(6),
            ...(mode === "fresh" ? { rssBytes: result.rssBytes } : {}),
          });
        }
      }
    }
  }
  for (const child of children.values()) {
    const exit = once(child, "exit");
    child.stdin.end();
    assert.equal((await exit)[0], 0);
  }
  console.log(
    JSON.stringify(
      {
        tool,
        builds,
        passes,
        names,
        validationInputSHA256: hash(input),
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        seed,
        buildMs,
        buildRSS,
        executableBytes: statSync(exe).size,
        validationRows: rows.length + wire.length + 2,
        validationSHA256: hash(expected),
        workloads: summary,
        samples,
      },
      null,
      2,
    ),
  );
} finally {
  for (const child of children.values())
    if (child.exitCode === null) child.kill();
  rmSync(cwd, { recursive: true, force: true });
}
