import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const hash = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
assert.equal(
  hash("../engine/dq.wasm"),
  "4039ef60f53bcfb79032ddb394b9d5f6c0d8cae5638e87e94e8a6c343fd35418",
);
const persist = mkdtempSync(join(tmpdir(), "amber-local-"));
const key = randomUUID(),
  port = String(14500 + Math.floor(Math.random() * 500));
let server;
const groupCpuMs = [];
function measureCpu(pid) {
  // macOS samples cumulative CPU time for the local Wrangler group, in centiseconds.
  if (process.platform !== "darwin") return null;
  const times = execFileSync("/bin/ps", ["-g", String(pid), "-o", "time="], {
    encoding: "utf8",
  })
    .trim()
    .split(/\s+/);
  return times.reduce((sum, time) => {
    assert.match(time, /^\d+:\d+\.\d+$/);
    const [m, s] = time.split(":").map(Number);
    return sum + Math.round((60 * m + s) * 1000);
  }, 0);
}
async function call(path) {
  const res = await fetch("http://127.0.0.1:" + port + "/" + path, {
    method: "POST",
    headers: { authorization: key },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok)
    throw Error(
      path + " " + res.status + " " + (await res.text()).slice(0, 400),
    );
  return res.json();
}
async function start() {
  const at = performance.now();
  server = spawn(
    "../node_modules/.bin/wrangler",
    [
      "dev",
      "--local",
      "--port",
      port,
      "--ip",
      "127.0.0.1",
      "--persist-to",
      persist,
      "--var",
      "VERIFY:" + key,
      "--log-level",
      "warn",
    ],
    { detached: true, stdio: ["ignore", 2, 2] },
  );
  for (let i = 0; i < 120; i++) {
    await delay(250);
    assert.equal(server.exitCode, null);
    try {
      if ((await fetch("http://127.0.0.1:" + port + "/")).status === 403)
        return Math.round(performance.now() - at);
    } catch {}
  }
  throw Error("Startup timed out");
}
async function stop() {
  if (server?.pid && server.exitCode === null && !server.signalCode) {
    try {
      groupCpuMs.push(measureCpu(server.pid));
    } catch {
      groupCpuMs.push(null);
    }
    await new Promise((resolve) => {
      server.once("exit", resolve);
      process.kill(-server.pid, "SIGKILL");
    });
  }
}
const rows = [];
async function run(lane, seed) {
  const path = lane + "/" + seed + "/";
  const at = performance.now();
  await call(path + "start");
  if (lane === "workflow") {
    for (let n = 0; n < 120; n++) {
      const result = await call(path + "status");
      if (result.held) break;
      if (result.error || n === 119) throw Error(JSON.stringify(result));
      await delay(25);
    }
  }
  const held = performance.now();
  const rebootMs =
    seed === 2 || seed === 12 || seed === 22 ? await stop().then(start) : 0;
  const resume = performance.now();
  let result = await call(path + "finish");
  for (let n = 0; lane === "workflow" && result.state; n++) {
    if (result.error || n === 120) throw Error(JSON.stringify(result));
    await delay(25);
    result = await call(path + "status");
  }
  const end = performance.now();
  assert.equal(result.seed, seed);
  const ms = (value) => Number(value.toFixed(2));
  rows.push({
    ...result,
    prepareMs: ms(held - at),
    idleMs: ms(resume - held),
    rebootMs,
    resumeMs: ms(end - resume),
    wallMs: ms(end - at),
  });
  console.error(path, result.scenario, result.completed, result.effects);
}
try {
  const bootMs = await start();
  for (let seed = 1; seed <= 30; seed++)
    for (const lane of ["amber", "explicit", "replay", "workflow"])
      await run(lane, seed);
  await stop();
  console.log(
    JSON.stringify(
      {
        groupCpuMs,
        recordedAt: new Date().toISOString(),
        worker: hash("worker.mjs"),
        runner: hash("run.mjs"),
        bootMs,
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  await stop();
  rmSync(persist, { recursive: true, force: true });
}
