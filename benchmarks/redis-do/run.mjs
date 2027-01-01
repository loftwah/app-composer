import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import Redis from "ioredis";
import { frame, bulk, workload } from "./workload.mjs";

const image =
  "valkey/valkey@sha256:082126f460d612af52b7266ca1b20e870a2f03487c680fabd1d6c053f6d2d6b1";
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8", timeout: 30000 }).trim();
const hash = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const token = randomUUID(),
  state = mkdtempSync("./state-");
const wasm = readFileSync("vado/packages/wasm/valkey/valkey.wasm");
const pins = {
  radish: "98768e8124ca24ec3f76211daa45290392f6eefa",
  vado: "275f407f6286fe325d6962f79437fd429147b41f",
};
for (const [repo, pin] of Object.entries(pins)) {
  const git = (...args) =>
    execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
  assert.equal(git("rev-parse", "HEAD"), pin);
  assert.equal(git("status", "--porcelain"), "");
}
const data = {
  pins,
  image,
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  workerd: JSON.parse(readFileSync("node_modules/workerd/package.json"))
    .version,
  hashes: Object.fromEntries(
    ["worker.mjs", "run.mjs", "workload.mjs", "package-lock.json"].map((f) => [
      f,
      hash(f),
    ]),
  ),
  started: new Date().toISOString(),
  rows: [],
  race: {},
  cold: {},
  recovery: {},
};
const code = (
  await build({
    entryPoints: ["worker.mjs"],
    write: false,
    bundle: true,
    format: "esm",
    external: ["cloudflare:*", "./valkey.wasm"],
  })
).outputFiles[0].text;
let mf,
  container,
  clients = [];
async function open() {
  mf = new Miniflare({
    host: "127.0.0.1",
    durableObjectsPersist: state,
    compatibilityDate: "2026-07-01",
    bindings: { TOKEN: token },
    durableObjects: { BENCH: { className: "Bench", useSQLite: true } },
    modules: [
      { type: "ESModule", path: "index.mjs", contents: code },
      { type: "CompiledWasm", path: "valkey.wasm", contents: wasm },
    ],
  });
  await mf.ready;
  const port = Number(docker("port", container, "6379/tcp").split(":").pop());
  assert.ok(port > 0);
  clients = Array.from(
    { length: 10 },
    () =>
      new Redis({
        port,
        host: "127.0.0.1",
        password: token,
        maxRetriesPerRequest: 3,
        commandTimeout: 3000,
      }),
  );
  await Promise.all(clients.map((c) => c.ping()));
}
async function close() {
  for (const c of clients) c.disconnect();
  await mf?.dispose();
}
async function request(arm, key, size, phase, pipeline, c) {
  const rows = workload({ key, size, phase });
  const start = performance.now();
  if (arm === "valkey") {
    const client = clients[c];
    const actual = [];
    if (pipeline) {
      for (const [error, result] of await client
        .pipeline(rows.map(([[op, ...args]]) => [op.toLowerCase(), ...args]))
        .exec()) {
        if (error) throw error;
        actual.push(result);
      }
    } else for (const [cmd] of rows) actual.push(await client.call(...cmd));
    if (phase === "race") return actual;
    assert.deepEqual(
      actual,
      rows.map(([, result]) => result),
    );
  } else {
    const send = async (index) => {
      const response = await mf.dispatchFetch("http://localhost/", {
        method: "POST",
        headers: { Authorization: token },
        body: JSON.stringify({
          arm,
          key,
          size,
          payload: index === null || index === 0 ? "x".repeat(size) : undefined,
          phase,
          index,
        }),
      });
      const reply = await response.text();
      if (!response.ok) throw Error(reply.slice(0, 500));
      return reply;
    };
    let actual = "";
    if (pipeline) actual = await send(null);
    else for (let i = 0; i < rows.length; i++) actual += await send(i);
    if (phase === "race") {
      const match = /^(\+OK|\$-1)\r\n:(\d+)\r\n$/.exec(actual);
      assert.ok(match);
      return [match[1] === "+OK" ? "OK" : null, Number(match[2])];
    }
    const expected = rows
      .map(([cmd, result]) =>
        Array.isArray(result)
          ? frame(result)
          : typeof result === "number"
            ? ":" + result + "\r\n"
            : cmd[0] === "SET" && result === "OK"
              ? "+OK\r\n"
              : bulk(result),
      )
      .join("");
    if (actual !== expected)
      throw Error(
        arm +
          " " +
          phase +
          " unexpected reply " +
          JSON.stringify(actual.slice(-150)),
      );
  }
  const ms = +(performance.now() - start).toFixed(4);
  return phase === "warm"
    ? ms
    : { ms, verified: rows.map(([, reply]) => reply) };
}
const arms = ["sqlite", "vado", "radish", "valkey"];
try {
  container = docker(
    "run",
    "-d",
    "-p",
    "127.0.0.1::6379",
    image,
    "valkey-server",
    "--requirepass",
    token,
    "--appendonly",
    "yes",
    "--appendfsync",
    "always",
    "--save",
    "",
  );
  await open();
  let id = 0;
  for (const arm of arms) {
    console.log("Checking", arm);
    data.cold[arm] = await request(arm, "k" + ++id, 64, "warm", true, 0);
    for (const size of [64, 4096])
      for (const count of [1, 10])
        for (const pipeline of [false, true])
          for (let run = 1; run <= 5; run++) {
            const start = performance.now();
            const samples = await Promise.all(
              Array.from({ length: count }, (_, c) =>
                request(arm, "k" + ++id, size, "warm", pipeline, c),
              ),
            );
            const elapsed = +(performance.now() - start).toFixed(4);
            const sorted = samples.toSorted((a, b) => a - b);
            data.rows.push({
              arm,
              size,
              count,
              pipeline,
              run,
              samples,
              elapsed,
              percentiles: [0.5, 0.95, 0.99].map(
                (p) => sorted[Math.ceil(count * p) - 1],
              ),
              commandsPerSecond: Math.round((4000 * count) / elapsed),
              errors: 0,
            });
          }
  }
  for (const arm of arms) {
    const outcomes = await Promise.all(
      clients.map((_, i) => request(arm, "k9999", 64, "race", true, i)),
    );
    assert.equal(outcomes.filter(([winner]) => winner === "OK").length, 1);
    assert.deepEqual(
      outcomes.map(([, n]) => n).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    data.race[arm] = outcomes;
  }
  for (const arm of arms)
    data.recovery[arm] = {
      before: await request(arm, "k0", 64, "before", true, 0),
    };
  await close();
  docker("restart", container);
  await delay(1100);
  await open();
  for (const arm of arms)
    data.recovery[arm].after = await request(arm, "k0", 64, "after", true, 0);
  data.finished = new Date().toISOString();
  writeFileSync("observations.json", JSON.stringify(data) + "\n", {
    flag: "wx",
  });
} finally {
  try {
    await close();
  } finally {
    if (container) docker("rm", "-fv", container);
  }
}
