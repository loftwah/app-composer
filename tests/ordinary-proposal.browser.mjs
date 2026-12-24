import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { inspectSource } from "../scripts/lib/agent-source.mjs";

import fs from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import {
  openLocalDatabase,
  ensureWorkspace,
} from "../scripts/lib/agent-proposal-local-db.mjs";
import * as ap from "../src/lib/agent-proposals.ts";
import { manageWorkflows } from "../src/lib/workflows.ts";
const root = process.cwd(),
  origin = "https://composer.loftwah.com",
  ws = "fictional-alpine",
  who = { id: "ordinary-alpine", name: "Alex Vale", role: 20 },
  fallback = { id: "fictional-foreman", name: "Robin Lee", role: 20 };
const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
async function setup(file) {
  const d = openLocalDatabase(file);
  const { sqlite, db } = d;
  sqlite.exec(fs.readFileSync("migrations/0012_workflows.sql", "utf8"));
  ensureWorkspace(sqlite, ws, "Alpine notebook");
  for (const [person, role] of [
    [who, "owner"],
    [fallback, "editor"],
  ]) {
    sqlite
      .prepare(
        "INSERT INTO creator_members (workspace_id,user_id,role,display_name,email) VALUES (?,?,?,?,?)",
      )
      .run(ws, person.id, role, person.name, "member@example.test");
  }
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const grant = await ap.provisionAgentGrant(
    db,
    {
      workspace: ws,
      app: "guestbook",
      environment: {
        id: "alpine-preview",
        kind: "preview",
        account: "alpine-lab",
      },
      rolePack: "programmer",
      agent: { id: "agent:alpine", name: "Alpine editor" },
      owner: { id: who.id, name: who.name },
      fallback: { id: fallback.id, name: fallback.name },
      issuedBy: who.name,
      expiresAt: new Date(Date.now() + 3600000)
        .toISOString()
        .replace(/\.\d+Z$/, "Z"),
    },
    { now },
  );
  const issued = await ap.issueAgentGrantConnection(
    db,
    { workspace: ws, grant: grant.id, actor: { id: who.id, name: who.name } },
    { now },
  );
  d.close();
  return { grant: grant.id, token: issued.connection.token, now };
}
function runtime(d) {
  return {
    DB: d.db,
    PUBLIC_ORIGIN: origin,
    RESOURCE_ACCOUNT_ID: "alpine-lab",
    RESOURCE_ENVIRONMENT: "preview",
  };
}
async function serve(ctx, d, user = who) {
  const bundle = await build({
    stdin: {
      contents:
        'import {createRoot} from "react-dom/client";import {Proposals} from "./src/plugins/proposals-page";import {WorkspaceAutomation} from "./src/plugins/workspace-automation";createRoot(document.getElementById("app")).render(<><WorkspaceAutomation/><Proposals search={location.search}/></>);',
      loader: "tsx",
      resolveDir: root,
    },
    bundle: true,
    write: false,
    outfile: "ui.js",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const asset = (ext) =>
    bundle.outputFiles.find((file) => file.path.endsWith(ext)).text;
  await ctx.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === "/app")
      return r.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="ui.css"><div id="app"></div><script src="ui.js"></script>',
      });
    if (url.pathname === "/ui.js" || url.pathname === "/ui.css")
      return r.fulfill({
        contentType: url.pathname.endsWith("js")
          ? "application/javascript"
          : "text/css",
        body: asset(url.pathname),
      });
    const endpoint = url.pathname.split("/").at(-1);
    if (
      ![
        "proposalsRead",
        "proposalsWrite",
        "workflowsRead",
        "workflowsWrite",
      ].includes(endpoint)
    )
      return r.abort();
    const input =
      req.method() === "GET"
        ? Object.fromEntries(url.searchParams)
        : req.postDataJSON();
    const request = new Request(req.url(), {
      method: req.method(),
      headers: await req.allHeaders(),
    });
    try {
      const handler = endpoint.startsWith("proposals")
        ? ap.manageAgentProposals
        : manageWorkflows;
      const data = await handler({ user, input, request }, runtime(d));
      return r.fulfill({ json: { success: true, data } });
    } catch (e) {
      console.log("denial", endpoint, e.code, e.message?.slice(0, 120));
      return r.fulfill({
        status: e.status || 400,
        json: { success: false, error: { code: e.code, message: e.message } },
      });
    }
  });
}
// Use the real components and handlers with a fictional EmDash creator.
// Every request is intercepted. A separate local MCP process reads the same
// grant from SQLite. Neither the issuer nor the reviewer is a site admin.
const { chromium } = await loadPlaywright();
const dir = fs.mkdtempSync(join(tmpdir(), "proposal-replay-"));
const file = join(dir, "fiction.db");
const client = new Client({ name: "ordinary-replay", version: "1.0.0" });
async function tool(name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  assert.ok(!response.isError, name);
  return JSON.parse(response.content[0].text);
}
let browser, d, mirror;
async function open(width) {
  const ctx = await browser.newContext({
    viewport: { width, height: 860 },
    serviceWorkers: "block",
    permissions: ["clipboard-write", "clipboard-read"],
  });
  await serve(ctx, d);
  const p = await ctx.newPage();
  await p.goto(origin + "/app?workspace=" + ws);
  return p;
}
try {
  const { grant, token, now } = await setup(file);
  fs.writeFileSync(
    join(dir, "entry.txt"),
    'After saving an entry, the preview shows "Done".',
  );
  d = openLocalDatabase(file);
  browser = await chromium.launch({ channel: "chrome" });
  const phone = await open(390);
  await phone.getByText("Use an existing connection").press("Enter");
  await phone.getByText("Ask for a proposal").press("Enter");
  const objective = "Show the next step after saving a Guestbook entry.";
  await phone.getByLabel("What should change?").fill(objective);
  await phone.getByText("Prepare brief", { exact: true }).press("Enter");
  await phone.getByText("Copy brief", { exact: true }).press("Enter");
  await phone.getByText(/Copied. Paste/).waitFor();
  const text = await phone.evaluate(() => navigator.clipboard.readText());
  assert.equal(text, await phone.getByLabel("Proposal brief").inputValue());
  assert(!text.includes(token));
  const request = JSON.parse(text.split("\n")[1]);
  assert.equal(request.objective, objective);
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "scripts/agent-proposal-mcp.mjs",
        "--db",
        file,
        "--grant",
        grant,
        "--workspace",
        ws,
        "--repo-root",
        dir,
      ],
      env: { COMPOSER_AGENT_TOKEN: token },
      stderr: "pipe",
    }),
  );
  const scope = await tool("agent_capabilities");
  for (const [key, value] of Object.entries(request.scope))
    assert.deepEqual(key === "agentId" ? scope.agent.id : scope[key], value);
  const { briefing } = await tool("agent_brief", {
    evidence: [
      {
        id: "entry-observation",
        kind: "observation",
        source: "entry.txt",
        environment: scope.environment.id,
        observedAt: now,
        summary: "A saved Guestbook entry shows Done.",
      },
    ],
  });
  const proposal = (detail) => ({
    briefing: briefing.id,
    source: { kind: "local-path", path: "entry.txt" },
    evidence: ["entry-observation"],
    risk: "low",
    change: {
      kind: "actions",
      summary: objective,
      actions: [{ op: "edit", target: "entry.txt", detail }],
    },
  });
  const { proposal: first } = await tool(
    "agent_submit",
    proposal("Your entry is saved."),
  );
  assert.equal(first.version, 1);
  assert.equal(first.execution, "not-performed");
  await phone.reload();
  const desktop = await open(1280);
  for (const p of [phone, desktop]) {
    await p
      .locator(".ap-detail")
      .getByText(first.id, { exact: true })
      .waitFor();
    await p
      .locator(".ap-detail")
      .getByText(first.digest, { exact: true })
      .first()
      .waitFor();
  }
  // Split at the first receipt so IDs are comparable without mocking UUIDs.
  const copy = join(dir, "copy.db");
  d.sqlite.prepare("VACUUM INTO ?").run(copy);
  mirror = openLocalDatabase(copy);
  const command = (input, user = who, handler = ap.manageAgentProposals) =>
    handler(
      {
        input,
        user,
        request: new Request(
          origin +
            "/_emdash/api/plugins/composer-stacks/" +
            (handler === manageWorkflows ? "workflowsWrite" : "proposalsWrite"),
          {
            method: "POST",
            headers: { Origin: origin, "X-EmDash-Request": "1" },
          },
        ),
      },
      runtime(mirror),
    );
  const reason = "Tell the visitor they can leave the page.";
  const review = {
    action: "review",
    workspace: ws,
    proposal: first.id,
    environment: scope.environment.id,
    decision: "request-changes",
    reason,
    expectedDigest: first.digest,
    expectedVersion: 1,
  };
  await assert.rejects(
    () => command({ ...review, workspace: "other-fixture" }),
    { code: "FORBIDDEN" },
  );
  await assert.rejects(
    () => command({ ...review, decision: "accept" }, fallback),
    { code: "FORBIDDEN" },
  );
  await phone.locator(".ap-review textarea").fill(reason);
  await phone
    .getByRole("button", { name: "Request changes", exact: true })
    .click();
  await phone.getByText(/Changes requested. The next/).waitFor();
  await command(review);
  const update = {
    ...proposal("Your entry is saved for review. You can leave this page now."),
    proposal: first.id,
  };
  const { proposal: second } = await tool("agent_submit", update);
  assert.equal(second.version, 2);
  assert.equal(second.id, first.id);
  assert.equal((await tool("agent_submit", update)).deduplicated, true);
  const source = inspectSource(update.source, dir, now);
  await ap.submitAgentProposalViaConnection(
    mirror.db,
    { ...update, workspace: ws, token, grant },
    { source },
  );
  await desktop
    .locator(".ap-review textarea")
    .fill("Review based on the first version.");
  const pending = desktop.waitForResponse((r) =>
    r.url().endsWith("proposalsWrite"),
  );
  await desktop
    .getByRole("button", { name: "Reject", exact: true })
    .press("Enter");
  assert.equal((await pending).status(), 409);
  await desktop.reload();
  await desktop
    .locator(".ap-detail")
    .getByText(second.digest, { exact: true })
    .first()
    .waitFor();
  const accepted = "The new wording explains when the visitor can leave.";
  await desktop.locator(".ap-review textarea").fill(accepted);
  await desktop
    .getByRole("button", { name: /Accept this digest/ })
    .press("Enter");
  await desktop.getByText(/This version was accepted/).waitFor();
  await command({
    ...review,
    decision: "accept",
    reason: accepted,
    expectedDigest: second.digest,
    expectedVersion: 2,
  });
  await phone.reload();
  await phone
    .locator(".ap-detail")
    .getByText("Accepted", { exact: true })
    .first()
    .waitFor();
  const compare = (query) => {
    const rows = d.sqlite.prepare(query).all();
    assert(rows.length);
    assert.deepEqual(rows, mirror.sqlite.prepare(query).all());
    console.log(rows);
  };
  compare(
    "SELECT id,current_version,state,accepted_by_id,proposer_id,accepted_digest FROM creator_agent_proposals",
  );
  compare(
    "SELECT proposal_id,version,decision,actor_id,reason FROM creator_agent_proposal_reviews ORDER BY version",
  );
  for (let i = 0; i < 3; i++) {
    const enabled = i !== 1;
    await phone
      .getByRole("button", {
        name: enabled
          ? /^Turn on .*release-summary/
          : /^Pause .*release-summary/,
      })
      .click();
    await phone
      .getByText(enabled ? "Automation turned on." : "Automation paused.")
      .waitFor();
    const req = {
      action: "save",
      workspace: ws,
      recipe: "release-summary",
      expectedRevision: i,
      name: "A summary after publication",
      enabled,
    };
    assert.equal((await command(req, who, manageWorkflows)).ok, true);
    assert.equal((await command(req, who, manageWorkflows)).code, "CONFLICT");
    compare(
      "SELECT workspace_id,recipe,account_id,environment,revision,enabled,updated_by FROM creator_workflow_recipes",
    );
  }
} finally {
  await client.close().catch(() => {});
  await browser?.close();
  d?.close();
  mirror?.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
