import { regional } from "./region.mjs";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import {
  mkdtemp,
  readFile,
  writeFile,
  mkdir,
  cp,
  copyFile,
} from "node:fs/promises";
import { join, basename, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { withOwnedResources } from "../../scripts/lib/owned-resources.mjs";
import { loadPlaywright } from "../../scripts/lib/playwright.mjs";
import {
  authenticateNativeActors,
  nativeCall,
  nativeData,
} from "../platform/native-auth.mjs";
const require = createRequire(import.meta.url);
const { Miniflare, convertV4MiniflareOptions } = require(
  require.resolve("miniflare", { paths: [require.resolve("wrangler")] }),
);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const schema = [
  "CREATE TABLE walks(id INTEGER PRIMARY KEY,title TEXT,excerpt TEXT,revision INTEGER,removed INTEGER,frozen INTEGER)",
  "CREATE TABLE access(id TEXT PRIMARY KEY,role TEXT,active INTEGER,subject TEXT)",
  "CREATE TABLE outbox(id TEXT PRIMARY KEY,walk INTEGER,state TEXT,retainDays INTEGER)",
];
const tables = ["walks", "access", "outbox"];
const media = ["sheet", "mark"];
const code = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const start = performance.now();
const result = {
  schema: "composer.exit-proof/1",
  code,
  node: process.version,
  started: new Date().toISOString(),
};
const elapsed = (from) => Math.round(performance.now() - from);

async function source(root) {
  const OWNER = randomUUID(),
    READER = randomUUID();
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      host: "127.0.0.1",
      port: 0,
      workers: [
        {
          name: "creek",
          modules: true,
          scriptPath: resolve("labs/recovery/creek-worker.mjs"),
          compatibilityDate: "2026-10-01",
          bindings: { OWNER, READER },
          d1Databases: ["DB"],
          r2Buckets: ["MEDIA"],
          outboundService: () => new Response(null, { status: 403 }),
        },
      ],
    }),
  );
  try {
    const db = await worker.getD1Database("DB"),
      bucket = await worker.getR2Bucket("MEDIA");
    await db.batch(
      [
        ...schema,
        "INSERT INTO walks VALUES (1,'Saturday creek walk','Meet under the railway bridge at nine.',1,0,0),(2,NULL,NULL,1,1,0)",
        "INSERT INTO access VALUES ('operator','owner',1,NULL),('reader','reader',1,NULL),('former','owner',0,NULL)",
        "INSERT INTO outbox VALUES ('count-01',1,'queued',7)",
      ].map((sql) => db.prepare(sql)),
    );
    await bucket.put(
      "mark",
      await readFile("public/brand/composer-icon-20261018-180.png"),
      { httpMetadata: { contentType: "image/png" } },
    );
    await bucket.put(
      "sheet",
      "Fictional roster. Meet the volunteer lead at gate three.",
      { httpMetadata: { contentType: "text/plain" } },
    );
    const get = (path, key) =>
      worker.dispatchFetch("http://localhost" + path, {
        headers: key ? { authorization: "Bearer " + key } : {},
        redirect: "manual",
      });
    const change = (revision) =>
      worker.dispatchFetch("http://localhost/", {
        method: "POST",
        headers: { authorization: "Bearer " + OWNER },
        body: JSON.stringify({ title: "Sunday creek walk", revision }),
      });
    assert.equal((await get("/sheet", READER)).status, 403);
    assert.equal((await get("/sheet")).status, 403);
    assert.equal((await get("/old")).status, 301);
    assert.equal((await change(1)).status, 204);
    assert.equal((await change(1)).status, 409);
    assert.equal((await (await get("/")).json()).title, "Sunday creek walk");
    const frozen = performance.now();
    await db.prepare("UPDATE walks SET frozen=1").run();
    assert.equal((await change(2)).status, 409);
    const data = {};
    for (const table of tables)
      data[table] = (
        await db.prepare("SELECT * FROM " + table + " ORDER BY id").all()
      ).results;
    const objects = {};
    for (const key of media) {
      const object = await bucket.get(key),
        bytes = Buffer.from(await object.arrayBuffer());
      const actual = Buffer.from(
        await (await get("/" + key, OWNER)).arrayBuffer(),
      );
      assert.deepEqual(actual, bytes);
      objects[key] = {
        bytes: bytes.length,
        hash: hash(bytes),
        type: object.httpMetadata.contentType,
      };
      await writeFile(join(root, key), bytes);
    }
    const archive = execFileSync(
      "git",
      [
        "archive",
        "--format=tar",
        code,
        "labs/recovery",
        "labs/platform/native-auth.mjs",
        "scripts/lib/playwright.mjs",
        "scripts/lib/owned-resources.mjs",
        "public/brand/composer-icon-20261018-180.png",
        "package.json",
        "pnpm-lock.yaml",
        "pnpm-workspace.yaml",
      ],
      { maxBuffer: 8388608 },
    );
    await writeFile(join(root, "source.tar"), archive);
    const sourceHash = hash(archive);
    const json = JSON.stringify({
      version: 1,
      code,
      sourceHash,
      schema,
      data,
      objects,
      redirects: { "/old": "/" },
      migration: 1,
      storage: ["DB", "MEDIA"],
    });
    assert(!json.includes(OWNER) && !json.includes(READER));
    await writeFile(join(root, "manifest.json"), json);
    result.bundle = {
      sourceHash,
      digest: hash(json),
      bytes: Buffer.byteLength(json),
      objects,
      counts: tables.map((t) => data[t].length),
    };
    const url = await worker.ready;
    return { frozen, url, digest: hash(json) };
  } finally {
    await worker.dispose();
  }
}
async function restore(root, target, expected) {
  const json = await readFile(join(root, "manifest.json"), "utf8");
  assert.equal(hash(json), expected, "Unexpected manifest");
  const manifest = JSON.parse(json);
  assert.equal(manifest.version, 1);
  assert.equal(manifest.migration, 1);
  assert.equal(manifest.code, code);
  assert.deepEqual(manifest.schema, schema);
  assert.equal(
    hash(await readFile(join(root, "source.tar"))),
    manifest.sourceHash,
  );
  assert.deepEqual(manifest.redirects, { "/old": "/" });
  for (const key of media)
    assert.equal(
      hash(await readFile(join(root, key))),
      manifest.objects[key].hash,
      "Missing or changed object",
    );
  await mkdir(target);
  for (const key of media) await copyFile(join(root, key), join(target, key));
  const db = new DatabaseSync(join(target, "state.sqlite"));
  try {
    db.exec("BEGIN");
    for (const ddl of schema) db.exec(ddl);
    for (const table of tables) {
      const cols = db
        .prepare("PRAGMA table_info(" + table + ")")
        .all()
        .map((row) => row.name);
      const insert = db.prepare(
        "INSERT INTO " +
          table +
          " VALUES (" +
          cols.map(() => "?").join(",") +
          ")",
      );
      for (const row of manifest.data[table])
        insert.run(...cols.map((key) => row[key]));
      assert.deepEqual(
        db
          .prepare("SELECT * FROM " + table + " ORDER BY id")
          .all()
          .map((row) => ({ ...row })),
        manifest.data[table],
      );
    }
    db.exec("COMMIT");
    return db.prepare("SELECT * FROM walks WHERE removed=0").get();
  } finally {
    db.close();
  }
}

async function startSite(run, root, data) {
  const path = join(root, "publisher");
  await cp("labs/recovery/publisher", path, { recursive: true });
  const child = run.spawn(process.execPath, ["serve.mjs"], {
    cwd: path,
    env: {
      PATH: process.env.PATH,
      HOME: root,
      EXIT_LAB: basename(root),
      EXIT_DATA: data,
      ASTRO_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  const signal = AbortSignal.timeout(45000);
  const [{ port }] = await Promise.race([
    once(child, "message", { signal }),
    once(child, "exit", { signal }).then(([code]) => {
      throw new Error("Publisher stopped before reporting its port (" + code + ")");
    }),
  ]);
  const origin = "http://localhost:" + port;
  return { origin, child };
}
async function site(run, root, data) {
  const { origin, child } = await startSite(run, root, data);
  const browser = await (await loadPlaywright()).chromium.launch();
  try {
    const { actors } = await authenticateNativeActors(
      browser,
      { root, origins: { composer: origin } },
      { actorRoles: [] },
    );
    const { page, user } = actors.owner;
    const admin = await page.goto(origin + "/_emdash/admin/", {
      waitUntil: "domcontentloaded",
    });
    assert(admin.ok());
    assert.equal(
      nativeData(await nativeCall(page, "/_emdash/api/auth/me")).role,
      50,
    );
    assert.equal((await fetch(origin + "/_emdash/api/auth/me")).status, 401);
    result.admin = { status: admin.status(), virtualPasskey: true };
    const db = new DatabaseSync(join(data, "state.sqlite"));
    try {
      assert.equal(
        db
          .prepare(
            "UPDATE access SET subject=? WHERE id='operator' AND active=1",
          )
          .run(user.id).changes,
        1,
      );
    } finally {
      db.close();
    }
    const call = async (path, body) =>
      nativeData(
        await nativeCall(page, "/_emdash/api/content/posts" + path, body),
      );
    const original = result.original;
    const created = await call("", {
      slug: "creek-walk",
      data: { title: original.title, excerpt: original.excerpt },
    });
    const id = "/" + created.item.id;
    const publicRead = async () => await (await fetch(origin + "/")).text();
    assert(!(await publicRead()).includes(original.title), "Draft leaked");
    await call(id + "/publish", {});
    const live = await publicRead();
    assert(
      live.includes(original.title) &&
        live.includes(original.excerpt) &&
        live.includes('rel="canonical"'),
      "Public article missing",
    );
    result.recoveryMs = elapsed(result.restoreStarted);
    result.downtimeMs = elapsed(result.frozen);
    assert.equal(
      (await fetch(origin + "/old", { redirect: "manual" })).status,
      301,
    );
    assert.equal((await fetch(origin + "/sheet")).status, 403);
    assert.equal(
      hash(Buffer.from(await (await fetch(origin + "/mark")).arrayBuffer())),
      result.bundle.objects.mark.hash,
    );
    const bytes = await page.evaluate(
      async () => await (await fetch("/sheet")).text(),
    );
    assert.equal(hash(bytes), result.bundle.objects.sheet.hash);
    const revision = await call(id);
    const title = "Sunday creek walk moves to gate three";
    const saved = await page.evaluate(
      async ({ id, title, rev }) => {
        const response = await fetch("/_emdash/api/content/posts" + id, {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            "X-EmDash-Request": "1",
          },
          body: JSON.stringify({
            data: {
              title,
              excerpt:
                "Meet at gate three at nine. The railway bridge is closed.",
            },
            _rev: rev,
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      { id, title, rev: revision._rev },
    );
    nativeData(saved);
    assert(!(await publicRead()).includes(title), "Unpublished change leaked");
    await call(id + "/publish", {});
    assert((await publicRead()).includes(title));
    const visitor = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await visitor.goto(origin);
    await visitor.locator("summary").click();
    assert(await visitor.locator("details p").isVisible());
    assert.equal(await visitor.title(), title);
    assert(await visitor.getByText(/The railway bridge is closed/).isVisible());
    assert(
      await visitor.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.argv[2])
      await visitor.screenshot({ path: join(process.argv[2], "phone.png") });
    await visitor.setViewportSize({ width: 1440, height: 920 });
    if (process.argv[2])
      await visitor.screenshot({ path: join(process.argv[2], "desktop.png") });
    assert.equal(
      await visitor.locator("img").evaluate((el) => el.naturalWidth),
      180,
    );
    assert.equal(
      await visitor.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    result.revised = title;
    result.region = await regional(run, root, data);
    const restoreStart = performance.now();
    const second = join(root, "restored");
    await mkdir(second);
    const backup = join(second, "data");
    await mkdir(backup);
    for (const key of media) await copyFile(join(data, key), join(backup, key));
    for (const name of ["publisher.sqlite", "state.sqlite"]) {
      const database = new DatabaseSync(join(data, name));
      try {
        database.prepare("VACUUM INTO ?").run(join(backup, name));
      } finally {
        database.close();
      }
    }
    const gone = once(child, "exit", { signal: AbortSignal.timeout(10000) });
    child.kill("SIGTERM");
    await gone;
    const restored = await startSite(run, second, backup);
    const redirect = await fetch(restored.origin + "/old", {
      redirect: "manual",
    });
    assert.equal(redirect.status, 301);
    assert.equal(
      new URL(redirect.headers.get("location"), restored.origin).pathname,
      "/",
    );
    const pageCopy = await fetch(restored.origin + "/");
    assert((await pageCopy.text()).includes(title));
    assert.equal((await fetch(restored.origin + "/sheet")).status, 403);
    const readback = new DatabaseSync(join(backup, "state.sqlite"), {
      readOnly: true,
    });
    try {
      assert.equal(
        readback.prepare("SELECT state FROM outbox").get().state,
        "confirmed",
      );
      assert.equal(
        readback.prepare("SELECT active FROM access WHERE id='former'").get()
          .active,
        0,
      );
      assert.equal(
        readback.prepare("SELECT removed FROM walks WHERE id=2").get().removed,
        1,
      );
    } finally {
      readback.close();
    }
    await page.goto(restored.origin + "/_emdash/api/auth/mode");
    const auth = "/_emdash/api/auth/";
    const options = nativeData(
      await nativeCall(page, auth + "passkey/options", {}),
    ).options;
    const credential = await page.evaluate(
      async (options) =>
        (
          await navigator.credentials.get({
            publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
          })
        ).toJSON(),
      options,
    );
    const signed = nativeData(
      await nativeCall(page, auth + "passkey/verify", { credential }),
    );
    assert.equal(signed.user.id, user.id);
    assert.equal(
      hash(
        Buffer.from(
          await (await fetch(restored.origin + "/mark")).arrayBuffer(),
        ),
      ),
      result.bundle.objects.mark.hash,
    );
    assert.equal(
      hash(
        await page.evaluate(async () => await (await fetch("/sheet")).text()),
      ),
      result.bundle.objects.sheet.hash,
    );
    result.backupRecoveryMs = elapsed(restoreStart);
  } finally {
    await browser.close();
  }
}
await mkdir("output", { recursive: true });
await withOwnedResources(
  { label: "creek-exit", tempRoot: resolve("output"), timeoutMs: 150000 },
  async (run) => {
    const root = run.directory(await mkdtemp(resolve("output/exit-")));
    const bundle = join(root, "bundle"),
      data = join(root, "data");
    await mkdir(bundle);
    const { url, frozen, digest } = await source(bundle);
    result.frozen = frozen;
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(2000) }));
    await assert.rejects(restore(bundle, data, "wrong"), /Unexpected manifest/);
    const originalMark = await readFile(join(bundle, "mark"));
    await writeFile(join(bundle, "mark"), "partial");
    await assert.rejects(
      restore(bundle, data, digest),
      /Missing or changed object/,
    );
    await writeFile(join(bundle, "mark"), originalMark);
    const originalManifest = await readFile(join(bundle, "manifest.json"));
    const incompatible = JSON.stringify({
      ...JSON.parse(originalManifest),
      migration: 2,
    });
    await writeFile(join(bundle, "manifest.json"), incompatible);
    await assert.rejects(
      restore(bundle, data, hash(incompatible)),
      assert.AssertionError,
    );
    await writeFile(join(bundle, "manifest.json"), originalManifest);
    result.restoreStarted = performance.now();
    result.original = await restore(bundle, data, digest);
    await site(run, root, data);
    delete result.frozen;
    delete result.restoreStarted;
  },
);
result.totalMs = elapsed(start);
result.retained = {
  acknowledgedRevision: result.original.revision,
  lostWrites: 0,
  deleted: 1,
  revoked: 1,
};
result.cleanup = "complete";
console.log(JSON.stringify(result, null, 2));
