import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { providerOperations } from "../../../src/lib/provider-operations.ts";
import {
  openLocalDatabase,
  ensureWorkspace,
} from "../../../scripts/lib/agent-proposal-local-db.mjs";
import {
  provisionAgentGrant,
  issueAgentGrantConnection,
  createAgentBriefing,
  readAgentGrantScope,
  submitAgentProposalViaConnection,
} from "../../../src/lib/agent-proposals.ts";
import p from "./protocol.json" with { type: "json" };

const here = fileURLToPath(new URL(".", import.meta.url));
const deps = resolve(process.argv[2]);
const tools = createRequire(join(deps, "package.json"));
const local = createRequire(createRequire(import.meta.url).resolve("wrangler"));
const { Miniflare, convertV4MiniflareOptions } = local("miniflare");
const { build } = local("esbuild");
const digest = (data) => createHash("sha256").update(data).digest("hex");
const dir = mkdtempSync(join(tmpdir(), "composer-tools-"));
const now = "2026-12-27T00:00:00.000Z";
const args = { account: p.account, profile: p.profile };
const owner = { id: "fictional-owner-0001", name: "Taylor Example" };
const environment = { id: p.profile, kind: "preview", account: p.account };
const clock = { now };
const proof = {
  schema: "composer.tooling-comparison/1",
  started: new Date(),
  node: process.version,
  plan: digest(readFileSync(join(here, "protocol.json"))),
  runs: [],
  model: null,
  usage: null,
  providerWrites: 0,
};
const ms = (t) => Math.round((performance.now() - t) * 1000) / 1000;
const timeout = setTimeout(() => {
  console.error("Trial exceeded time budget.");
  process.exit(1);
}, p.limits.runtimeMs);
async function fixture(label) {
  const workspace = "ws-fiction-trail";
  const store = openLocalDatabase(join(dir, label + ".sqlite"));
  const { db, sqlite } = store;
  ensureWorkspace(sqlite, workspace, "Fictional trail");
  const grant = await provisionAgentGrant(
    db,
    {
      workspace,
      app: p.worker,
      environment,
      rolePack: "programmer",
      agent: { id: "agent:codex/lane-d", name: "Fictional builder" },
      owner,
      fallback: { id: "fictional-owner-0002", name: "Second Example" },
      issuedBy: owner.name,
      expiresAt: "2026-12-28T00:00:00Z",
    },
    clock,
  );
  const connection = await issueAgentGrantConnection(
    db,
    { workspace, grant: grant.id, actor: owner },
    clock,
  );
  const auth = {
    workspace,
    grant: grant.id,
    token: connection.connection.token,
  };
  const evidence = [
    {
      id: "ev-01",
      kind: "test",
      source: "local://fixture/test",
      environment: p.profile,
      observedAt: now,
      summary: "The database ID differs from the declaration.",
    },
  ];
  const brief = await createAgentBriefing(
    db,
    { workspace, grant: grant.id, asOf: now, evidence },
    clock,
  );
  const count = () =>
    ["proposals", "proposal_versions"].map(
      (name) =>
        sqlite.prepare("SELECT COUNT(*) AS n FROM creator_agent_" + name).get()
          .n,
    );
  let state = "ok",
    writes = 0;
  const handle = async (name, input) => {
    if (
      !Object.hasOwn(p.operations, name) ||
      Object.keys(input).sort().join() !== "account,profile"
    )
      return { error: "malformed" };
    if (state === "cancelled") return { error: "cancelled" };
    let scope;
    try {
      scope = await readAgentGrantScope(
        db,
        state === "missing" ? { workspace } : auth,
        state === "expired" ? { now: "2026-12-29T00:00:00Z" } : clock,
      );
    } catch {
      return { error: "denied" };
    }
    if (
      scope.environment.account !== input.account ||
      scope.environment.id !== input.profile
    )
      return { error: "denied" };
    const declaration = {
      account: p.account,
      resources: [
        {
          kind: "worker",
          name: p.worker,
          id: null,
          tags: [],
          source: "wrangler.jsonc",
          identityRecorded: true,
          checks: [
            {
              field: "binding:DB",
              expected: p.database,
              source: "wrangler.jsonc:d1_databases",
            },
          ],
        },
      ],
    };
    const snapshot = {
      observedAt: now,
      account: p.account,
      scope: "composer",
      resources: [
        {
          kind: "worker",
          name: p.worker,
          id: p.worker,
          observedAt: now,
          facts: {
            settingsRead: true,
            bindings: [
              { type: "d1", name: "DB", databaseId: p.observed },
              { type: "r2_bucket", name: "MEDIA", bucketName: p.bucket },
            ],
          },
        },
        { kind: "d1", id: p.database, name: p.observed },
        { kind: "r2", id: p.bucket, name: p.bucket },
      ],
      lists: { kv: "read", r2: "read", d1: "read", worker: "read" },
    };
    const result = providerOperations(
      declaration,
      snapshot,
      null,
      Date.parse(now),
    );
    const [review] = result.resources[0].bindingReviews;
    if (name === "inspect") {
      const inaccessible = structuredClone(snapshot);
      inaccessible.lists.kv = "refused";
      const list = (s) =>
        s.lists.kv === "read"
          ? s.resources.filter((x) => x.kind === "kv").length
          : "refused";
      return {
        worker: result.resources[0].id,
        d1: result.resources[1].id,
        r2: result.resources[2].id,
        empty: list(snapshot),
        denied: list(inaccessible),
      };
    }
    if (name === "diagnose") return review;
    const source = { kind: "local-path", path: "fixture/declaration.json" };
    const bytes = JSON.stringify(declaration);
    const receipt = await submitAgentProposalViaConnection(
      db,
      {
        ...auth,
        briefing: brief.id,
        source,
        evidence: ["ev-01"],
        risk: "medium",
        change: {
          kind: "actions",
          summary: "Review a preview database mismatch before deployment.",
          actions: [
            {
              op: "edit",
              target: "wrangler.jsonc",
              detail:
                "Check DB against " +
                review.expected +
                " before release. No deployment is authorised.",
            },
          ],
        },
      },
      {
        now,
        source: {
          ...source,
          contentHash: digest(bytes),
          bytes: Buffer.byteLength(bytes),
          files: 1,
          checkedAt: now,
        },
      },
    );
    if (++writes === 1) return { error: "lost-reply" };
    return { deduplicated: receipt.deduplicated, counts: count() };
  };
  return { handle, count, set: (v) => (state = v), close: store.close };
}
async function route(label, handle) {
  if (label === "direct")
    return { call: handle, catalogue: p.operations, close: () => {} };
  if (label === "mcp") {
    const { Client } = tools("@modelcontextprotocol/sdk/client/index.js");
    const { Server } = tools("@modelcontextprotocol/sdk/server/index.js");
    const { InMemoryTransport } = tools(
      "@modelcontextprotocol/sdk/inMemory.js",
    );
    const { ListToolsRequestSchema, CallToolRequestSchema } = tools(
      "@modelcontextprotocol/sdk/types.js",
    );
    const [a, b] = InMemoryTransport.createLinkedPair();
    const server = new Server(
      { name: "local-fixture", version: "1" },
      { capabilities: { tools: {} } },
    );
    const client = new Client({ name: "local-reader", version: "1" });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: Object.entries(p.operations).map(([name, description]) => ({
        name,
        description,
        inputSchema: {
          type: "object",
          properties: {
            account: { type: "string" },
            profile: { type: "string" },
          },
          required: ["account", "profile"],
          additionalProperties: false,
        },
      })),
    }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(await handle(params.name, params.arguments)),
        },
      ],
    }));
    await Promise.all([client.connect(a), server.connect(b)]);
    return {
      catalogue: await client.listTools(),
      call: async (name, input) =>
        JSON.parse(
          (await client.callTool({ name, arguments: input })).content[0].text,
        ),
      close: () => Promise.all([client.close(), server.close()]),
    };
  }
  const script = (
    await build({
      entryPoints: [join(here, "connector.mjs")],
      write: false,
      bundle: true,
      external: ["cloudflare:*"],
      format: "esm",
      platform: "neutral",
      conditions: ["workerd", "import"],
      nodePaths: [join(deps, "node_modules")],
    })
  ).outputFiles[0].text;
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "trial",
          modules: true,
          script,
          compatibilityDate: "2026-10-01",
          durableObjects: { LAB: { className: "Lab", useSQLite: true } },
          workerLoaders: { LOADER: {} },
          outboundService: () => new Response(null, { status: 403 }),
          serviceBindings: {
            FIXTURE: async (req) =>
              Response.json(
                await handle(
                  new URL(req.url).pathname.slice(1),
                  await req.json(),
                ),
              ),
          },
        },
      ],
    }),
  );
  const call = async (name, input = {}) =>
    (
      await mf.dispatchFetch("http://localhost/", {
        method: "POST",
        body: JSON.stringify({ name, args: input }),
      })
    ).json();
  try {
    return {
      catalogue: await call("catalogue"),
      call,
      close: () => mf.dispose(),
    };
  } catch (e) {
    await mf.dispose();
    throw e;
  }
}
try {
  for (const label of ["direct", "mcp", "code"]) {
    const f = await fixture(label),
      start = performance.now(),
      r = await route(label, f.handle);
    try {
      const record = {
        label,
        setupMs: ms(start),
        catalogueBytes: Buffer.byteLength(JSON.stringify(r.catalogue)),
        catalogueHash: digest(JSON.stringify(r.catalogue)),
        tasks: [],
      };
      for (const name of Object.keys(p.operations))
        assert(JSON.stringify(r.catalogue).includes(name));
      for (const name of ["inspect", "diagnose"]) {
        const t = performance.now(),
          result = await r.call(name, args);
        record.tasks.push({ name, ms: ms(t), result });
        if (name === "inspect")
          assert.deepEqual(result, {
            worker: p.worker,
            d1: p.database,
            r2: p.bucket,
            empty: 0,
            denied: "refused",
          });
        else {
          assert.equal(result.source, "wrangler.jsonc:d1_databases");
          assert.equal(result.expected, p.database);
          assert.equal(result.observed, p.observed);
        }
      }
      const negatives = [
        ["ok", { ...args, account: "different" }],
        ["ok", { ...args, profile: "another" }],
        ["ok", { ...args, extra: true }],
        ["expired", args],
        ["missing", args],
        ["cancelled", args],
      ];
      for (const [state, input] of negatives) {
        f.set(state);
        const denied = await r.call("propose", input);
        assert(
          ["denied", "malformed", "cancelled"].includes(denied.error),
          JSON.stringify(denied),
        );
        assert.deepEqual(f.count(), [0, 0]);
      }
      f.set("ok");
      if (label === "code") {
        record.policy = await r.call("policy");
        assert.deepEqual(record.policy, [
          "paused",
          true,
          "paused",
          "completed",
          "reviewed",
        ]);
      }
      const t = performance.now();
      assert.deepEqual(await r.call("propose", args), { error: "lost-reply" });
      assert.deepEqual(f.count(), [1, 1]);
      const result = await r.call("propose", args);
      assert.deepEqual(result, { deduplicated: true, counts: [1, 1] });
      record.tasks.push({
        name: "propose",
        ms: ms(t),
        denials: negatives.length,
        retries: 1,
        result,
      });
      proof.runs.push(record);
    } finally {
      await r.close();
      f.close();
    }
  }
  const cf = (...cmd) =>
    spawnSync(resolve(here, "../../../node_modules/.bin/cf"), cmd, {
      encoding: "utf8",
      cwd: resolve(here, "../../.."),
      timeout: 9000,
      env: { HOME: dir, PATH: process.env.PATH, CF_CLI_SEND_METRICS: "false" },
    });
  const t = performance.now(),
    schemas = [];
  for (const name of ["workers get", "d1 get", "r2 buckets get"]) {
    const res = cf("schema", ...name.split(" "));
    assert.equal(res.status, 0);
    const spec = JSON.parse(res.stdout);
    assert.equal(spec.operationId, name.replaceAll(" ", "."));
    schemas.push({
      operation: spec.operationId,
      sha: digest(res.stdout),
      bytes: Buffer.byteLength(res.stdout),
    });
  }
  const unsupported = cf("workers", "get", p.worker, "--local");
  const unsupportedLocal =
    unsupported.status !== 0 &&
    /no local equivalent/.test(unsupported.stdout + unsupported.stderr);
  proof.runs.push({
    label: "cf",
    ms: ms(t),
    schemas,
    status: unsupported.status,
    signal: unsupported.signal,
    inspect: unsupportedLocal
      ? "unsupported local Worker read"
      : "inconclusive local probe",
    diagnose: "blocked",
    propose: "unsupported local Composer grant",
  });
  console.log(JSON.stringify(proof, null, 2));
} finally {
  clearTimeout(timeout);
  rmSync(dir, { recursive: true, force: true });
}
