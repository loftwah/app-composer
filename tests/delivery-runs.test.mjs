import test from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { manageDeliveryRuns } from "../src/lib/delivery-runs.ts";
import { deliveryRunList, deliveryRunRecord } from "../src/lib/delivery-runs-contract.ts";
import { parseApiResponse } from "emdash/plugin-utils";
import { creatorPlugin } from "../src/lib/creator-plugin.ts";
import { expectedOutput } from "../scripts/cf-output.mjs";
import { runDeliveryJourney } from "../scripts/delivery-journey.mjs";

// Follow the packaged test entry to the unmodified EmDash policy dispatcher.
const testRuntime = new URL(
  import.meta.resolve("emdash/internal/plugin-test-runtime"),
);
const dispatchExport = readFileSync(testRuntime, "utf8").match(
  /import \{[^}]*?([A-Za-z]+) as dispatchPluginApiRequest[^}]*?\} from "([^"]+)"/,
);
assert.ok(
  dispatchExport,
  "Installed EmDash must expose its production plugin dispatcher",
);
const dispatchPluginApiRequest = (
  await import(new URL(dispatchExport[2], testRuntime))
)[dispatchExport[1]];

const root = fileURLToPath(new URL("..", import.meta.url));
const origin = "https://composer.loftwah.com";
const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../migrations/0023_delivery_runs.sql", import.meta.url),
      "utf8",
    ),
  );
  const statement = (sql, params = []) => ({
    bind(...values) {
      return statement(sql, values);
    },
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { success: true, results: sqlite.prepare(sql).all(...params) };
    },
    async run() {
      const result = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(result.changes) } };
    },
  });
  return { db: { prepare: statement }, sqlite };
}

const runtime = (db) => ({
  DB: db,
  PUBLIC_ORIGIN: origin,
  RESOURCE_ENVIRONMENT: "production",
});
const admin = { id: "fictional-owner-0001", name: "Fictional owner", role: 50 };

function context({
  method = "GET",
  body = null,
  search = "",
  role = 50,
  requestOrigin = origin,
} = {}) {
  const request = new Request(
    origin + "/_emdash/api/plugins/composer-stacks/deliveryRead" + search,
    {
      method,
      headers: { Origin: requestOrigin, "Content-Type": "application/json" },
      body: body === null ? undefined : JSON.stringify(body),
    },
  );
  return { user: { ...admin, role }, request, input: body ?? undefined };
}

function workspaceFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "composer-delivery-runs-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  copyFileSync(join(root, "wrangler.jsonc"), join(directory, "wrangler.jsonc"));
  copyFileSync(
    join(root, "composition.lock.json"),
    join(directory, "composition.lock.json"),
  );
  const output = expectedOutput(config, "preview");
  const build = join(directory, ".cloudflare/output/v1");
  const worker = join(build, "workers/default");
  mkdirSync(join(worker, "assets"), { recursive: true });
  writeFileSync(join(build, "config.json"), JSON.stringify(output.config));
  writeFileSync(join(worker, "worker.config.json"), JSON.stringify(output.worker));
  writeFileSync(join(worker, "assets/app.js"), "console.log(1)\n");
  return directory;
}

const source = {
  available: true,
  repository: "loftwah/app-composer",
  branch: "main",
  commit: "a".repeat(40),
  originCommit: "a".repeat(40),
  dirty: false,
  pushed: true,
};

async function candidateReceipt(t) {
  return await runDeliveryJourney({
    workspace: workspaceFixture(t),
    mode: "candidate",
    source,
    environment: { HOME: "/tmp" },
    execute: async () => {},
    verify: async () => assert.fail("candidate must not verify live"),
  });
}

test("the route requires a signed-in administrator", async (t) => {
  const { db } = database();
  await assert.rejects(
    manageDeliveryRuns(context({ role: 20 }), runtime(db)),
    (error) => error.status === 403,
  );
  await assert.rejects(
    manageDeliveryRuns(
      { user: undefined, request: context().request, input: undefined },
      runtime(db),
    ),
    (error) => error.status === 403,
  );
});

test("a non-production origin or environment is refused", async (t) => {
  const { db } = database();
  await assert.rejects(
    manageDeliveryRuns(
      context({ requestOrigin: "https://example.invalid" }),
      runtime(db),
    ),
    (error) => error.status === 403,
  );
  await assert.rejects(
    manageDeliveryRuns(
      context(),
      { DB: db, PUBLIC_ORIGIN: origin, RESOURCE_ENVIRONMENT: "preview" },
    ),
    (error) => error.status === 403,
  );
  await assert.rejects(
    manageDeliveryRuns(context({ search: "?all=1" }), runtime(db)),
    (error) => error.status === 400,
  );
});

test("a real candidate receipt is recorded once and listed as evidence", async (t) => {
  const { db, sqlite } = database();
  const receipt = await candidateReceipt(t);
  assert.equal(receipt.state, "passed");
  const recorded = await manageDeliveryRuns(
    context({ method: "POST", body: { action: "record", receipt } }),
    runtime(db),
  );
  const body = deliveryRunRecord.parse(recorded);
  assert.equal(body.ok, true);
  assert.equal(body.created, true);
  assert.equal(body.runs.length, 1);
  const [run] = body.runs;
  assert.equal(run.runner, "local");
  assert.equal(run.mode, "candidate");
  assert.equal(run.state, "passed");
  assert.equal(run.commit, source.commit);
  assert.equal(run.releasePerformed, false);
  assert.equal(run.verificationPerformed, false);
  assert.match(run.artefactDigest, /^sha256:[a-f0-9]{64}$/);
  assert.ok(run.artefactFiles >= 1);
  assert.equal(run.receipt.schema, "app-composer.delivery-receipt/1");

  const again = await manageDeliveryRuns(
    context({ method: "POST", body: { action: "record", receipt } }),
    runtime(db),
  );
  const repeated = deliveryRunRecord.parse(again);
  assert.equal(repeated.created, false);
  assert.equal(repeated.runs.length, 1);
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM composer_delivery_runs").get()
      .count,
    1,
  );

  const listed = await manageDeliveryRuns(context(), runtime(db));
  const list = deliveryRunList.parse(listed);
  assert.equal(list.runs.length, 1);
  assert.equal(list.retention.stored, 1);
  assert.deepEqual(list.retention.maximum, 20);
  const serialised = JSON.stringify(list);
  assert.doesNotMatch(serialised, /OWNER_API_TOKEN|EMDASH_ENCRYPTION_KEY|SHOWCASE_OWNER_TOKEN/);
});

test("a receipt recorded before the approval-binding slice remains readable", async (t) => {
  const { db } = database();
  const receipt = await candidateReceipt(t);
  const legacy = structuredClone(receipt);
  delete legacy.approval.binding;
  delete legacy.credentials;
  const recorded = await manageDeliveryRuns(
    context({ method: "POST", body: { action: "record", receipt: legacy } }),
    runtime(db),
  );
  const body = deliveryRunRecord.parse(recorded);
  assert.equal(body.ok, true);
  assert.equal(body.runs.length, 1);
  assert.equal(body.runs[0].receipt.approval.binding, undefined);
  assert.equal(body.runs[0].receipt.credentials, undefined);
});

test("an incomplete or extended receipt is refused without a row", async (t) => {
  const { db, sqlite } = database();
  const receipt = await candidateReceipt(t);
  for (const invalid of [
    { ...receipt, extra: "field" },
    { ...receipt, schema: "app-composer.delivery-receipt/2" },
    { ...receipt, mode: "deploy" },
    { ...receipt, runner: { ...receipt.runner, kind: "teamcity" } },
    { ...receipt, steps: [{ id: "local-checks" }] },
    { ...receipt, candidate: null },
  ]) {
    await assert.rejects(
      manageDeliveryRuns(
        context({ method: "POST", body: { action: "record", receipt: invalid } }),
        runtime(db),
      ),
      (error) => error.status === 400,
    );
  }
  await assert.rejects(
    manageDeliveryRuns(
      context({ method: "POST", body: { action: "delete", receipt } }),
      runtime(db),
    ),
    (error) => error.status === 400,
  );
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM composer_delivery_runs").get()
      .count,
    0,
  );
});

test("bounded retention keeps only the newest receipts", async (t) => {
  const { db, sqlite } = database();
  const receipt = await candidateReceipt(t);
  for (let index = 0; index < 22; index += 1) {
    const variant = {
      ...receipt,
      generatedAt: new Date(Date.UTC(2026, 10, 8, 0, index)).toISOString(),
    };
    await manageDeliveryRuns(
      context({ method: "POST", body: { action: "record", receipt: variant } }),
      runtime(db),
    );
  }
  const count = sqlite
    .prepare("SELECT COUNT(*) AS count FROM composer_delivery_runs")
    .get().count;
  assert.equal(count, 20);
  const listed = await manageDeliveryRuns(context(), runtime(db));
  const list = deliveryRunList.parse(listed);
  assert.equal(list.runs.length, 20);
  assert.ok(list.runs[0].generatedAt > list.runs.at(-1).generatedAt);
});

test("the EmDash policy dispatcher admits only an administrator to the delivery routes", async (t) => {
  const { db } = database();
  const hostRuntime = runtime(db);
  const receipt = await candidateReceipt(t);
  const definition = creatorPlugin("fictional-admin-entry", hostRuntime);
  const host = {
    getPluginRouteMeta(plugin, path) {
      if (plugin === "composer-stacks") return definition.routes[path.slice(1)] ?? null;
      return null;
    },
    async handlePluginApiRoute(plugin, method, path, request, user) {
      const input =
        method === "GET"
          ? Object.fromEntries(new URL(request.url).searchParams)
          : await request.json();
      const data = await definition.routes[path.slice(1)].handler({ request, input, user });
      return { success: true, data };
    },
  };
  const dispatch = (user, path, input = null) => {
    const reading = path.endsWith("Read");
    const request = new Request(
      origin + "/_emdash/api/plugins/composer-stacks" + path,
      {
        method: reading ? "GET" : "POST",
        headers: { Origin: origin, "X-EmDash-Request": "1" },
        ...(reading ? {} : { body: JSON.stringify(input) }),
      },
    );
    return dispatchPluginApiRequest({ runtime: host, pluginId: "composer-stacks", path, request, user });
  };
  assert.equal((await dispatch(undefined, "/deliveryRead")).status, 401);
  for (const role of [10, 20, 30, 40]) {
    assert.equal((await dispatch({ ...admin, role }, "/deliveryRead")).status, 403);
    assert.equal(
      (await dispatch({ ...admin, role }, "/deliveryWrite", { action: "record", receipt })).status,
      403,
    );
  }
  const read = await dispatch({ ...admin, role: 50 }, "/deliveryRead");
  assert.equal(read.status, 200);
  const readBody = deliveryRunList.parse(await parseApiResponse(read));
  assert.deepEqual(readBody.runs, []);
  const write = await dispatch({ ...admin, role: 50 }, "/deliveryWrite", { action: "record", receipt });
  assert.equal(write.status, 200);
  const written = deliveryRunRecord.parse(await parseApiResponse(write));
  assert.equal(written.created, true);
  assert.equal(written.runs.length, 1);
});

test("only a successful independent read of the recorded target can verify a receipt", async (t) => {
  const { db, sqlite } = database();
  const submit = receipt => manageDeliveryRuns(
    context({ method: "POST", body: { action: "record", receipt } }), runtime(db),
  );
  const journey = mode => runDeliveryJourney({
    workspace: workspaceFixture(t), mode, source, environment: { HOME: "/tmp" },
    execute: async () => {}, verify: async () => {},
  });
  const verify = await journey("verify");
  for (const mode of ["verify", "release"]) {
    const run = mode === "verify" ? verify : await journey(mode);
    assert.equal(run.state, "passed");
    for (const patch of [
      { independent: false }, { performed: false }, { origin: null },
      { origin: "https://another.example" },
    ]) {
      await assert.rejects(submit({
        ...run, verification: { ...run.verification, ...patch },
      }), error => error.status === 400);
    }
    for (const patch of [
      { target: null }, { steps: [] }, { state: "failed" },
      { steps: [{ ...run.steps[0], state: "failed" }] },
    ]) await assert.rejects(submit({ ...run, ...patch }), error => error.status === 400);
  }
  await assert.rejects(submit({
    ...verify, steps: [{ ...verify.steps[0], command: "different verifier" }],
  }), error => error.status === 400);
  for (const mode of ["candidate", "local"]) {
    await assert.rejects(submit({ ...await journey(mode), verification: verify.verification }),
      error => error.status === 400);
  }
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM composer_delivery_runs").get().n, 0);
  for (const mode of ["verify", "release", "candidate", "local"]) {
    const saved = deliveryRunRecord.parse(await submit(await journey(mode)));
    assert.equal(saved.created, true);
  }
});

test("historical conflicting evidence stays readable without certifying a live read", async (t) => {
  const { db, sqlite } = database();
  const receipt = await runDeliveryJourney({
    workspace: workspaceFixture(t), mode: "verify", source,
    environment: { HOME: "/tmp" }, verify: async () => {},
  });
  const record = value => manageDeliveryRuns(
    context({ method: "POST", body: { action: "record", receipt: value } }), runtime(db),
  );
  const { id } = await record(receipt);
  receipt.verification.independent = false;
  sqlite.prepare("UPDATE composer_delivery_runs SET receipt_json=? WHERE id=?")
    .run(JSON.stringify(receipt), id);
  const next = deliveryRunRecord.parse(await record(await candidateReceipt(t)));
  assert.equal(next.runs.length, 2);
  const list = deliveryRunList.parse(await manageDeliveryRuns(context(), runtime(db)));
  const historical = list.runs.find(run => run.id === id);
  assert.equal(historical.receipt.state, "passed");
  assert.equal(historical.receipt.verification.independent, false);
  assert.equal(historical.verificationPerformed, false);
  await assert.rejects(record(historical.receipt), error => error.status === 400);
});
