import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { openLocalDatabase } from "../scripts/lib/agent-proposal-local-db.mjs";
import { manageStacks } from "../src/lib/stacks-admin.mjs";
import { manageAgentProposals } from "../src/lib/agent-proposals.ts";
import {
  origin,
  ws,
  who,
  setup,
  runtime,
} from "./helpers/ordinary-project.mjs";
import { migration } from "./helpers/stacks-sqlite.mjs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const entry = "/_emdash/admin/plugins/composer-stacks/stacks";
const bundle = await build({
  stdin: {
    contents: `
      import {createRoot} from "react-dom/client";
      import {createRouter,createRootRoute,RouterProvider} from "@tanstack/react-router";
      import "./src/plugins/miniapps-admin.css";
      import {StudioPage} from "./src/plugins/stacks-admin";
      const router=createRouter({routeTree:createRootRoute({component:StudioPage}),basepath:"${entry}"});
      createRoot(document.getElementById("app")).render(<RouterProvider router={router}/>);
    `,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  external: ["/brand/*"],
  bundle: true,
  write: false,
  outfile: "ui.js",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const asset = (ext) =>
  bundle.outputFiles.find((file) => file.path.endsWith(ext)).text;
const dir = fs.mkdtempSync(join(tmpdir(), "visitor-plan-"));
const file = join(dir, "fiction.db");
const client = new Client({ name: "visitor-order", version: "1.0.0" });
let d, browser;
const route = async (user, request, input) => {
  const endpoint = new URL(request.url).pathname.split("/").at(-1);
  const handler =
    endpoint === "proposalsRead" ? manageAgentProposals : manageStacks;
  return handler({ user, input, request }, runtime(d));
};
const viewer = { id: "guest-reader", role: 20, name: "Reader" };
async function open(
  width,
  user = who,
  href = origin + entry + "?workspace=" + ws,
) {
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (error) => console.error(error.message));
  await p.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === entry || url.pathname === entry + "/")
      return r.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta name=viewport content="width=device-width"><style>body{font:16px/1.5 system-ui}</style><link rel=stylesheet href="/ui.css"><div id="app"></div><script src="/ui.js"></script>',
      });
    if (["/ui.js", "/ui.css"].includes(url.pathname))
      return r.fulfill({
        contentType: url.pathname.endsWith("js")
          ? "application/javascript"
          : "text/css",
        body: asset(url.pathname),
      });
    if (/^\/brand\/(apps\/)?[a-z0-9.-]+\.(webp|woff2)$/.test(url.pathname))
      return r.fulfill({ path: "public" + url.pathname });
    if (
      !["read", "write", "proposalsRead"].includes(
        url.pathname.split("/").at(-1),
      )
    )
      return r.abort();
    const input =
      req.method() === "GET"
        ? Object.fromEntries(url.searchParams)
        : req.postDataJSON();
    const data = await route(
      user,
      new Request(req.url(), {
        method: req.method(),
        headers: await req.allHeaders(),
      }),
      input,
    );
    if (!data.ok) console.log("Refused", input.action, data.code);
    return r.fulfill({ json: { success: true, data } });
  });
  await p.goto(href);
  return p;
}
async function tool(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert(!result.isError, name);
  return JSON.parse(result.content[0].text);
}
async function capture(p, name) {
  if (process.env.VISIT_PROOF) {
    await p.screenshot({
      path: join(process.env.VISIT_PROOF, name + ".png"),
      fullPage: true,
    });
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({
      path: join(process.env.VISIT_PROOF, name + "-top.png"),
    });
    console.log(
      name,
      await p.evaluate(() => [
        innerWidth,
        document.documentElement.scrollWidth,
        ...[...document.querySelectorAll("body *")]
          .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
          .map((e) => [e.className, e.tagName, e.getBoundingClientRect().right])
          .slice(0, 12),
      ]),
    );
    fs.writeFileSync(
      join(process.env.VISIT_PROOF, name + ".txt"),
      await p.locator("body").innerText(),
    );
  }
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "page width at " + name,
  );
}
const check = async (p) => {
  await p.getByText("Ask an agent or check its reply").press("Enter");
  await p.getByText("Check connections and replies").click();
};
try {
  const { grant, token, now } = await setup(file);
  d = openLocalDatabase(file);
  for (const m of [
    "0006_stack_resources.sql",
    "0007_resource_moderation.sql",
    "0009_private_outcomes.sql",
    "0011_platform_requests.sql",
    "0024_resource_operation_recovery.sql",
  ])
    d.sqlite.exec(migration(m));
  d.sqlite
    .prepare(
      "INSERT INTO creator_members(workspace_id,user_id,role,display_name,email) VALUES (?,?,?,?,?)",
    )
    .run(ws, viewer.id, "viewer", viewer.name, "reader@example.test");
  const { chromium } = await loadPlaywright();
  browser = await chromium.launch({ channel: "chrome" });
  const p = await open(390);
  try {
    await p.getByLabel("New stack name").fill("Ferry open night");
    await p.getByText("Create stack", { exact: true }).click();
    await p.getByText("Add Linkarooie and Here / there").press("Enter");
    await p.getByText("Preview this order").click();
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      "stack-preview-title",
    );
    if (process.env.VISIT_PROOF)
      await p.screenshot({
        path: join(process.env.VISIT_PROOF, "preview.png"),
      });
    await p.getByText("Back to save draft").click();
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      "ca-task-title",
    );
    await p
      .locator(".ca-task-lead")
      .getByText("Save draft", { exact: true })
      .click();
    await p.getByText("Saved · Meet the host first · 2 visible").waitFor();
    await capture(p, "draft");
    const address = new URL(
      await p.getByText("Reopen saved stack").getAttribute("href"),
      origin,
    );
    const stack = address.searchParams.get("stack");
    await check(p);
    await p.getByText(/Prepare brief for Leave a message/).click();
    const prompt = await p
      .getByLabel("Copy into your connected agent")
      .inputValue();
    assert(!prompt.includes("Ferry open night") && !prompt.includes(token));
    const { scope, objective } = JSON.parse(prompt.split("\n")[1]);
    const target = objective.split(" ").at(-1);
    assert(target.startsWith("visitor/v1/" + stack + "/2/"));
    await capture(p, "brief");
    const observation = await p
      .locator(".stack-view-instance .stack-instance-title")
      .allTextContents();
    assert.deepEqual(observation, ["Meet the host", "Leave a message"]);
    fs.writeFileSync(
      join(dir, "order.txt"),
      JSON.stringify({ target, position: 2, count: observation.length }),
    );
    await p.close();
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
    const capabilities = await tool("agent_capabilities");
    for (const [key, value] of Object.entries(scope))
      assert.deepEqual(
        key === "agentId" ? capabilities.agent.id : capabilities[key],
        value,
      );
    const { briefing } = await tool("agent_brief", {
      evidence: [
        {
          id: "page-order",
          kind: "observation",
          source: "order.txt",
          environment: scope.environment.id,
          observedAt: now,
          summary: "Guestbook comes second on the two-app page.",
        },
      ],
    });
    const detail =
      "Put the guestbook first if the invitation asks for a message. Visitors will see the host second.";
    const { proposal } = await tool("agent_submit", {
      briefing: briefing.id,
      source: { kind: "local-path", path: "order.txt" },
      evidence: ["page-order"],
      risk: "low",
      change: {
        kind: "actions",
        summary: "Check the first action.",
        actions: [{ op: "investigate", target, detail }],
      },
    });
    const desktop = await open(1280, who, address.href);
    await check(desktop);
    await desktop.getByText(detail).waitFor();
    assert(
      (await desktop.locator(".ca-visit").innerText()).includes(
        proposal.digest,
      ),
    );
    await capture(desktop, "reply");
    const stale = await open(390, who, address.href);
    await check(stale);
    const prepare = stale.getByText(/Prepare brief for Leave a message/);
    await prepare.waitFor();
    await desktop
      .getByRole("button", { name: "Put Leave a message first" })
      .click();
    assert.equal(await desktop.locator(".ca-visit-advice").count(), 0);
    await desktop
      .locator(".ca-task-lead")
      .getByText("Save draft", { exact: true })
      .click();
    await desktop
      .getByText("Saved · Leave a message first · 2 visible")
      .waitFor();
    await desktop.close();
    await prepare.click();
    await stale.getByText(/This page or your access changed/).waitFor();
    assert.equal(await stale.locator(".ca-visit-advice textarea").count(), 0);
    await stale.close();
    const phone = await open(320, who, address.href);
    await check(phone);
    await phone.getByText(/No matching replies/).waitFor();
    assert.deepEqual(
      await phone.locator(".stack-instance-title").allTextContents(),
      ["Leave a message", "Meet the host"],
    );
    await capture(phone, "return");
    const dbStack = d.sqlite
      .prepare("SELECT revision,status FROM creator_stacks WHERE id=?")
      .get(stack);
    assert.deepEqual({ ...dbStack }, { revision: 3, status: "draft" });
    assert.equal(
      d.sqlite.prepare("SELECT COUNT(*) AS n FROM creator_app_resources").get()
        .n,
      0,
    );
    const read = await open(390, viewer, address.href);
    await read.getByText("Creator stacks", { exact: true }).waitFor();
    await read.locator(".stack-instance-title").first().waitFor();
    assert.equal(await read.locator(".ca-visit").count(), 0);
    const write = new Request(
      origin + "/_emdash/api/plugins/composer-stacks/write",
      { method: "POST", headers: { Origin: origin, "X-EmDash-Request": "1" } },
    );
    for (const actor of [viewer, { ...viewer, id: "site-admin", role: 50 }])
      assert.equal(
        (
          await route(actor, write, {
            action: "save",
            workspace: ws,
            stack,
            expectedRevision: 3,
          })
        ).code,
        "FORBIDDEN",
      );
    console.log(
      JSON.stringify({
        stack,
        proposal: proposal.id,
        digest: proposal.digest,
        scope: scope.app,
        target,
        revision: dbStack.revision,
        execution: proposal.execution,
      }),
    );
  } catch (e) {
    if (!p.isClosed())
      console.log((await p.locator("body").innerText()).slice(0, 1200));
    throw e;
  }
} finally {
  await client.close();
  await browser?.close();
  d?.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
