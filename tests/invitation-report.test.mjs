import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { appSettings } from "../src/lib/app-settings.mjs";
import { manageResourceInventory } from "../src/lib/resource-inventory.ts";
import { workspaceForUser } from "../src/lib/stacks.mjs";
import { fixture, user, account, origin } from "./helpers/resource-fixture.mjs";
import { supportReport, reportDigest } from "../src/lib/invitation-report.ts";

async function setup(t) {
  const f = fixture();
  t.after(() => f.close());
  const { id: workspace } = await workspaceForUser(f.db, user);
  const resource = "fictional-resource-0001",
    environment = "production",
    target = origin + "/guestbook",
    source = appSettings.guestbook.source.commit;
  f.sqlite
    .prepare(
      "INSERT INTO creator_app_resources (id,workspace_id,app,account_id,environment,target,version,state) VALUES (?,?,'guestbook',?,?,?,1,'ready')",
    )
    .run(resource, workspace, account, environment, target);
  const capture = {
    contract: 1,
    operation: "invitation-capacity",
    capture: crypto.randomUUID(),
    observedAt: new Date().toISOString(),
    scope: { workspace, account, environment, source, target, resource },
    resourceVersion: 1,
    configuration: 1,
    invitation: "paused",
    pending: 5,
    stored: 20,
    limits: { pending: 16, stored: 200 },
    media: "binding-present",
  };
  const build = {
    app: "guestbook",
    revision: source,
    dataVersion: 1,
    resourceContract: 1,
    diagnosticContract: 1,
    resourcesEnabled: true,
    resourceAccount: account,
    resourceEnvironment: environment,
  };
  let during,
    reads = 0;
  f.runtime.GUESTBOOK = {
    async fetch(req) {
      reads++;
      assert.equal(req.method, "GET");
      if (req.url === target + "/build.json") return Response.json(build);
      assert.equal(
        req.url,
        target + "/api/resources/" + resource + "/diagnosis",
      );
      assert.equal(req.headers.get("X-Composer-Workspace"), workspace);
      during?.();
      return Response.json(capture);
    },
  };
  const check = (patch = {}, actor = user) =>
    manageResourceInventory(
      {
        user: actor,
        input: { action: "diagnose", workspace, resource, ...patch },
        request: new Request(
          origin + "/_emdash/api/plugins/composer-stacks/resourcesRead",
        ),
      },
      f.runtime,
    );
  return {
    f,
    capture,
    build,
    check,
    reads: () => reads,
    during: (fn) => (during = fn),
  };
}

test("only an owner can ask for one connected invitation, with membership rechecked after the read", async (t) => {
  const { f, check, reads, during } = await setup(t);
  for (const input of [
    { workspace: "another-workspace" },
    { resource: "another-resource" },
    { action: "diagnose", environment: "preview" },
  ])
    assert.equal((await check(input)).ok, false);
  assert.equal((await check({}, null)).ok, false);
  assert.equal(reads(), 0);
  during(() => f.sqlite.exec("UPDATE creator_members SET role='viewer'"));
  assert.equal((await check()).ok, false);
  assert.equal((await check()).ok, false);
  assert.equal(reads(), 2);
});

test("older installations, swapped scope, stale results and unbounded reports fail closed", async (t) => {
  const { build, capture, check } = await setup(t);
  delete build.diagnosticContract;
  assert.equal((await check()).ok, false);
  build.diagnosticContract = 1;
  const scope = capture.scope;
  for (const key of Object.keys(scope)) {
    capture.scope = { ...scope, [key]: "different-resource" };
    assert.equal((await check()).ok, false);
  }
  capture.scope = scope;
  capture.observedAt = "2024-01-01T00:00:00Z";
  assert.equal((await check()).ok, false);
  capture.observedAt = new Date().toISOString();
  for (const text of ["private note", "a".repeat(2049)]) {
    capture.note = text;
    const reply = await check();
    assert.equal(reply.ok, false);
    assert.ok(!JSON.stringify(reply).includes(text));
  }
});

test("the local MCP reader returns the exact private owner report and refuses replacement or removal", async (t) => {
  const { capture, check } = await setup(t);
  const reply = await check();
  assert.equal(reply.ok, true, reply.message);
  assert.deepEqual(reply.report, capture);
  const report = supportReport(reply.report);
  const root = mkdtempSync(join(tmpdir(), "guestbook-report-"));
  const file = join(root, "report.json");
  const client = new Client({ name: "isolated-owner", version: "1.0.0" });
  t.after(async () => {
    await client.close();
    rmSync(root, { recursive: true, force: true });
  });
  writeFileSync(file, JSON.stringify(report));
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "scripts/guestbook-support-mcp.mjs",
        file,
        await reportDigest(report),
      ],
      stderr: "pipe",
    }),
  );
  assert.deepEqual(
    (await client.listTools()).tools.map((x) => x.name),
    ["inspect_invitation"],
  );
  const read = () =>
    client.callTool({ name: "inspect_invitation", arguments: {} });
  assert.deepEqual(JSON.parse((await read()).content[0].text), report);
  for (const patch of [
    { capture: crypto.randomUUID() },
    { reproduce: "secret message" },
    { observedAt: "2020-01-01T01:00:00Z" },
  ]) {
    writeFileSync(file, JSON.stringify({ ...report, ...patch }));
    const denied = await read();
    assert.equal(denied.isError, true);
    assert.doesNotMatch(JSON.stringify(denied), /secret message/);
  }
  rmSync(file);
  assert.equal((await read()).isError, true);
});
