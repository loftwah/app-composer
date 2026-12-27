import assert from "node:assert/strict";
import test from "node:test";
import {
  appCapabilities,
  validateCapabilities,
} from "../src/lib/app-capabilities.ts";
import lock from "../composition.lock.json" with { type: "json" };
import notes from "./fixtures/field-notes/app.manifest.json" with { type: "json" };
import {
  validateComposition,
  validateManifest,
  guardPromotion,
} from "../scripts/contracts.mjs";
import {
  appConfiguration,
  selectedSources,
  validateSources,
} from "../src/lib/app-settings.mjs";

const manifests = lock.apps.map((app) => app.manifest);
const apps = lock.apps.map((app) => app.id);

test("Init applies separate settings without silently accepting another revision", () => {
  const config = { theme: "midnight" };
  const spec = { apps, config };
  const guestbook = appConfiguration(spec, "guestbook");
  assert.equal(guestbook.theme, "midnight");
  const appSettings = { guestbook: { ...guestbook, title: "Visitor book" } };
  assert.equal(
    appConfiguration({ ...spec, appSettings }, "guestbook").title,
    "Visitor book",
  );
  assert.equal(
    appConfiguration({ ...spec, appSettings }, "showcase").title,
    manifests.find((m) => m.id === "showcase").configuration.title.default,
  );
  assert.throws(
    () =>
      appConfiguration({ ...spec, config: { theme: "invented" } }, "guestbook"),
    /supported theme/,
  );
  const sources = selectedSources(apps);
  assert.deepEqual(validateSources(sources, apps), sources);
  assert.throws(
    () =>
      validateSources(
        sources.map((s) => ({ ...s, commit: "0".repeat(40) })),
        apps,
      ),
    /saved file/,
  );
});

test("a third app shares the validator, not a namespace, route or automatic permission upgrade", () => {
  assert.equal(validateComposition([...manifests, notes]), true);
  const reject = (change, reason) =>
    assert.throws(
      () => validateComposition([...manifests, { ...notes, ...change }]),
      reason,
    );
  reject({ contract: 2 }, /contract version/);
  reject({ id: apps[0] }, /namespace collision/);
  reject({ routes: manifests[0].routes }, /route collision/);
  reject({ capabilities: ["items:delete"] }, /capability increase/);
  reject({ configuration: { title: { type: "script" } } }, /field kind/);
  const active = { id: "current", apps: [{ id: notes.id, manifest: notes }] };
  const expanded = {
    ...notes,
    capabilities: [...notes.capabilities, "features:write"],
  };
  assert.throws(
    () =>
      guardPromotion(
        active,
        { apps: [{ id: notes.id, manifest: expanded }] },
        active.id,
      ),
    /explicit approval/,
  );
});

test("an effect needs real confirmation and an explicit permit, even when scoped", () => {
  const declaration = manifests.find(
    (m) => m.id === "guestbook",
  ).agentCapabilities;
  const effect = declaration.operations.find((op) => op.kind === "effect");
  const app = appCapabilities.find((app) => app.id === "guestbook");
  for (const change of [
    { confirmation: "false" },
    { requires: [] },
    { requires: ["none"] },
    { requires: [null] },
    { method: "GET" },
  ]) {
    const operations = [{ ...effect, ...change }];
    assert.throws(
      () =>
        validateManifest({
          ...notes,
          agentCapabilities: { ...declaration, operations },
        }),
      /Capability declaration/,
    );
    assert.throws(
      () => validateCapabilities([{ ...app, operations }]),
      /Capability declaration/,
    );
  }
});
