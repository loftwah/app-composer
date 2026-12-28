import test from "node:test";
import {
  checkPublication,
  publicationPrivateValues,
} from "../scripts/check-publication.mjs";
import assert from "node:assert/strict";
import { auditPublication } from "../scripts/audit-publication.mjs";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { gzipSync, deflateRawSync, gunzipSync } from "node:zlib";
import {
  scanPublication,
  privateValues,
  textFindings,
} from "../scripts/lib/publication-secrets.mjs";

const canary = "synthetic-opaque-" + "credential-for-publication-test";
const shaped = "AKIA" + "SYNTHETIC0123456";
const scanner = resolve("scripts/check-publication.mjs");
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "publication-fixture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, data) => {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), data);
  };
  put("dist/index.html", "<!doctype html><title>Innocuous fixture</title>");
  return {
    root,
    put,
    scan: () =>
      scanPublication({ roots: [join(root, "dist")], values: [canary] }),
  };
}
function tar(name, data) {
  const body = Buffer.from(data),
    header = Buffer.alloc(512);
  header.write(name);
  header.write("0000644\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  header.write(body.length.toString(8).padStart(11, "0") + "\0", 124);
  header.write("00000000000\0", 136);
  header.fill(32, 148, 156);
  header.write("0", 156);
  header.write("ustar\0", 257);
  header.write(
    [...header]
      .reduce((a, b) => a + b, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
  );
  return gzipSync(
    Buffer.concat([
      header,
      body,
      Buffer.alloc((512 - (body.length % 512)) % 512),
      Buffer.alloc(1024),
    ]),
  );
}
test("live publication retries empty download 5xx and still inspects the recovered archive", async () => {
  const archive = "/downloads/get-ready-core.tgz";
  for (const [path, events, expectedCalls, expectedResult] of [
    [archive, [null, tar("package/README.md", "public fixture")], 2, true],
    [archive, [null, tar("package/README.md", canary)], 2, false],
    [archive, [null], 3, false],
    [archive, ["non-empty server error"], 1, false],
    ["/public.js", [null], 1, false],
  ]) {
    let calls = 0;
    const result = await auditPublication("https://fixture.example.test", {
      values: [canary],
      downloads: [path],
      downloadRetryDelays: [0, 0],
      fetcher: async (url) => {
        if (url.pathname === "/") return new Response("<title>Public fixture</title>");
        if (url.pathname !== path) return new Response(null, { status: 404 });
        const body = events[Math.min(calls++, events.length - 1)];
        return new Response(body, { status: Buffer.isBuffer(body) ? 200 : 500 });
      },
    });
    assert.equal(calls, expectedCalls);
    assert.equal(result.ok, expectedResult);
    if (expectedResult)
      assert.ok(result.records.some(({ path: name, outcome }) => name === path && outcome.includes("archive members inspected")));
    if (events[1] && !expectedResult)
      assert.ok(result.findings.some(({ label }) => label === "configured private value"));
    assert.ok(!JSON.stringify(result).includes(canary));
  }
});

function zip(name, text) {
  const data = Buffer.from(text),
    packed = deflateRawSync(data),
    filename = Buffer.from(name);
  const local = Buffer.alloc(30),
    central = Buffer.alloc(46),
    end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(filename.length, 26);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(filename.length, 28);
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  local.writeUInt32LE(crc, 14);
  central.writeUInt32LE(crc, 16);
  const start = local.length + filename.length + packed.length;
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + filename.length, 12);
  end.writeUInt32LE(start, 16);
  return Buffer.concat([local, filename, packed, central, filename, end]);
}
test("innocuous bundle and public URLs pass; missing output fails", (t) => {
  const f = fixture(t);
  f.put("dist/assets/app.js", 'const origin="https://example.test";');
  assert.equal(f.scan().ok, true);
  assert.equal(scanPublication({ roots: [join(f.root, "absent")] }).ok, false);
});
for (const name of [
  ".env",
  ".hidden/nested/.env.production",
  ".git/config",
  "assets/client.js",
  "nested/client.js.map",
]) {
  test(
    "normal release guard refuses synthetic leak in " +
      name +
      " without printing it",
    (t) => {
      const f = fixture(t);
      f.put("dist/" + name, canary);
      const result = spawnSync(process.execPath, [scanner], {
        cwd: f.root,
        encoding: "utf8",
        env: { ...process.env, PUBLIC_API_TOKEN: canary },
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Publication refused/);
      assert.equal((result.stdout + result.stderr).includes(canary), false);
      assert.equal(f.scan().ok, false);
    },
  );
}
test("PUBLIC prefix never exempts configured opaque credentials", () => {
  assert.deepEqual(
    privateValues({
      PUBLIC_API_TOKEN: canary,
      PUBLIC_ORIGIN: "https://example.test",
    }),
    [canary],
  );
  assert.deepEqual(
    textFindings(canary, privateValues({ PUBLIC_API_TOKEN: canary })),
    ["configured private value"],
  );
});
test("high-confidence shape fails without any matching local credentials", (t) => {
  const f = fixture(t);
  f.put("dist/assets/app.js", shaped);
  assert.equal(
    scanPublication({ roots: [join(f.root, "dist")], values: [] }).ok,
    false,
  );
});
for (const [ext, make] of [
  ["tgz", tar],
  ["zip", zip],
]) {
  for (const member of ["package/.env", "package/nested/client.js.map"]) {
    test("inspects compressed " + ext + " member bytes: " + member, (t) => {
      const f = fixture(t);
      f.put("dist/download." + ext, make(member, canary));
      const result = f.scan();
      assert.equal(result.ok, false);
      assert.equal(result.members, 1);
      assert.ok(
        result.findings.some(
          (item) =>
            item.path.endsWith("!" + member) &&
            item.label === "configured private value",
        ),
      );
      assert.equal(JSON.stringify(result).includes(canary), false);
    });
  }
  test("innocuous " + ext + " archive passes; corrupt archive fails", (t) => {
    const f = fixture(t);
    f.put(
      "dist/download." + ext,
      make("package/client.js", "export const value = 42;"),
    );
    assert.equal(f.scan().ok, true);
    f.put("dist/download." + ext, "malformed");
    assert.equal(f.scan().ok, false);
  });
  test("traversing " + ext + " archive member fails", (t) => {
    const f = fixture(t);
    f.put("dist/download." + ext, make("../escape.js", "innocuous"));
    assert.equal(f.scan().ok, false);
  });
}
test("linked publication paths fail closed", (t) => {
  const f = fixture(t);
  symlinkSync(join(f.root, "dist/index.html"), join(f.root, "dist/link"));
  assert.equal(f.scan().ok, false);
});
test("normal build cannot bypass final output guard", () => {
  const pkg = JSON.parse(readFileSync(resolve("package.json")));
  assert.match(pkg.scripts.build, /&& node scripts\/check-publication\.mjs \.cloudflare\/output\/v1$/);
});
test("normal guard rejects a tracked credential source file and passes clean tracked source", (t) => {
  const f = fixture(t);
  assert.equal(
    spawnSync("git", ["init", "--quiet"], { cwd: f.root }).status,
    0,
  );
  f.put("source.mjs", "export const value = 42;");
  assert.equal(
    spawnSync("git", ["add", "source.mjs"], { cwd: f.root }).status,
    0,
  );
  const run = () =>
    spawnSync(process.execPath, [scanner], { cwd: f.root, encoding: "utf8" });
  assert.equal(run().status, 0);
  f.put(".env.production", "API_TOKEN=" + canary);
  assert.equal(
    spawnSync("git", ["add", "--force", ".env.production"], { cwd: f.root })
      .status,
    0,
  );
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /tracked environment file/);
  assert.equal((result.stdout + result.stderr).includes(canary), false);
});

function combineTar(entries) {
  return gzipSync(
    Buffer.concat([
      ...entries.map((bytes) => gunzipSync(bytes).subarray(0, -1024)),
      Buffer.alloc(1024),
    ]),
  );
}
function combineZip(entries) {
  const locals = [],
    central = [];
  let offset = 0;
  for (const bytes of entries) {
    const start = bytes.readUInt32LE(bytes.length - 6);
    const directory = Buffer.from(bytes.subarray(start, -22));
    directory.writeUInt32LE(offset, 42);
    locals.push(bytes.subarray(0, start));
    central.push(directory);
    offset += start;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(
    central.reduce((sum, item) => sum + item.length, 0),
    12,
  );
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...central, end]);
}
for (const [extension, make, combine] of [
  ["tgz", tar, combineTar],
  ["zip", zip, combineZip],
]) {
  test("rejects duplicate " + extension + " member paths", (t) => {
    const f = fixture(t);
    f.put(
      "dist/duplicate." + extension,
      combine([make("same.js", "safe"), make("same.js", "safe again")]),
    );
    assert.equal(f.scan().ok, false);
  });
  test("rejects nonempty " + extension + " directory member data", (t) => {
    const f = fixture(t);
    let directory = make("docs/", canary);
    if (extension === "tgz") {
      const raw = gunzipSync(directory);
      raw[156] = "5".charCodeAt(0);
      raw.fill(32, 148, 156);
      raw.write(
        [...raw.subarray(0, 512)]
          .reduce((sum, byte) => sum + byte, 0)
          .toString(8)
          .padStart(6, "0") + "\0 ",
        148,
      );
      directory = gzipSync(raw);
    }
    f.put(
      "dist/directory." + extension,
      combine([directory, make("safe.js", "safe")]),
    );
    assert.equal(f.scan().ok, false);
  });
}
test("rejects unindexed ZIP local records with hidden compressed content", (t) => {
  const f = fixture(t);
  const combined = combineZip([
    zip("hidden.js", canary),
    zip("safe.js", "safe"),
  ]);
  const start = combined.readUInt32LE(combined.length - 6);
  const firstLength = 46 + combined.readUInt16LE(start + 28);
  const central = combined.subarray(start + firstLength, -22);
  const end = Buffer.from(combined.subarray(-22));
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  f.put(
    "dist/unindexed.zip",
    Buffer.concat([combined.subarray(0, start), central, end]),
  );
  assert.equal(f.scan().ok, false);
});
for (const [label, source, value] of [
  ["unquoted inline comment", canary + " # comment", canary],
  ["quoted inline comment", '"' + canary + '" # comment', canary],
  [
    "literal multiline",
    '"' + canary + '\ncontinuation"',
    canary + "\ncontinuation",
  ],
  [
    "escaped newline",
    JSON.stringify(canary + "\ncontinuation"),
    canary + "\ncontinuation",
  ],
  [
    "single quoted hash",
    "'" + canary + "#inside' # comment",
    canary + "#inside",
  ],
])
  test("local runtime env syntax: " + label, (t) => {
    const f = fixture(t);
    f.put(".env", "PUBLIC_API_TOKEN=" + source + "\n");
    f.put("dist/app.js", value);
    assert.ok(
      publicationPrivateValues({ directory: f.root, environment: {} }).includes(
        value,
      ),
    );
    assert.equal(
      checkPublication({
        directory: f.root,
        environment: {},
        roots: [join(f.root, "dist")],
      }).ok,
      false,
    );
  });
test("retains credentials from every local source instead of overriding earlier files", (t) => {
  const f = fixture(t);
  f.put(".env", "API_TOKEN=" + canary);
  f.put(".env.local", "API_TOKEN=" + canary + "-second");
  const values = publicationPrivateValues({
    directory: f.root,
    environment: {},
  });
  assert.ok(values.includes(canary));
  assert.ok(values.includes(canary + "-second"));
});
test("a credential embedded in a publication filename is refused and its path is redacted", (t) => {
  const f = fixture(t);
  f.put("dist/.env." + canary, "innocuous");
  const result = f.scan();
  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(result).includes(canary), false);
});
test("rejects trailing compressed payload hidden inside a ZIP packed member", (t) => {
  const f = fixture(t);
  const original = zip("safe.js", "safe");
  const start = original.readUInt32LE(original.length - 6);
  const local = Buffer.from(original.subarray(0, start)),
    directory = Buffer.from(original.subarray(start));
  const tail = deflateRawSync(Buffer.from(canary));
  local.writeUInt32LE(local.readUInt32LE(18) + tail.length, 18);
  directory.writeUInt32LE(directory.readUInt32LE(20) + tail.length, 20);
  directory.writeUInt32LE(start + tail.length, directory.length - 6);
  f.put("dist/tail.zip", Buffer.concat([local, tail, directory]));
  assert.equal(f.scan().ok, false);
});

test("parallel inspection keeps every file, archive member and refusal", async t => {
  const { scanParallel } = await import("../scripts/lib/publication-secrets.mjs");
  const { root, put, scan } = fixture(t);
  put("dist/download.tgz", tar("nested.tgz", tar("note.txt", canary)));
  put("dist/broken.zip", "not a zip");
  put("dist/.env", canary);
  put("dist/tiny", "");
  symlinkSync("index.html", join(root, "dist/link"));
  const parallel = await scanParallel({ roots: [join(root, "dist")], values: [canary] });
  const serial = scan();
  assert.equal(serial.ok, false);
  assert.equal(serial.members, 2);
  for (const r of [parallel, serial]) r.findings.sort((a,b) => a.path.localeCompare(b.path));
  assert.deepEqual(parallel, serial);
  assert.equal(JSON.stringify(parallel).includes(canary), false);
});

test("publication probes overlap in small batches and retain failures", async () => {
  let active = 0, peak = 0;
  const seen = [];
  const result = await auditPublication("https://fixture.example.test", {
    values: [canary],
    fetcher: async ({ pathname }) => {
      seen.push(pathname);
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      if (pathname === "/.env.local") throw Error("offline");
      if (pathname === "/.env") return new Response(canary);
      if (pathname === "/") return new Response("public");
      return new Response(null, { status: 404 });
    },
  });
  assert.equal(peak, 3);
  assert.equal(new Set(seen).size, 10);
  assert.equal(result.ok, false);
  assert.deepEqual(result.records.map(r => r.path), seen.filter(p => p !== "/" && p !== "/.env.local"));
  assert.deepEqual(result.findings.map(f => f.path).sort(), ["/.env", "/.env.local"]);
  assert.ok(!JSON.stringify(result).includes(canary));
});

test("only stale hashed assets get a bounded full publication recheck", async () => {
  for (const [scenario, expectedReads] of [
    ["recovered", 3], ["still missing", 2], ["regression", 3],
    ["private", 1], ["server error", 1], ["ordinary", 1],
  ]) {
    let reads = 0;
    const result = await auditPublication("https://fixture.example.test", {
      values: [canary], propagationDelay: 0,
      fetcher: async url => {
        const path = url.pathname;
        if (path === "/") {
          reads++;
          const stale = reads === 1 || scenario === "still missing" || (scenario === "regression" && reads === 3);
          return new Response(stale
            ? '<script src="' + (scenario === "ordinary" ? "/missing.js" : "/_astro/home.a1b2c3d4.js") + '"></script>'
            : '<script src="/_astro/home.b2c3d4e5.js"></script>');
        }
        if (path.endsWith("b2c3d4e5.js")) return new Response("export {}");
        if (path.endsWith(".js")) return new Response(scenario === "private" ? canary : "", {
          status: scenario === "server error" ? 500 : 404,
        });
        return new Response("", { status: 404 });
      },
    });
    assert.equal(reads, expectedReads, scenario);
    assert.equal(result.ok, scenario === "recovered", scenario);
    if (reads > 1) assert.equal(result.initialFindings[0].label, "missing Astro asset");
    assert.ok(!JSON.stringify(result).includes(canary));
  }
});

test("shell assets overlap in threes without losing a late failure", async () => {
  let active = 0, peak = 0;
  const paths = [1,2,3,4,5].map(n => "/script" + n + ".js");
  const result = await auditPublication("https://fixture.example.test", {
    values: [],
    fetcher: async url => {
      if (url.pathname === "/")
        return new Response(paths.map(path => '<script src="' + path + '"></script>').join(""));
      if (!paths.includes(url.pathname)) return new Response("", {status:404});
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
      return new Response("", {status:url.pathname === paths[4] ? 503 : 200});
    },
  });
  assert.equal(peak, 3);
  assert.equal(result.ok, false);
  assert.deepEqual(result.records.filter(r => paths.includes(r.path)).map(r => r.path), paths.slice(0,4));
  assert.deepEqual(result.findings, [{path:paths[4], label:"public asset unavailable"}]);
});

test("only an empty Maestro redirect to the same hashed Composer asset can trigger a full recheck", async () => {
  const asset = "/_astro/Base.Dv892bxX.css";
  const target = "https://composer.loftwah.com" + asset;
  for (const [location, body, recover] of [
    [target, "", true], [target, canary, false],
    [target + "?other", "", false], ["https://example.org" + asset, "", false],
  ]) {
    let reads = 0;
    const result = await auditPublication("https://maestro.loftwah.com", {
      values: [canary], propagationDelay: 0,
      fetcher: async url => {
        assert.equal(url.origin, "https://maestro.loftwah.com");
        if (url.pathname === "/") {
          reads++;
          return new Response('<link href="' + asset + '">');
        }
        if (url.pathname === asset) return reads === 1
          ? new Response(body, {status:302, headers:{location}})
          : new Response("body{}");
        return new Response("", {status:404});
      },
    });
    assert.equal(result.ok, recover);
    assert.equal(reads, recover ? 3 : 1);
    assert.ok(!JSON.stringify(result).includes(canary));
  }
});
