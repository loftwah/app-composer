// PI-SESSION-01. No server, credential file, AI binding or external provider.
// Browser and terminal get separate process-owned pipes into one fixture grant.
import assert from "node:assert/strict";
import { fork, execFileSync } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { launchLayoutBrowser } from "../../../scripts/lib/playwright.mjs";
import { bundle, computer } from "../computer/adapter.mjs";
import { withHandoffs } from "../computer/handoff.mjs";
import { config, expected } from "./fixture.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const pageUrl = "https://release-fixture.invalid/";
const scratch = resolve(process.argv[2]);
const versions = {};
for (const name of [
  "agents",
  "@earendil-works/pi-durable",
  "@earendil-works/pi-ai",
  "@earendil-works/pi-schema",
  "@earendil-works/chord",
  "@earendil-works/pi-telemetry",
]) {
  versions[name] = JSON.parse(
    await readFile(join(scratch, "node_modules", name, "package.json"), "utf8"),
  ).version;
  assert.equal(versions[name], name === "agents" ? "0.38.1" : "1.11.0");
}
const script = await bundle(scratch, join(root, "pi-worker.mjs"));
const base = await mkdtemp(join(tmpdir(), "pi-session-"));
let browser;
let client;
let since = performance.now();
function record(scenario, outcome, details) {
  console.log(
    JSON.stringify({
      scenario,
      outcome,
      ms: Math.round(performance.now() - since),
      ...details,
    }),
  );
  since = performance.now();
}

async function browserClient(send) {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  await page.route("**/*", (route) =>
    route.request().url() !== pageUrl
      ? route.abort()
      : route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <style>body{font:1rem/1.5 system-ui;margin:1rem;color:#163445}
    button{font:inherit;padding:.5rem;margin-bottom:.5rem}
    output{display:block;font-weight:bold}ol{padding-left:1.5rem}</style>
    <title>Release status</title><h1>Local release draft</h1>
    <button id="start">Explain this release’s verified status</button>
    <button id="read">Resume</button><output></output>
    <ol></ol><section></section>
    <script>
      for(const button of document.querySelectorAll('button'))button.onclick=async()=>{
        const output=document.querySelector('output');
        const result=await window.sessionRequest({operation:button.id,cursor:Number(location.hash.slice(1))});
        output.textContent=result.error || result.state;
        document.querySelector('ol').replaceChildren();
        document.querySelector('section').replaceChildren();
        for(const turn of result.turns||[]){
          const row=document.createElement('li');
          row.textContent=turn.actor+' — '+(turn.text.startsWith('{')?'Draft response.':turn.text);
          document.querySelector('ol').append(row);
        }
        for(const [group,refs] of Object.entries(result.draft||{})){
          const row=document.createElement('p');
          row.textContent=group+' — '+refs.join(', ');
          document.querySelector('section').append(row);
        }
        output.dataset.reply=JSON.stringify(result);
      };
    </script>`,
        }),
  );
  await page.exposeBinding("sessionRequest", ({ frame }, message) => {
    if (frame !== page.mainFrame() || frame.url().split("#")[0] !== pageUrl)
      return { error: "denied" };
    return send("browser", message);
  });
  return {
    page,
    async click(operation, cursor = 0) {
      await page.goto(pageUrl + "#" + cursor);
      await page.locator("#" + operation).click();
      await page.waitForFunction(
        () => !!document.querySelector("output").textContent,
      );
      return JSON.parse(
        await page.locator("output").getAttribute("data-reply"),
      );
    },
  };
}

async function terminal(send, ...commands) {
  // Child has no inherited provider credentials or network endpoint.
  const child = fork(
    join(root, "pi-terminal.mjs"),
    [JSON.stringify(commands)],
    {
      env: {},
      silent: true,
      execArgv: [],
      timeout: 10000,
    },
  );
  let text = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => (text += chunk));
  child.on("message", async ({ index, message }) => {
    const reply = await send("terminal", message);
    if (child.connected) child.send({ index, reply });
  });
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(Error("Terminal failed")),
    );
  });
  return JSON.parse(text);
}

try {
  browser = await launchLayoutBrowser();
  console.log(
    JSON.stringify({
      source: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      versions,
      node: process.version,
      scope: "#597 local release-review fixture",
      session: "release-a",
      observed: new Date().toISOString(),
      runtime: "local workerd",
      browser: browser.version(),
      inference: "deterministic fixture",
      workersAiTokens: 0,
      externalTokens: 0,
      hostedCost: 0,
    }),
  );
  await withHandoffs(async ([job, other]) => {
    client = await computer(base, script);
    let clock;
    function door(bound) {
      return async (
        actor,
        {
          operation,
          cursor = 0,
          workspace = bound.workspace,
          session = bound.job,
          approval = bound.job,
          project = config.app,
          revision = "r3",
        },
      ) => {
        try {
          await bound.authorise(workspace, clock);
        } catch (error) {
          return { error: error.code || "denied" };
        }
        if (
          workspace !== bound.workspace ||
          project !== config.app ||
          session !== bound.job ||
          approval !== bound.job ||
          revision !== JSON.parse(bound.source).release.revision ||
          !Number.isSafeInteger(cursor) ||
          cursor < 0 ||
          !["read", "start", "finish", "cancel"].includes(operation)
        )
          return { error: "denied" };
        return client.call(bound.job, {
          actor,
          operation,
          cursor,
          id: bound.job,
        });
      };
    }
    const send = door(job);
    let ui = await browserClient(send);
    const initial = await ui.click("start");
    const read = { operation: "read" },
      finish = { operation: "finish" };
    const [seen] = await terminal(send, read);
    assert.deepEqual(initial, seen);
    assert.equal(initial.state, "ready");
    assert.deepEqual(
      initial.turns.map((t) => t.actor),
      ["browser", "assistant"],
    );
    const cursor = initial.turns.at(-1).cursor;
    record("S1", "pass", { turns: initial.turns, state: initial.state });
    await ui.page.close();

    await client.close();
    client = await computer(base, script);
    const [restored] = await terminal(send, read);
    assert.deepEqual(restored, initial);
    assert.equal(restored.calls, 1);
    record("S3", "pass", {
      scope: "local restart between turns",
      calls: restored.calls,
      state: restored.state,
    });

    // Inject a client timeout. Hold the completed reply until after a new
    // process retries. Another request races the first during generation.
    const late = [];
    const timeout = async (actor, message) => {
      const reply = await send(actor, message);
      if (reply.state === "finished") {
        late.push(reply);
        return { error: "timeout" };
      }
      return reply;
    };
    const concurrent = await terminal(timeout, finish, finish);
    assert.ok(concurrent.some((reply) => reply.error === "timeout"));
    const [retry] = await terminal(send, finish);
    for (const original of late) assert.deepEqual(original, retry);
    assert.equal(retry.state, "finished");
    assert.equal(retry.calls, 2);
    assert.equal(retry.turns.length, 4);
    record("S4", "pass", {
      concurrent: concurrent.map((r) => r.error ?? r.state),
      late: late.length,
      retries: 1,
      calls: retry.calls,
      turns: retry.turns.length,
      state: retry.state,
    });

    ui = await browserClient(send);
    const resumed = await ui.click("read", cursor);
    assert.deepEqual(
      resumed.turns.map((t) => t.actor),
      ["terminal", "assistant"],
    );
    assert.deepEqual([...initial.turns, ...resumed.turns], retry.turns);
    const end = resumed.turns.at(-1).cursor;
    assert.deepEqual(
      (await terminal(send, { ...read, cursor: end }))[0].turns,
      [],
    );
    record("S2", "pass", { turns: resumed.turns, cursor, end });
    assert.deepEqual(await ui.page.locator("section p").allTextContents(), [
      "confirmed — release@3",
      "unverified — changes@8, deployment@2",
      "blocked — test@5",
    ]);
    assert.deepEqual(resumed.draft, expected);
    assert.deepEqual(JSON.parse(resumed.turns[1].text), expected);
    record("S7", "pass", { draft: resumed.draft });

    const second = door(other);
    await terminal(second, { operation: "start" });
    const pending = terminal(second, finish);
    const deadline = performance.now() + 5000;
    let busy;
    do {
      busy = await second("terminal", read);
      assert.ok(performance.now() < deadline, "Generation was not observed");
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (busy.state !== "generating" || busy.calls !== 2);
    const [cancelled] = await terminal(second, { operation: "cancel" });
    const [settled] = await pending;
    assert.equal(settled.state, "cancelled");
    assert.equal(settled.draft, undefined);
    assert.equal(cancelled.state, "cancelled");
    assert.deepEqual((await terminal(second, finish))[0], settled);
    assert.equal(cancelled.draft, undefined);
    record("S5", "pass", {
      session: "release-b",
      busy: busy.state,
      state: cancelled.state,
      calls: settled.calls,
      scope: "during final turn",
    });

    const rejects = [
      { ...read, workspace: other.workspace },
      { ...read, session: other.job },
      { ...read, project: "other" },
      { ...finish, revision: "r2" },
      { ...finish, approval: "retired" },
      { operation: "tool" },
      { operation: "cancel", session: other.job },
    ];
    const invoke = (message) =>
      ui.page.evaluate((m) => window.sessionRequest(m), message);
    for (const request of rejects) {
      const refusal = await invoke(request);
      assert.deepEqual(Object.keys(refusal), ["error"]);
      assert.ok(refusal.error);
    }
    assert.deepEqual(await invoke(read), retry);
    clock = "2026-12-22T00:00:00Z";
    assert.equal((await invoke(read)).error, "GRANT_EXPIRED");
    clock = undefined;
    await job.revoke();
    for (const operation of ["read", "finish", "cancel"])
      assert.equal((await invoke({ operation })).error, "GRANT_REVOKED");
    assert.equal((await terminal(send, read))[0].error, "GRANT_REVOKED");
    record("S6", "pass", { denials: rejects.length + 5 });
    await ui.page.close();
    record("S3-deployed", "blocked", { reason: "No hosted trial authorised" });
    record("S8", "blocked", {
      reason: "No connected external agent under the local fixture grant",
    });
  }, config);
} finally {
  await browser?.close();
  await client?.close();
  await rm(base, { recursive: true, force: true });
}
