import { readFileSync, statSync, createReadStream } from "node:fs";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import digests from "./inputs.json" with { type: "json" };
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const files = new Map();
for (const [name, hash] of Object.entries(digests)) {
  assert.equal(sha(name), hash, "Check " + name);
  files.set("/" + name, name);
}
files.set("/preview.capnp", new URL("preview.capnp", import.meta.url));
files.set("/native/package-lock.json", "native/package-lock.json");
const engine = process.argv[2] || "chromium";
assert.ok(["chromium", "webkit"].includes(engine));
let bytes = 0,
  ranges = 0;
const server = createServer((req, res) => {
  if (req.headers.host !== "127.0.0.1:" + server.address().port) {
    res.writeHead(403);
    res.end();
    return;
  }
  const f = files.get(req.url.split("?")[0]);
  if (req.url === "/") {
    res.writeHead(200, {
      "content-type": "text/html",
      "content-security-policy":
        "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
    });
    res.end("<title>Private replay</title>");
    return;
  }
  if (!f) {
    console.error("missing", req.url);
    res.writeHead(404);
    res.end();
    return;
  }
  const size = statSync(f).size;
  const [, lo, hi] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "") || [];
  const start = Number(lo || 0),
    end = Math.min(Number(hi || size - 1), size - 1);
  if (start > end) {
    res.writeHead(416);
    res.end();
    return;
  }
  if (lo) {
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
    ranges++;
  }
  res.writeHead(lo ? 206 : 200, {
    "content-type": String(f).endsWith(".mjs")
      ? "text/javascript"
      : String(f).endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream",
    "content-length": end - start + 1,
    "accept-ranges": "bytes",
  });
  if (req.method === "HEAD") return res.end();
  bytes += end - start + 1;
  createReadStream(f, { start, end }).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
let browser;
try {
  browser = await (engine === "webkit" ? webkit : chromium).launch({
    timeout: 15000,
  });
  const page = await browser.newPage({ serviceWorkers: "block" });
  const origin = "http://127.0.0.1:" + server.address().port;
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  page.on("console", (m) => console.error(m.text().slice(0, 300)));
  await page.goto("http://127.0.0.1:" + server.address().port);
  const record = await page.evaluate(async () => {
    const { createKernel } = await import("/package/dist/web.mjs");
    const start = performance.now();
    const vm = await createKernel({
      kernel: "/unkernel-up.wasm",
      distro: "/debian.erofs",
      memoryMiB: 768,
      cpus: 1,
      jit: true,
    });
    const rows = [];
    async function run(c) {
      const t = performance.now();
      const r = await vm.exec("sh", ["-ec", c], {
        signal: AbortSignal.timeout(45000),
        maxBuffer: 65536,
      });
      rows.push({ ms: Math.round(performance.now() - t), exit: r.exitCode });
      return r;
    }
    try {
      const sys = await run(
        "uname -a; cat /etc/os-release; id; command -v git npm codex opencode workerd || true; cat /proc/meminfo | head",
      );
      const shellMs = Math.round(performance.now() - start);
      const file = async (path) =>
        new Uint8Array(await (await fetch("/" + path)).arrayBuffer());
      const inputs = {};
      for (const name of ["node.arm64", "source.tar", "npm.tgz", "workerd.tgz"])
        inputs[name] = await file(name);
      inputs["package-lock.json"] = await file("native/package-lock.json");
      inputs["preview.capnp"] = await file("preview.capnp");
      await vm.mount("/mnt/lab", inputs, { readOnly: true });
      const node = await run(
        "mkdir /tmp/app; cd /tmp/app; tar xf /mnt/lab/source.tar; cp /mnt/lab/node.arm64 node; chmod +x node; ./node -v",
      );
      const step = (c) =>
        run(
          'cd /tmp/app; export PATH="$PWD:$PATH" NODE_OPTIONS=--jitless; ' + c,
        );
      const tests = await step("node --test test/*.test.mjs");
      const build = await step(
        'mkdir overrides; node --input-type=module -e \'import {routes,spec} from "./public/engine.js"; console.log(JSON.stringify(spec({...routes.polar,title:"North Pier"})))\' > overrides/route.json; node scripts/build.mjs; cat dist/default.js',
      );
      const repeat = await step("node scripts/build.mjs; cat dist/default.js");
      const bad = await step(
        'echo "{}" > overrides/route.json; if node scripts/build.mjs;then exit 1;fi; cat dist/default.js; sha256sum dist/default.js',
      );
      const missing = await step(
        "tar xzf /mnt/lab/npm.tgz; node npm/bin/npm-cli.js install --offline --omit=dev --ignore-scripts --no-audit --no-fund",
      );
      const workerd = await step(
        "tar xzf /mnt/lab/workerd.tgz package/bin/workerd; package/bin/workerd --version",
      );
      const locked = await step(
        "cp /mnt/lab/package-lock.json .; node npm/bin/npm-cli.js ci --offline --omit=dev --ignore-scripts --no-audit --no-fund",
      );
      const preview = [];
      const startWorker = performance.now();
      const proc = step(
        "cp /mnt/lab/preview.capnp .; timeout -k 1 12 package/bin/workerd serve preview.capnp",
      ).catch((e) => ({ exitCode: null, stderr: e.message }));
      for (let i = 0; i < 25 && preview.length < 2; i++) {
        try {
          const r = await vm.fetch("http://localhost:9090/", {
            signal: AbortSignal.timeout(1200),
          });
          preview.push({
            status: r.status,
            ms: Math.round(performance.now() - startWorker),
            route: await r.json(),
          });
        } catch (e) {
          if (i === 24) throw e;
          await new Promise((ok) => setTimeout(ok, 400));
        }
      }
      const stop = await proc;
      return {
        shellMs,
        system: sys.stdout.split("\n").slice(0, 2),
        node: node.stdout.trim(),
        testCount: Number(tests.stdout.match(/pass (\d+)/)?.[1] || 0),
        output: build.stdout,
        repeat: repeat.stdout,
        afterBad: bad.stdout,
        rejected: bad.stderr.includes("Choose a Dock Drop version 1 file"),
        noCache: missing.stderr.includes("ENOTCACHED"),
        locked: locked.exitCode === 0,
        workerd: workerd.stdout.trim(),
        preview,
        stop: stop.exitCode,
        rows,
      };
    } finally {
      vm.stop();
    }
  });
  console.log(
    JSON.stringify(
      {
        engine,
        version: browser.version(),
        bytes,
        ranges,
        script: sha(new URL(import.meta.url)),
        lock: sha("native/package-lock.json"),
        ...record,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
