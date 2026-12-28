// Run from the repository root. Only a fictional in-memory plugin transport is used.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fictionalResourceInventory } from "../src/lib/resource-inventory-example.ts";
import { ownershipChange } from "../src/lib/service-ownership-contract.ts";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("astro"))("esbuild");
const files = (
  await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `
 import {createRoot} from 'react-dom/client'
 import {ResourceInventory} from './src/plugins/resource-inventory-page.tsx'
 createRoot(document.getElementById('root')).render(<ResourceInventory search={location.search} hash={location.hash.slice(1)}/>)
`,
    },
    define: { "process.env.NODE_ENV": '"production"' },
    outdir: "out",
    jsx: "automatic",
    bundle: true,
    write: false,
  })
).outputFiles;
const css = files.find((f) => f.path.endsWith(".css")).text,
  js = files.find((f) => f.path.endsWith(".js")).text;
const snapshot = await fictionalResourceInventory();
const workspace = snapshot.workspace.id;
const url =
  "https://fictional.invalid/_emdash/admin/plugins/composer-stacks/resources?workspace=" +
  workspace +
  "#service-ownership";
const api = "/_emdash/api/plugins/composer-stacks/";
const members = [
  { id: "alex", name: "Alex", role: "owner" },
  { id: "jo", name: "Jo", role: "editor" },
];
const alpha = {
  id: "resource:alpha",
  app: "Harbour",
  account: "ocean",
  environment: "production",
  kind: "Worker",
  target: "port",
  source: "resource",
  state: "ready",
  evidence: "target-1",
  version: 0,
  assignment: null,
  bindings: ["Harbour / launch"],
  rolePack: null,
  grantRoles: null,
  history: [],
  status: "orphan",
  reason: "Choose a current owner and deputy.",
};
const beta = {
  ...alpha,
  id: "resource:beta",
  app: "Tides",
  environment: "preview",
  target: "weather",
  bindings: [],
  version: 2,
  status: "current",
  assignment: {
    primary: "jo",
    deputy: "alex",
    team: "Water",
    escalation: "Operations",
    dependencies: [],
    lifecycle: "active",
  },
  reason: "Contacts confirmed.",
};
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
  [chromium, 320],
]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({
      viewport: { width, height: 880 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(5000);
    let data = {
      ok: true,
      workspace,
      accessRevision: 7,
      viewerId: "alex",
      role: "owner",
      members,
      services: [alpha, beta],
    };
    let stale = false,
      forbidden = false;
    const writes = [],
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", async (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (u.origin !== "https://fictional.invalid") return r.abort();
      if (u.pathname === new URL(url).pathname)
        return r.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}' +
            css +
            '</style><main id="root"></main><script src="/test.js"></script>',
        });
      if (u.pathname === "/test.js")
        return r.fulfill({ contentType: "application/javascript", body: js });
      if (!u.pathname.startsWith(api)) return r.abort();
      assert.equal(req.headers()["x-emdash-request"], "1");
      const send = (value) =>
        r.fulfill({ json: { success: true, data: value } });
      if (u.pathname === api + "resourcesRead")
        return send({
          ...snapshot,
          synthetic: false,
          workspace: { ...snapshot.workspace, role: data.role },
        });
      if (u.pathname === api + "serviceOwnershipRead") {
        assert.equal(req.method(), "GET");
        assert.equal(u.searchParams.get("workspace"), workspace);
        assert.equal(u.searchParams.get("action"), "list");
        if (forbidden)
          return r.fulfill({ status: 403, json: { success: false } });
        return send(data);
      }
      if (u.pathname === api + "serviceOwnershipChange") {
        assert.equal(req.method(), "POST");
        const payload = ownershipChange.parse(req.postDataJSON());
        writes.push(payload);
        if (stale)
          return r.fulfill({
            status: 409,
            json: { success: false, error: { message: "Changed" } },
          });
        const { assignment, reason } = payload;
        data.services = [
          {
            ...alpha,
            assignment,
            version: 1,
            status: "current",
            reason: "Contacts confirmed.",
            history: [
              {
                assignment,
                reason,
                version: 1,
                actor: "alex",
                at: "2026-12-25T09:00:00Z",
              },
            ],
          },
          beta,
        ];
        return send(data);
      }
      return r.abort();
    });
    const section = p.locator("#service-ownership");
    const button = (name) => section.getByRole("button", { name, exact: true });
    const click = (name) => button(name).click();
    const field = (name) =>
      section.getByRole(
        ["Ownership", "Environment", "Accountable owner", "Deputy"].includes(
          name,
        )
          ? "combobox"
          : name === "Service, team or owner"
            ? "searchbox"
            : "textbox",
        { name, exact: true },
      );
    const album = "Harbour · Harbour / launch · production · alpha";
    async function capture(name) {
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      const out = process.argv[2];
      if (out)
        await section.screenshot({
          path: out + "/" + width + "-" + name + ".png",
        });
    }
    await p.goto(url);
    await button(album).waitFor();
    assert.equal(
      await p.evaluate(() => document.activeElement?.id),
      "service-title",
    );
    await capture("list");
    const sourceFilter = section.getByRole("combobox", {
      name: "Record source",
    });
    await sourceFilter.selectOption("workflow");
    assert.equal(await button(album).count(), 0);
    await click("Clear filters");
    await field("Service, team or owner").fill("water");
    assert.equal(await button(album).count(), 0);
    await click("Clear filters");
    await field("Ownership").selectOption("orphan");
    await field("Environment").selectOption("production");
    await click(album);
    await click("Assign owner");
    const copy = section.getByRole("combobox", { name: "Copy contacts from" });
    await copy.selectOption(beta.id);
    assert.equal(await field("Accountable owner").inputValue(), "jo");
    assert(await field("Deputy").isDisabled());
    await capture("handover");
    await copy.selectOption("");
    await field("Accountable owner").selectOption("alex");
    await field("Deputy").selectOption("alex");
    await field("Maintaining team").fill("Dispatch");
    await field("Escalation contact").fill("Duty manager");
    await field("Reason for this assignment").fill("New harbour roster");
    await click("Review assignment");
    await section.getByRole("alert").waitFor();
    await field("Deputy").selectOption("jo");
    await field("Runbook URL").fill("https://example.test/harbour");
    await section.getByRole("checkbox", { name: /Tides/ }).check();
    await capture("form");
    await click("Review assignment");
    await button("Save assignment").waitFor();
    assert.equal(writes.length, 0);
    await click("Edit details");
    assert.equal(await field("Deputy").inputValue(), "jo");
    await click("Review assignment");
    await capture("review");
    await click("Save assignment");
    await button("Edit assignment").waitFor();
    assert.equal(writes.length, 1);
    assert.deepEqual(
      [
        writes[0].version,
        writes[0].accessRevision,
        writes[0].evidence,
        writes[0].workspace,
        writes[0].id,
        writes[0].assignment.dependencies,
      ],
      [0, 7, alpha.evidence, workspace, alpha.id, [beta.id]],
    );
    assert.equal(
      await section.getByText("Open runbook").getAttribute("href"),
      "https://example.test/harbour",
    );
    await section.getByText(/Assignment history/).click();
    await section
      .locator("summary")
      .filter({ hasText: /^Revision 1/ })
      .click();
    assert.ok(await section.getByText("New harbour roster").isVisible());
    const files = [];
    p.on("download", (d) => files.push(d));
    await section.getByText("Who needs to know about an incident?").click();
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      click("Save incident contacts"),
    ]);
    const handoff = JSON.parse(readFileSync(await file.path()));
    assert.equal(handoff.workspace, workspace);
    assert.deepEqual(
      handoff.contacts.map((r) => [r.id, r.owner]),
      [
        [alpha.id, "Alex"],
        [beta.id, "Jo"],
      ],
    );
    if (process.argv[2])
      await file.saveAs(process.argv[2] + "/" + width + "-contacts.json");
    data.services[1] = { ...beta, version: 3 };
    await click("Save incident contacts");
    await section.getByText(/workspace or service changed/).waitFor();
    forbidden = true;
    await click("Save incident contacts");
    await section.getByText(/Could not confirm the current contacts/).waitFor();
    assert.equal(files.length, 1);
    forbidden = false;
    assert.match(await section.innerText(), /You \(owner\)/);
    await capture("detail");
    await click("Tides · preview · beta");
    await click(album);
    stale = true;
    await click("Edit assignment");
    await field("Reason for this assignment").fill("New handover");
    await click("Review assignment");
    await click("Save assignment");
    await section.getByRole("alert").waitFor();
    assert.equal(writes.length, 2);
    assert.equal(await button("Edit assignment").count(), 0);
    data.services[0] = { ...data.services[0], version: 2 };
    await click("Refresh ownership");
    await click("Restore unsaved edit");
    assert.equal(
      await field("Reason for this assignment").inputValue(),
      "New handover",
    );
    assert.equal(writes.length, 2);
    await click("Review assignment");
    await click("Save assignment");
    await section.getByRole("alert").waitFor();
    assert.equal(writes.length, 3);
    assert.equal(writes[2].version, 2);
    for (const [key, value] of [
      ["viewerId", "someone-else"],
      ["accessRevision", 8],
      ["evidence", "changed-target"],
    ]) {
      const record = key === "evidence" ? data.services[0] : data;
      const previous = record[key];
      record[key] = value;
      await click("Refresh ownership");
      await click("Clear filters");
      await click(album);
      assert.equal(await button("Restore unsaved edit").count(), 0);
      record[key] = previous;
      await click("Refresh ownership");
      await button("Edit assignment").waitFor();
      await click("Edit assignment");
      await field("Reason for this assignment").fill("Another attempt");
      await click("Review assignment");
      await click("Save assignment");
      await section.getByRole("alert").waitFor();
    }
    data.role = "viewer";
    await click("Refresh ownership");
    await click("Clear filters");
    await click(album);
    assert.equal(await button("Edit assignment").count(), 0);
    assert.equal(await button("Restore unsaved edit").count(), 0);
    await capture("viewer");
    data.services[0] = {
      ...data.services[0],
      status: "conflict",
      assignment: {
        ...data.services[0].assignment,
        escalation: "https://example.test/old-contact",
      },
    };
    await click("Refresh ownership");
    await section.getByText("Review recorded contacts").click();
    assert.equal(await section.getByText("Contact owner").count(), 0);
    assert.equal(await section.getByText("Open runbook").count(), 0);
    assert.equal(await section.locator('a[href*="example.test"]').count(), 0);
    await capture("conflict");
    data.workspace = "unexpected-workspace";
    await click("Refresh ownership");
    await section.getByRole("alert").waitFor();
    assert.equal(await section.getByText(/Dispatch/).count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "passed filters, handover, review, navigation, incident save and drift/403 refusal, stale save, viewer, wrong workspace",
    );
  } finally {
    await b.close();
  }
}
