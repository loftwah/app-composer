// Run from a reviewed checkout. Never execute a submitted stack or source tree.
import assert from "node:assert/strict";
import { inspect, reviewedFile, localBinding } from "./inspect.mjs";
import { spawn, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createServer } from "node:net";

assert.equal(
  process.platform,
  "darwin",
  "This pilot requires the macOS network sandbox",
);
assert.equal(process.version, "v24.21.0");
const intent = inspect(
  JSON.parse(reviewedFile("intent.json")),
  process.argv.slice(2),
);
const [primary, previewStage] = intent.environments.map((e) => e.stage);
const source = import.meta.dirname;
const node = process.execPath;
const bun = realpathSync(join(process.env.HOME, ".bun/bin/bun"));
const root = mkdtempSync("/tmp/composer-draft-queue-");
const cwd = join(root, "app");
const env = {
  PATH: dirname(node) + ":/usr/bin:/bin",
  HOME: join(root, "home"),
  TMPDIR: join(root, "tmp"),
  CI: "true",
  NO_COLOR: "1",
  ALCHEMY_TELEMETRY_DISABLED: "1",
  WRANGLER_SEND_METRICS: "false",
};
const sandbox = "/usr/bin/sandbox-exec";
const offline = ["-p", "(version 1)(allow default)(deny network-outbound)"];
const local = [
  "-p",
  offline[1] +
    '(allow network-outbound (remote ip "localhost:*") (remote unix-socket))',
];
const alchemy = "node_modules/alchemy/bin/cli.js";
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const identity = ["--no-input", "--profile", intent.profile];
const file = (path) => readFileSync(join(cwd, path));
const json = (path) => JSON.parse(file(path));
const digest = (path) => hash("sha256", file(path));
function run(args, { failure, install = false } = {}) {
  const child = spawnSync(
    install ? join(dirname(node), "npm") : sandbox,
    install ? args : [...offline, ...args],
    { env, cwd, encoding: "utf8", timeout: 120000, maxBuffer: 4194304 },
  );
  const log = child.stdout + child.stderr;
  if (child.error) throw child.error;
  if (failure) {
    assert.notEqual(child.status, 0);
    assert.match(log, failure);
  } else if (child.status !== 0) throw Error(log.slice(-1000));
  return log;
}
async function serve(kind, stage, action, expected) {
  const isAlchemy = kind === "alchemy";
  const port = isAlchemy ? 48191 : 48192;
  async function freePort() {
    for (let attempt = 0; ; attempt++) {
      const test = createServer();
      try {
        await new Promise((resolve, reject) =>
          test
            .once("error", reject)
            .listen(port, "127.0.0.1", () => test.close(resolve)),
        );
        return;
      } catch (error) {
        if (error.code !== "EADDRINUSE" || attempt >= 80) throw error;
        await wait(100);
      }
    }
  }
  await freePort();
  const args = isAlchemy
    ? [alchemy, "dev", ...identity, "--stage", stage]
    : [
        wrangler,
        "dev",
        "--local",
        "--ip",
        "127.0.0.1",
        "--port",
        String(port),
        "--persist-to",
        ".wrangler/" + stage,
      ];
  const child = spawn(sandbox, [...local, node, ...args], {
    env,
    cwd,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (data) => {
      log = (log + data).slice(-8192);
    });
  const done = new Promise((resolve) => child.once("exit", resolve));
  try {
    const ready = () =>
      log.includes(":" + port) && (!isAlchemy || log.includes("Done:"));
    for (let i = 0; i < 300 && child.exitCode === null && !ready(); i++)
      await wait(100);
    if (!ready() || child.exitCode !== null) throw Error(log.slice(-800));
    const request = async (path = "", method = "GET", status = 200) => {
      const res = await fetch("http://127.0.0.1:" + port + "/queue" + path, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(res.status, status);
      return res.ok ? res.json() : null;
    };
    let id;
    if (isAlchemy) {
      const read = (name) =>
        json(".alchemy/state/DraftQueue/" + stage + "/" + name + ".json");
      id = localBinding(read("Queue"), read("Review"), expected);
      if (stage === previewStage) {
        const base = ".alchemy/state/DraftQueue/" + primary + "/";
        assert.notEqual(
          id,
          localBinding(json(base + "Queue.json"), json(base + "Review.json")),
        );
      }
    }
    await action(request);
    return id;
  } finally {
    child.kill("SIGINT");
    await Promise.race([done, wait(3500, undefined, { ref: false })]);
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
    await freePort();
  }
}
try {
  for (const dir of [cwd, env.HOME, env.TMPDIR]) mkdirSync(dir);
  for (const name of [
    "package.json",
    "package-lock.json",
    "bundle.mjs",
    "worker.ts.fixture",
    "alchemy.run.ts.fixture",
    "wrangler.json.fixture",
    "emdash.ts.fixture",
  ])
    if (name.endsWith(".fixture"))
      writeFileSync(
        join(cwd, name.replace(/\.fixture$/, "")),
        reviewedFile(name),
      );
    else copyFileSync(join(source, name), join(cwd, name));
  for (const pkg of Object.values(json("package-lock.json").packages)) {
    if (!pkg.resolved) continue;
    assert.equal(new URL(pkg.resolved).origin, "https://registry.npmjs.org");
    assert.match(pkg.integrity, /^sha512-/);
  }
  const install = run(
    ["ci", "--ignore-scripts", "--no-fund", "--no-audit", "--fetch-retries=1"],
    { install: true },
  );
  console.log(
    "Conflicting peer ranges",
    [...new Set(install.match(/peer effect@"~4.1.7" from [^\s]+/g))].length,
  );
  assert.equal(run([bun, "--version"]).trim(), "1.4.3");
  run([
    node,
    "node_modules/typescript/bin/tsc",
    "--noEmit",
    "--strict",
    "--target",
    "esnext",
    "--module",
    "esnext",
    "--moduleResolution",
    "bundler",
    "--allowImportingTsExtensions",
    "--skipLibCheck",
    "worker.ts",
    "alchemy.run.ts",
  ]);
  run([node, alchemy, "plan", ...identity, "--stage", primary], {
    failure: /Missing required env: CLOUDFLARE_ACCOUNT_ID/,
  });
  console.log("Hosted plan blocked before account resolution");
  run([node, wrangler, "deploy", "--dry-run", "--outdir", "wrangler"]);
  run([node, "bundle.mjs"]);
  const artifact = digest("alchemy-built.mjs");
  run([bun, "bundle.mjs"]);
  assert.equal(artifact, digest("alchemy-built.mjs"));
  console.log({
    source: digest("worker.ts"),
    stack: digest("alchemy.run.ts"),
    wrangler: digest("wrangler/worker.js"),
    alchemy: artifact,
  });
  for (const kind of ["alchemy", "wrangler"]) {
    console.log("Rehearsing", kind);
    const id = await serve(kind, primary, async (request) => {
      assert.deepEqual(await request(), []);
      await request("/manuscript", "PUT", 201);
      await request("/manuscript", "PUT", 200);
      await request("/invalid!", "PUT", 404);
      await request("/manuscript", "DELETE", 405);
      assert.deepEqual(await request(), [{ id: "manuscript" }]);
    });
    const preview = await serve(kind, previewStage, async (request) => {
      assert.deepEqual(await request(), []);
      await request("/preview", "PUT", 201);
    });
    if (kind === "alchemy") assert.notEqual(id, preview);
    const restart = await serve(
      kind,
      primary,
      async (request) => {
        assert.deepEqual(await request(), [{ id: "manuscript" }]);
      },
      id,
    );
    assert.equal(id, restart);
    console.log(kind, "write, retry, reject, isolation and restart passed");
  }
  const emdash = realpathSync(
    join(source, "../../node_modules/@emdash-cms/cloudflare"),
  );
  mkdirSync(join(cwd, "node_modules/@emdash-cms"), { recursive: true });
  symlinkSync(emdash, join(cwd, "node_modules/@emdash-cms/cloudflare"), "dir");
  run([node, "bundle.mjs", "--emdash"]);
  console.log(
    "Direct EmDash entry still imports generated Astro and EmDash modules",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
  assert(!existsSync(root));
}
