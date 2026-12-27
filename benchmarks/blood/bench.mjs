import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { fixture, verify } from "./golden.mjs";
import { replay } from "./replay.ts";

// A new process per cold sample. Never report this as a Workers CPU measurement.
if (process.argv[2] === "--one") {
  console.log(JSON.stringify(replay(JSON.parse(JSON.stringify(fixture)))));
} else {
  verify();
  const expected = JSON.stringify(replay(fixture));
  const cold = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    const out = execFileSync(
      process.execPath,
      [fileURLToPath(import.meta.url), "--one"],
      { encoding: "utf8", timeout: 5000 },
    );
    if (out.trim() !== expected) throw Error("Cold replay changed");
    cold.push(+(performance.now() - start).toFixed(3));
  }
  const warm = [];
  for (const size of [1, 100, 10000]) {
    const input = JSON.stringify(Array(size).fill(fixture));
    const output = JSON.stringify(Array(size).fill(JSON.parse(expected)));
    const samples = [];
    for (let i = 0; i < 5; i++) {
      const cpu = process.cpuUsage();
      const t = performance.now();
      const scored = JSON.stringify(JSON.parse(input).map(replay));
      const ms = performance.now() - t;
      const { user, system } = process.cpuUsage(cpu);
      if (scored !== output) throw Error("Batch output differs");
      samples.push({ ms: +ms.toFixed(3), cpuUs: user + system });
    }
    warm.push({
      size,
      inputBytes: Buffer.byteLength(input),
      outputBytes: Buffer.byteLength(output),
      samples,
    });
  }
  console.log(
    JSON.stringify(
      {
        node: process.version,
        os: process.platform,
        arch: process.arch,
        coldMs: cold,
        warm,
        peakRssKiB: process.resourceUsage().maxRSS,
        blood: null,
      },
      null,
      2,
    ),
  );
}
