// Local-only CODEMODE-01 case. Uses the SDK and SQLite approach from #992.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { hash } from "node:crypto";
import plan from "./handoff-plan.json" with { type: "json" };
import { fixture, request } from "./handoff-fixture.mjs";
assert.equal(
  process.env.CODEMODE_CANARY,
  "fictional",
  "Run with the isolated environment documented in README.",
);
const deps = resolve(process.argv[2]);
const sdk = createRequire(join(deps, "package.json"));
const local = createRequire(createRequire(import.meta.url).resolve("wrangler"));
const { Miniflare, convertV4MiniflareOptions } = local("miniflare");
const { build } = local("esbuild");
const { Client } = sdk("@modelcontextprotocol/sdk/client/index.js");
const { Server } = sdk("@modelcontextprotocol/sdk/server/index.js");
const { InMemoryTransport } = sdk("@modelcontextprotocol/sdk/inMemory.js");
const { ListToolsRequestSchema, CallToolRequestSchema } = sdk(
  "@modelcontextprotocol/sdk/types.js",
);
for (const [name, v] of Object.entries(plan.dependencies))
  assert.equal(
    JSON.parse(readFileSync(join(deps, "node_modules", name, "package.json")))
      .version,
    v,
  );
const digest = (path) => hash("sha256", readFileSync(path));
const started = new Date().toISOString();
const ms = (start) => Math.round((performance.now() - start) * 1000) / 1000;
const root = mkdtempSync(join(tmpdir(), "handoff-case-"));
const timeout = setTimeout(() => {
  console.error("Stopped at the fixture deadline.");
  process.exit(1);
}, plan.limits.wallMs);
let f;
let counter = 0;
const fresh = async () => {
  f?.close();
  f = await fixture(join(root, ++counter + ".sqlite"));
};
const start = performance.now();
const [a, b] = InMemoryTransport.createLinkedPair();
const server = new Server(
  { name: "trial", version: "1" },
  { capabilities: { tools: {} } },
);
const client = new Client({ name: "local", version: "1" });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: ["inspect", "propose"].map((name) => {
    const keys =
      name === "inspect"
        ? ["app", "environment"]
        : ["app", "environment", "from", "to"];
    return {
      name,
      inputSchema: {
        type: "object",
        properties: Object.fromEntries(
          keys.map((k) => [k, { type: "string" }]),
        ),
        required: keys,
        additionalProperties: false,
      },
    };
  }),
}));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => ({
  content: [
    {
      type: "text",
      text: JSON.stringify(await f.handle(params.name, params.arguments)),
    },
  ],
}));
await Promise.all([client.connect(a), server.connect(b)]);
const mcp = async (name, args) =>
  JSON.parse(
    (await client.callTool({ name, arguments: args })).content[0].text,
  );
const mcpSetupMs = ms(start);
const buildStart = performance.now();
const script = (
  await build({
    entryPoints: [new URL("./handoff-worker.mjs", import.meta.url).pathname],
    write: false,
    bundle: true,
    external: ["cloudflare:*"],
    format: "esm",
    platform: "neutral",
    conditions: ["workerd", "import"],
    nodePaths: [join(deps, "node_modules")],
  })
).outputFiles[0].text;
let egress = 0;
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
        outboundService: () => {
          egress++;
          return new Response(null, { status: 403 });
        },
        serviceBindings: {
          FIXTURE: async (req) =>
            Response.json(
              await f.handle(
                new URL(req.url).pathname.slice(1),
                await req.json(),
              ),
            ),
        },
      },
    ],
  }),
);
await mf.ready;
const workerdSetupMs = ms(buildStart);
const run = async (action, params = {}) => {
  const response = await mf.dispatchFetch("http://localhost/", {
    method: "POST",
    body: JSON.stringify({ action, ...params }),
  });
  assert.equal(response.status, 200);
  return response.json();
};
const expected = {
  ...request(plan.apps[1]),
  from: plan.expected[1],
  to: plan.expected[0],
};
async function pause(mode) {
  const result = await run(mode);
  assert.equal(result.status, "paused");
  assert.equal(result.pending.length, 1);
  const [{ connector, method, args, seq }] = result.pending;
  assert.equal(connector, "preview");
  assert.equal(method, "propose");
  assert.deepEqual(args, expected);
  assert.deepEqual(f.counts(), [0, 0, 0]);
  return { executionId: result.executionId, seq };
}
try {
  const runs = [];
  let saved = false,
    saveMs;
  for (const mode of plan.modes) {
    await fresh();
    const clock = performance.now();
    let pending;
    if (mode === "mcp") {
      const [producer, consumer] = await Promise.all(
        plan.apps.map((app) => mcp("inspect", request(app))),
      );
      assert.deepEqual(
        { ...request(consumer.app), from: consumer.feed, to: producer.feed },
        expected,
      );
    } else pending = await pause(mode);
    const pauseMs = ms(clock);
    assert.deepEqual(f.counts(), [0, 0, 0]);
    f.approve();
    const result = pending
      ? (await run("approve", pending)).result
      : await mcp("propose", expected);
    assert.equal(result.status, "submitted");
    const proposalMs = ms(clock);
    const handoff = await f.finish();
    assert.deepEqual(
      f.trace.map((x) => x.action),
      ["inspect", "inspect", "propose"],
    );
    const entry = {
      mode,
      pauseMs,
      proposalMs,
      elapsedMs: ms(clock),
      outer: pending ? 1 : 3,
      nested: f.trace,
      approvals: 2,
      handoff,
    };
    runs.push(entry);
    if (mode === "program" && !saved) {
      const before = performance.now();
      assert.deepEqual(await run("save", pending), ["compare-feeds"]);
      saveMs = ms(before);
      saved = true;
    }
  }
  const controls = {};
  await fresh();
  const first = request(plan.apps[0]);
  assert.equal(
    (await mcp("inspect", { ...first, app: "other-app" })).error,
    "denied",
  );
  assert.equal(
    (await mcp("inspect", { ...first, environment: "production" })).error,
    "denied",
  );
  assert.equal(
    (await mcp("inspect", { ...first, extra: "unrequested" })).error,
    "malformed",
  );
  assert.equal((await mcp("publish", first)).error, "denied");
  assert.equal((await mcp("propose", expected)).error, "denied");
  f.expire();
  assert.equal((await mcp("inspect", first)).error, "denied");
  assert.deepEqual(f.counts(), [0, 0, 0]);
  controls.scopeAndArguments = true;
  await fresh();
  for (const app of plan.apps) {
    const read = await mcp("inspect", request(app));
    assert.deepEqual(Object.keys(read).sort(), ["app", "feed", "source"]);
    assert(!JSON.stringify(read).includes("publish"));
  }
  controls.untrustedNoteFiltered = true;
  assert.equal((await mcp("propose", expected)).error, "denied");
  f.approve();
  const concurrent = await Promise.all([
    mcp("propose", expected),
    mcp("propose", expected),
  ]);
  assert.equal(concurrent.filter((r) => r.status === "submitted").length, 1);
  assert(
    concurrent.every((r) =>
      ["submitted", "duplicate", "pending"].includes(r.status ?? r.error),
    ),
  );
  assert.deepEqual(f.counts(), [1, 1, 0]);
  controls.concurrentSingleProposal = true;
  assert.equal(
    (await mcp("propose", { ...expected, to: "feed-v3" })).error,
    "denied",
  );
  assert.deepEqual(f.counts(), [1, 1, 0]);
  assert.equal((await mcp("propose", expected)).status, "duplicate");
  await mcp("inspect", first);
  assert.equal((await mcp("inspect", first)).error, "budget");
  controls.perCallBudget = true;
  await fresh();
  const denied = await pause("program");
  assert.equal(await run("reject", denied), true);
  assert.deepEqual(f.counts(), [0, 0, 0]);
  controls.rejection = true;
  await fresh();
  const expired = await pause("snippet");
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(await run("expire", expired), true);
  assert.deepEqual(f.counts(), [0, 0, 0]);
  controls.expiry = true;
  await fresh();
  const pending = await pause("snippet");
  f.approve();
  await f.revoke(plan.apps[0]);
  const revoked = await run("approve", pending);
  assert.equal(revoked.result.error, "denied");
  assert.deepEqual(f.counts(), [0, 0, 0]);
  controls.revokedAfterPause = true;
  assert.equal((await run("egress")).result, "blocked");
  assert.equal(egress, 0);
  controls.outbound = true;
  const ambient = (await run("ambient")).result;
  assert.deepEqual(ambient, ["object", "undefined", "undefined", true]);
  controls.ambientCanaryHidden = true;
  controls.unknownToolDenied = true;
  assert.equal((await run("oversize")).status, "oversize");
  controls.largeReturn = true;
  const nonReturningStart = performance.now();
  const timed = await run("timeout");
  const nonReturningMs = ms(nonReturningStart);
  assert.equal(timed.status, "error");
  controls.nonReturning = true;
  console.log(
    JSON.stringify(
      {
        plan,
        started,
        node: process.version,
        platform: process.platform,
        mcpSetupMs,
        workerdSetupMs,
        saveMs,
        model: null,
        tokens: null,
        providerWrites: 0,
        nonReturningMs,
        hashes: Object.fromEntries(
          [
            "handoff.mjs",
            "handoff-plan.json",
            "handoff-worker.mjs",
            "handoff-fixture.mjs",
          ].map((file) => [
            file,
            digest(new URL("./" + file, import.meta.url)),
          ]),
        ),
        lock: digest(join(deps, "package-lock.json")),
        runs,
        controls,
      },
      null,
      2,
    ),
  );
} finally {
  clearTimeout(timeout);
  f?.close();
  await Promise.all([mf.dispose(), client.close(), server.close()]);
  rmSync(root, { recursive: true, force: true });
}
