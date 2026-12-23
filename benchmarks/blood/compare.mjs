// Local macOS experiment. No network, browser or product state.
import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { cases, fixture, verify } from "./golden.mjs";
import { replay } from "./replay.ts";

const cwd = mkdtempSync(join(tmpdir(), "spin-blood-"));
const compiler = process.env.BLOOD ? resolve(process.env.BLOOD) : "blood";
const binary = join(cwd, "spin");
const commands = {
  node: [process.execPath, join(import.meta.dirname, "cli.mjs")],
  blood: [binary],
};
function run(command, input = "", status = 0) {
  const start = performance.now();
  const child = spawnSync("/usr/bin/time", ["-l", ...command], {
    cwd,
    input,
    timeout: 30000,
    maxBuffer: 16 * 1024 ** 2,
  });
  const ms = +(performance.now() - start).toFixed(3);
  if (child.error) throw child.error;
  equal(child.status, status, child.stderr.toString());
  const rssBytes = Number(
    /(\d+)\s+maximum resident set size/.exec(child.stderr)?.[1],
  );
  ok(rssBytes > 0);
  return { stdout: child.stdout.toString(), measurement: { ms, rssBytes } };
}

const lines = (rows) => rows.map((x) => JSON.stringify(x)).join("\n") + "\n";
try {
  equal(process.platform, "darwin");
  equal(verify(), 18);
  const version = spawnSync(compiler, ["-V"], { encoding: "utf8" });
  equal(version.status, 0, "Set BLOOD to the compiler executable");
  const tool = (version.stdout + version.stderr).trim();
  ok(tool.startsWith("blood 0.0.19 "));
  for (const name of ["main.blood", "package.blood"])
    copyFileSync(join(import.meta.dirname, "native", name), join(cwd, name));
  const build = run([compiler, "build", "--release", "-o", binary]).measurement;
  const sessions = cases.map(([data]) => data);
  sessions.push({
    ...fixture,
    bestOf: 0,
    draws: Array.from({ length: 10000 }, (_, i) => i % 4),
  });
  for (const count of [2, 3, 4, 160]) {
    const choices = Array.from({ length: count }, (_, i) => "Choice " + i);
    for (const bestOf of [0, 1, 3, 5, 21])
      for (let length = 0; length <= 24; length++)
        sessions.push({
          ...fixture,
          choices,
          bestOf,
          draws: Array.from({ length }, (_, i) => i % count),
        });
  }
  for (const draws of [[1.5], [null], ["2"], [1, 2, -1], [1, 2, 3, 4]])
    sessions.push({ ...fixture, draws });
  const batch = Buffer.concat([
    Buffer.from([255, 10]),
    Buffer.from(" ".repeat(1048577) + "\n" + lines(sessions)),
  ]);
  const expected = lines([
    { error: "json" },
    { error: "size" },
    ...sessions.map(replay),
  ]);
  const duplicate = {
    ...fixture,
    choices: ["Café", "Cafe\u0301"],
    bestOf: 1,
    draws: [1],
  };
  const unicode = {};
  for (const [name, cmd] of Object.entries(commands)) {
    const output = run(cmd, batch, 1).stdout.split("\n");
    deepStrictEqual(output, expected.split("\n"));
    unicode[name] = JSON.parse(
      run(cmd, lines([duplicate]), name === "node" ? 1 : 0).stdout,
    );
  }
  const samples = [];
  for (const size of [1, 1000, 10000]) {
    const input = lines([fixture]).repeat(size);
    const result = lines([replay(fixture)]).repeat(size);
    for (let pass = 0; pass < 6; pass++) {
      const names = Object.keys(commands);
      for (const name of pass % 2 ? names.reverse() : names) {
        const { stdout, measurement } = run(commands[name], input);
        ok(stdout === result);
        samples.push({
          name,
          size,
          pass,
          ...measurement,
          rowsPerSecond: Math.round((size * 1000) / measurement.ms),
        });
      }
    }
  }
  const warm = [];
  for (const [name, [exe, ...args]] of Object.entries(commands)) {
    const child = spawn(exe, args, { cwd, timeout: 30000 });
    try {
      for (const size of [1, 1000, 10000]) {
        const input = lines([fixture]).repeat(size);
        const result = lines([replay(fixture)]).repeat(size);
        for (let pass = -1; pass < 6; pass++) {
          const start = performance.now();
          child.stdin.write(input);
          let received = "";
          while (received.length < result.length) {
            const chunk = child.stdout.read();
            if (chunk) received += chunk.toString();
            else {
              if (child.stdout.readableEnded) throw Error("Incomplete batch");
              await once(child.stdout, "readable");
            }
          }
          const ms = +(performance.now() - start).toFixed(3);
          ok(received === result);
          if (pass >= 0)
            warm.push({
              name,
              size,
              pass,
              ms,
              rowsPerSecond: Math.round((size * 1000) / ms),
            });
        }
      }
      child.stdin.end();
      equal((await once(child, "exit"))[0], 0);
    } finally {
      child.kill();
    }
  }
  console.log(
    JSON.stringify(
      {
        platform: process.platform,
        arch: process.arch,
        node: process.version,
        tool,
        build,
        executableBytes: statSync(binary).size,
        matchingRows: sessions.length + 2,
        duplicate,
        unicode,
        samples,
        warm,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
