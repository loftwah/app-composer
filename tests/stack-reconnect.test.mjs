import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  fixture,
  saved,
  user,
  instance,
  origin,
} from "./helpers/resource-fixture.mjs";
import { workspaceForUser, saveStack, readStack } from "../src/lib/stacks.mjs";
import { appSettings } from "../src/lib/app-settings.mjs";

// A notebook service implements the same visitor-book protocol over an
// append-only receipt log. No production provider dispatch or data is used.
function notebook(runtime, workspace) {
  const account = "fictional-notebook",
    environment = "test";
  const target = origin + "/guestbook";
  const receipts = new Map(),
    attempts = [];
  const latest = (id) =>
    [...receipts.values()].findLast((r) => r.resource.id === id);
  const provider = {
    revision: appSettings.guestbook.source.commit,
    receipts,
    attempts,
    latest,
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/guestbook/build.json") {
        return Response.json({
          app: "guestbook",
          revision: provider.revision,
          dataVersion: 1,
          resourceContract: 1,
          resourcesEnabled: true,
          resourceAccount: account,
          resourceEnvironment: environment,
        });
      }
      for (const [key, value] of Object.entries({
        Workspace: workspace,
        Account: account,
        Environment: environment,
        Target: target,
        Source: provider.revision,
      })) {
        if (request.headers.get("X-Composer-" + key) !== value)
          return new Response(null, { status: 403 });
      }
      const id = url.pathname.match(
        /^\/guestbook\/api\/resources\/([a-f0-9-]+)$/,
      )?.[1];
      if (!id) return new Response(null, { status: 404 });
      const current = latest(id);
      if (request.method === "GET") {
        const operation = url.searchParams.get("operation");
        if (operation) {
          const result = receipts.get(operation);
          return Response.json({
            contract: 1,
            recorded: result?.resource.id === id,
            result: result?.resource.id === id ? result : undefined,
          });
        }
        const reply = provider.read?.(id) ?? current;
        return reply
          ? Response.json(reply)
          : new Response(null, { status: 404 });
      }
      const command = await request.json();
      attempts.push({ id, command });
      if (provider.before === command.action) {
        provider.before = null;
        throw Error("Request lost");
      }
      const { action, operationId } = command;
      const conflict = () => new Response(null, { status: 409 });
      if (receipts.has(operationId)) return conflict();
      if (
        action === "create"
          ? !!current
          : !current || command.expectedVersion !== current.resource.version
      )
        return conflict();
      const version = (current?.resource.version ?? -1) + 1;
      const resource = {
        id,
        workspace,
        account,
        environment,
        target,
        version,
        visible: true,
        paused: false,
        activeRevision: current?.resource.activeRevision ?? null,
      };
      let configuration = null;
      if (action === "stage") {
        configuration = {
          revision: version,
          source: provider.revision,
          values: command.configuration,
          digest: createHash("sha256")
            .update(JSON.stringify(command.configuration))
            .digest("hex"),
        };
      } else if (action === "activate") {
        configuration = current.configuration;
        if (
          !configuration ||
          configuration.revision !== command.configurationRevision ||
          configuration.digest !== command.configurationDigest
        )
          return conflict();
        resource.activeRevision = configuration.revision;
      } else if (action !== "create") return conflict();
      const reply = {
        contract: 1,
        outcome: "applied",
        resource,
        configuration,
      };
      receipts.set(operationId, reply);
      if (provider.after === action) {
        provider.after = null;
        throw Error("Reply lost");
      }
      return Response.json(reply);
    },
  };
  Object.assign(runtime, {
    RESOURCE_ACCOUNT_ID: account,
    RESOURCE_ENVIRONMENT: environment,
    GUESTBOOK: provider,
  });
  return provider;
}

async function setup(t, useNotebook = true) {
  const f = fixture();
  t.after(() => f.close());
  const { id: workspace } = await workspaceForUser(f.db, user);
  const provider = useNotebook ? notebook(f.runtime, workspace) : f.app;
  const draft = await saved(f, workspace, "Harbour walk", [
    instance("first-stop", "Jetty"),
    instance("last-stop", "Beach"),
  ]);
  const read = () => readStack(f.db, workspace, draft.id);
  async function run(action = "applyResources", fields = {}) {
    return f.route({
      action,
      workspace,
      stack: draft.id,
      expectedRevision: (await read()).revision,
      ...fields,
    });
  }
  const reuse = (instance, resource) =>
    run("reuseResource", { instance, resource });
  async function edit(update) {
    const current = await read();
    update(current.draft);
    return saveStack(
      f.db,
      workspace,
      draft.id,
      current.draft,
      current.revision,
      user.id,
    );
  }
  return { f, provider, run, read, reuse, edit, workspace };
}

test("a lost creation reply recovers its recorded identity without creating a duplicate", async (t) => {
  const { provider, run, read } = await setup(t);
  provider.after = "create";
  const lost = await run();
  assert.equal(lost.outcome, "unknown", lost.message);
  const first = lost.resources[0].resource;
  const retry = await run();
  assert.equal(retry.outcome, "applied", retry.message);
  assert.equal(
    provider.attempts.filter((a) => a.command.action === "create").length,
    2,
  );
  assert.equal(
    retry.resources.find((r) => r.instance === "first-stop").resource,
    first,
  );
  assert.equal((await read()).draft.instances[0].config.title, "Jetty");
});

test("a missing acknowledgement must be reconciled before replacing that binding", async (t) => {
  const { provider, run, reuse, read, edit } = await setup(t);
  const initial = await run();
  const beach = initial.resources.find(
    (r) => r.instance === "last-stop",
  ).resource;
  await edit((d) => {
    d.instances[0].config.title = "Pier";
  });
  provider.after = "activate";
  const lost = await run();
  assert.equal(lost.outcome, "unknown", lost.message);
  const before = await read();
  const replacement = await reuse("first-stop", beach);
  assert.equal(replacement.code, "CONFLICT");
  assert.deepEqual(await read(), before);
  const reconciled = await run("reconcileResources");
  assert.equal(reconciled.outcome, "applied");
  assert.equal((await reuse("first-stop", beach)).outcome, "applied");
});

test("an older status cannot replace the draft with a previous configuration", async (t) => {
  const { provider, run, reuse, read, edit } = await setup(t);
  const initial = await run();
  const beach = initial.resources.find(
    (r) => r.instance === "last-stop",
  ).resource;
  const old = provider.latest(beach);
  await edit((d) => {
    d.instances[1].config.title = "East Beach";
  });
  assert.equal((await run()).outcome, "applied");
  const before = await read();
  provider.read = () => old;
  const stale = await reuse("first-stop", beach);
  assert.equal(stale.code, "CONFLICT");
  assert.deepEqual(await read(), before);
});

for (const useNotebook of [false, true]) {
  test(
    (useNotebook ? "notebook" : "reference") +
      " preserves two books through removal, reuse and a compatible settings edit",
    async (t) => {
      const { f, provider, run, reuse, edit } = await setup(t, useNotebook);
      const writes = useNotebook ? provider.attempts : provider.writes;
      const result = await run();
      assert.equal(result.outcome, "applied", result.message);
      assert.equal(writes.length, 6);
      const first = result.resources.find((r) => r.instance === "first-stop");
      const last = result.resources.find((r) => r.instance === "last-stop");
      assert.notEqual(first.resource, last.resource);
      assert.equal(first.configuration.values.title, "Jetty");
      assert.equal(last.configuration.values.title, "Beach");
      const removed = await edit((d) => {
        d.instances.pop();
      });
      assert.equal(removed.draft.instances.length, 1);
      assert.equal((await run()).outcome, "unchanged");
      await edit((d) =>
        d.instances.push(instance("rejoined-book", "Local draft")),
      );
      const reused = await reuse("rejoined-book", last.resource);
      assert.equal(reused.outcome, "applied", reused.message);
      assert.equal(reused.stack.draft.instances[1].config.title, "Beach");
      assert.equal(
        reused.resources.find((r) => r.instance === "rejoined-book").shared,
        true,
      );
      assert.equal(writes.length, 6);
      await edit((d) => {
        d.instances[0].config.title = "Pier";
      });
      const updated = await run();
      assert.equal(updated.outcome, "applied", updated.message);
      assert.deepEqual(updated.completed, ["first-stop"]);
      assert.deepEqual(
        writes.slice(6).map((w) => [w.id, w.command.action]),
        [
          [first.resource, "stage"],
          [first.resource, "activate"],
        ],
      );
      assert.deepEqual(
        updated.resources.find((r) => r.instance === "rejoined-book")
          .configuration,
        last.configuration,
      );
      assert.equal((await run()).outcome, "unchanged");
      assert.equal(writes.length, 8);
      assert.equal(
        f.sqlite.prepare("SELECT count(*) n FROM creator_app_resources").get()
          .n,
        2,
      );
      assert.equal(updated.stack.published, null);
    },
  );
}

test("a lost request reuses the original command only after checking its receipt", async (t) => {
  const { provider, run } = await setup(t);
  provider.before = "stage";
  const interrupted = await run();
  assert.equal(interrupted.outcome, "unknown");
  assert.equal(provider.attempts.length, 2);
  assert.equal((await run("reconcileResources")).outcome, "unknown");
  assert.equal(provider.attempts.length, 2);
  assert.equal((await run()).outcome, "applied");
  assert.deepEqual(provider.attempts[1], provider.attempts[2]);
  assert.equal(provider.receipts.size, 6);
  assert.equal(provider.attempts.length, 7);
});

test("a different account cannot reuse the operator's resources or activate their settings", async (t) => {
  const { f, run, reuse, read, workspace } = await setup(t, false);
  const initial = await run();
  const original = await read();
  const provider = notebook(f.runtime, workspace);
  assert.equal(
    (await reuse("first-stop", initial.resources[1].resource)).code,
    "FORBIDDEN",
  );
  assert.equal((await run()).code, "FORBIDDEN");
  assert.equal(provider.attempts.length, 0);
  assert.deepEqual(await read(), original);
});

test("another stack advancing the selected book during attachment cancels the entire change", async (t) => {
  const { f, run, reuse, read } = await setup(t);
  const result = await run();
  const first = result.resources.find((r) => r.instance === "first-stop");
  const last = result.resources.find((r) => r.instance === "last-stop");
  const before = await read();
  f.beforeBatch(() => {
    f.beforeBatch(null);
    f.sqlite
      .prepare("UPDATE creator_app_resources SET version=version+1 WHERE id=?")
      .run(last.resource);
  });
  assert.equal((await reuse("first-stop", last.resource)).code, "CONFLICT");
  assert.deepEqual(await read(), before);
  assert.equal(
    f.sqlite
      .prepare(
        "SELECT resource_id FROM creator_stack_resource_bindings WHERE instance_id=?",
      )
      .get("first-stop").resource_id,
    first.resource,
  );
});

for (const changed of [false, true]) {
  test(
    "lost stage acknowledgement activates only the " +
      (changed ? "edited" : "recovered") +
      " settings",
    async (t) => {
      const { provider, run, edit } = await setup(t);
      provider.after = "stage";
      assert.equal((await run()).outcome, "unknown");
      if (changed)
        await edit((d) => {
          d.instances[0].config.title = "New pier";
        });
      const recovered = await run();
      assert.equal(recovered.outcome, "applied", recovered.message);
      const first = recovered.resources.find(
        (r) => r.instance === "first-stop",
      );
      const active = provider.latest(first.resource);
      assert.equal(
        active.configuration.values.title,
        changed ? "New pier" : "Jetty",
      );
      assert.equal(
        active.resource.activeRevision,
        first.configuration.revision,
      );
      const attempts = provider.attempts
        .filter((a) => a.id === first.resource)
        .map((a) => a.command.action);
      assert.deepEqual(
        attempts,
        changed
          ? ["create", "stage", "stage", "activate"]
          : ["create", "stage", "activate"],
      );
    },
  );
}

test("a workspace cannot attach a book from a different workspace", async (t) => {
  const { f, run, provider } = await setup(t);
  const result = await run();
  const other = { ...user, id: "other-fictional-owner" };
  const workspace = (await workspaceForUser(f.db, other)).id;
  const draft = await saved(f, workspace, "Hill walk", [
    instance("hill-stop", "Hill"),
  ]);
  const reply = await f.route(
    {
      action: "reuseResource",
      workspace,
      stack: draft.id,
      expectedRevision: draft.revision,
      instance: "hill-stop",
      resource: result.resources[0].resource,
    },
    false,
    other,
  );
  assert.equal(reply.code, "FORBIDDEN");
  assert.equal(provider.attempts.length, 6);
  assert.deepEqual(await readStack(f.db, workspace, draft.id), draft);
});

test("a reviewed source change needs reapplication before sharing the same resource", async (t) => {
  const { provider, run, read, reuse } = await setup(t);
  const result = await run();
  const first = result.resources[0].resource;
  const current = await read();
  const original = provider.revision;
  try {
    provider.revision = appSettings.guestbook.source.commit = "b".repeat(40);
    assert.equal((await reuse("last-stop", first)).code, "CONFLICT");
    assert.deepEqual(await read(), current);
    const next = await run();
    assert.equal(next.outcome, "applied");
    assert.equal(next.resources[0].resource, first);
    assert.equal(next.resources[0].configuration.source, provider.revision);
    assert.equal(next.resources[0].configuration.values.title, "Jetty");
    assert.equal((await reuse("last-stop", first)).outcome, "applied");
    assert.equal(
      provider.attempts.filter((a) => a.command.action === "create").length,
      2,
    );
  } finally {
    appSettings.guestbook.source.commit = original;
  }
});
