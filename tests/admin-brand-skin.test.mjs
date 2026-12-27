import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import build from "../src/lib/build.json" with { type: "json" };
import { manageAdminBrand, adminBrandStyles } from "../src/lib/admin-brand.ts";
import {
  adminBrandCss,
  brandDefaults,
  brandReturnVersion,
  brandSkinName,
  compareAdminBrand,
  normaliseAdminBrandConfig,
  stageBrandAppearanceReturn,
} from "../src/lib/admin-brand-contract.ts";
import {
  hapticsAvailable,
  parseSensoryPreference,
  playSkinCue,
  readSensoryPreference,
  sensoryOff,
  serialiseSensoryPreference,
  skinCuePlan,
  soundAvailable,
  writeSensoryPreference,
} from "../src/lib/brand-skin-feedback.ts";

const target = {
  account: "fictional",
  app: "composer",
  environment: "preview",
};
const origin = "https://composer.example";
const legacy = {
  schema: "composer.admin-brand/1",
  target,
  siteName: "Owner admin",
  footerLabel: "Owner footer",
  mark: "composer-approved",
  palette: "composer-orange",
  density: "compact",
  typeScale: "large",
};

test("records saved before the skin slice normalise without losing owner choices", () => {
  const config = normaliseAdminBrandConfig(legacy);
  assert.equal(config.skin, "composer");
  assert.equal(config.skinPressure, 2);
  assert.equal(config.siteName, "Owner admin");
  assert.equal(config.footerLabel, "Owner footer");
  assert.equal(config.density, "compact");
  assert.equal(config.typeScale, "large");
  assert.deepEqual(
    normaliseAdminBrandConfig(JSON.parse(JSON.stringify(legacy))),
    config,
  );
});

test("only core skins and a finite pressure range are accepted", () => {
  const press = normaliseAdminBrandConfig({
    ...legacy,
    skin: "workshop-press",
    skinPressure: 4,
  });
  assert.equal(press.skin, "workshop-press");
  assert.equal(press.skinPressure, 4);
  assert.throws(() =>
    normaliseAdminBrandConfig({ ...legacy, skin: "spec-01" }),
  );
  assert.throws(() =>
    normaliseAdminBrandConfig({ ...legacy, skinPressure: 5 }),
  );
  assert.throws(() =>
    normaliseAdminBrandConfig({ ...legacy, skinPressure: 1.5 }),
  );
  assert.throws(() =>
    normaliseAdminBrandConfig({ ...legacy, schema: "composer.admin-brand/2" }),
  );
  assert.throws(() => normaliseAdminBrandConfig(null));
});

test("skins compile to a bounded CSS layer and leave Composer default untouched", () => {
  const base = brandDefaults(target);
  assert.equal(
    adminBrandCss(base),
    adminBrandCss({ ...base, skinPressure: 4 }),
  );
  assert.doesNotMatch(adminBrandCss(base), /composer-skin-press/);
  const widths = [1, 2, 3, 4].map((skinPressure) =>
    adminBrandCss({ ...base, skin: "workshop-press", skinPressure }),
  );
  assert.match(widths[2], /--composer-skin-press:3px/);
  assert.equal(new Set(widths).size, 4);
  for (const css of widths) {
    assert.doesNotMatch(css, /<|url\(|expression|@import/);
    assert.match(css, /prefers-reduced-motion:reduce/);
    assert.match(css, /:focus-visible/);
  }
});

test("the skin and its pressure appear in the publish comparison only when used", () => {
  const base = brandDefaults(target);
  const press = { ...base, skin: "workshop-press", skinPressure: 3 };
  const labels = compareAdminBrand(base, press).map((item) => item.label);
  assert.deepEqual(labels, ["Skin", "Edge pressure"]);
  assert.equal(compareAdminBrand(base, { ...base, skinPressure: 4 }).length, 0);
  assert.equal(brandSkinName("workshop-press"), "Workshop press");
  assert.deepEqual(
    compareAdminBrand(press, { ...press, density: "compact" }).map(
      (item) => item.key,
    ),
    ["density"],
  );
});

test("sensory preferences are off unless a valid local record enables them", () => {
  assert.deepEqual(parseSensoryPreference(null), sensoryOff);
  assert.deepEqual(
    parseSensoryPreference({ sound: "yes", haptics: 1 }),
    sensoryOff,
  );
  assert.deepEqual(parseSensoryPreference({ sound: true }), {
    sound: true,
    haptics: false,
  });
  assert.deepEqual(
    parseSensoryPreference(
      JSON.parse(serialiseSensoryPreference({ sound: true, haptics: true })),
    ),
    { sound: true, haptics: true },
  );
  const store = new Map([
    ["composer:brand-studio:sensory:v1", '{"sound":false,"haptics":true}'],
  ]);
  assert.deepEqual(
    readSensoryPreference({ getItem: (key) => store.get(key) ?? null }),
    { sound: false, haptics: true },
  );
  assert.deepEqual(
    readSensoryPreference({ getItem: () => "{not json" }),
    sensoryOff,
  );
  assert.deepEqual(readSensoryPreference(undefined), sensoryOff);
  assert.equal(hapticsAvailable({ vibrate: () => true }), true);
  assert.equal(hapticsAvailable({}), false);
  assert.equal(soundAvailable(undefined), false);
  assert.equal(soundAvailable({ AudioContext: class {} }), true);
});

test("reduced motion keeps one direct press cue and drops the settle and buzz", () => {
  const full = skinCuePlan(false);
  const reduced = skinCuePlan(true);
  assert.equal(full.tones.length, 2);
  assert.deepEqual(full.hapticMs, [12]);
  assert.equal(reduced.tones.length, 1);
  assert.deepEqual(reduced.hapticMs, []);
  assert.ok(reduced.tones[0].duration <= full.tones[0].duration);
  for (const tone of full.tones)
    assert.ok(tone.duration <= 0.03 && tone.gain <= 0.05);
});

test("the press cue proves its off, on and unsupported paths", () => {
  function fakeWindow({ audio = true, vibrate } = {}) {
    const starts = [];
    const vibrations = [];
    class Gain {
      gain = {
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
      };
      connect() {
        return this;
      }
    }
    class Oscillator {
      frequency = { value: 0 };
      connect() {
        return this;
      }
      start() {
        starts.push(1);
      }
      stop() {}
    }
    class Context {
      currentTime = 0;
      destination = {};
      createOscillator() {
        return new Oscillator();
      }
      createGain() {
        return new Gain();
      }
      resume() {
        return Promise.resolve();
      }
    }
    const win = {
      ...(audio ? { AudioContext: Context } : {}),
      navigator: {
        ...(vibrate === undefined
          ? {}
          : {
              vibrate: (pattern) => {
                vibrations.push(pattern);
                return vibrate;
              },
            }),
      },
    };
    return { win, starts, vibrations };
  }

  const off = fakeWindow({ vibrate: true });
  assert.deepEqual(playSkinCue(off.win, skinCuePlan(false), sensoryOff), {
    sound: false,
    haptics: false,
  });
  assert.equal(off.starts.length, 0);
  assert.equal(off.vibrations.length, 0);

  const on = fakeWindow({ vibrate: true });
  assert.deepEqual(
    playSkinCue(on.win, skinCuePlan(false), { sound: true, haptics: true }),
    { sound: true, haptics: true },
  );
  assert.equal(on.starts.length, 2);
  assert.deepEqual(on.vibrations, [[12]]);

  const reduced = fakeWindow({ vibrate: true });
  assert.deepEqual(
    playSkinCue(reduced.win, skinCuePlan(true), { sound: true, haptics: true }),
    { sound: true, haptics: false },
  );
  assert.equal(reduced.starts.length, 1);
  assert.equal(reduced.vibrations.length, 0);

  const unsupported = fakeWindow({ audio: false });
  assert.deepEqual(
    playSkinCue(unsupported.win, skinCuePlan(false), {
      sound: true,
      haptics: true,
    }),
    { sound: false, haptics: false },
  );
  assert.equal(unsupported.starts.length, 0);

  const refused = fakeWindow({ vibrate: false });
  assert.deepEqual(
    playSkinCue(refused.win, skinCuePlan(false), {
      sound: false,
      haptics: true,
    }),
    { sound: false, haptics: false },
  );
  assert.equal(refused.vibrations.length, 1);
});

test("a public consumer keeps its own device preference key", () => {
  const values = new Map();
  const store = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  writeSensoryPreference(store, { sound: true, haptics: false }, "lab");
  assert.deepEqual(readSensoryPreference(store, "lab"), {
    sound: true,
    haptics: false,
  });
  assert.deepEqual(readSensoryPreference(store), sensoryOff);
  assert.equal(
    values.get("composer:brand-studio:sensory:v1"),
    undefined,
    "the lab never writes the admin preference",
  );
});

function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(
    readFileSync(
      new URL("../migrations/0020_admin_brand_studio.sql", import.meta.url),
      "utf8",
    ),
  );
  const statement = (sql, params = []) => ({
    sql,
    params,
    bind(...args) {
      return statement(sql, args);
    },
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...params) };
    },
    async run() {
      return { results: sqlite.prepare(sql).all(...params) };
    },
  });
  return {
    sqlite,
    db: {
      prepare: statement,
      async batch(statements) {
        sqlite.exec("BEGIN");
        try {
          const results = statements.map((item) => ({
            success: true,
            results: sqlite.prepare(item.sql).all(...item.params),
          }));
          sqlite.exec("COMMIT");
          return results;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
}
const runtime = (DB) => ({
  DB,
  PUBLIC_ORIGIN: origin,
  RESOURCE_ACCOUNT_ID: "fictional",
  RESOURCE_ENVIRONMENT: "preview",
});
const scope = "fictional:composer:preview";
const admin = { id: "admin-1", role: 50 };
const readRequest = () =>
  new Request(
    `${origin}/_emdash/api/plugins/composer-stacks/brandRead?action=read`,
  );
const writeRequest = (action) =>
  new Request(`${origin}/_emdash/api/plugins/composer-stacks/brandWrite`, {
    method: "POST",
    headers: {
      Origin: origin,
      "X-EmDash-Request": "1",
      "Content-Type": "application/json",
    },
  });

test("an agent return changes only supported settings of its exact saved preview", async (t) => {
  const { db } = fixture(t);
  const service = runtime(db);
  const save = (fields) =>
    manageAdminBrand(
      {
        user: admin,
        request: writeRequest("save"),
        input: { action: "save", ...fields },
      },
      service,
    );
  const config = {
    ...brandDefaults(target),
    skin: "workshop-press",
    skinPressure: 4,
  };
  const first = await save({ expectedRevision: 0, config });
  const returnFile = {
    schema: brandReturnVersion,
    base: {
      target,
      origin,
      build: build.commit,
      revision: 1,
      screen: "workflows",
      viewport: "Phone",
    },
    changes: { footerLabel: "Updated footer" },
  };
  const stage = stageBrandAppearanceReturn(
    returnFile,
    first,
    build.commit,
    origin,
    returnFile.base,
  );
  assert.deepEqual(stage.candidate, { ...first.draft, ...returnFile.changes });
  assert.throws(
    () =>
      stageBrandAppearanceReturn(
        {
          ...returnFile,
          changes: { footerLabel: "Updated footer", skinPressure: 4 },
        },
        { ...first, draft: brandDefaults(target) },
        build.commit,
        origin,
        returnFile.base,
      ),
    /Edge pressure requires/,
  );
  assert.deepEqual(
    stage.differences.map(({ key }) => key),
    ["footerLabel"],
  );
  assert.throws(
    () => stageBrandAppearanceReturn(returnFile, first, "b".repeat(40), origin, returnFile.base),
    /original preview changed/,
  );
  assert.throws(
    () =>
      stageBrandAppearanceReturn(
        returnFile,
        first,
        build.commit,
        "https://another.example",
        returnFile.base,
      ),
    /different account/,
  );
  assert.throws(() =>
    stageBrandAppearanceReturn(
      { ...returnFile, changes: { palette: "arbitrary" } },
      first,
      build.commit,
      origin,
      returnFile.base,
    ),
  );
  assert.throws(
    () =>
      stageBrandAppearanceReturn(
        { ...returnFile, changes: {} },
        first,
        build.commit,
        origin,
        returnFile.base,
      ),
    /does not change/,
  );
  assert.equal(
    (
      await save({
        expectedRevision: 1,
        expectedBuild: "b".repeat(40),
        config: stage.candidate,
      })
    ).code,
    "CONFLICT",
  );
  const next = await save({
    expectedRevision: 1,
    expectedBuild: build.commit,
    config: stage.candidate,
  });
  assert.equal(next.revision, 2);
  assert.deepEqual(next.draft, stage.candidate);
  assert.equal(next.publishedVersion, first.publishedVersion);
  assert.throws(
    () => stageBrandAppearanceReturn(returnFile, next, build.commit, origin, returnFile.base),
    /original preview changed/,
  );
  for (const base of [
    { ...returnFile.base, screen: "overview" },
    { ...returnFile.base, viewport: "Desktop" },
    null,
  ]) {
    assert.throws(
      () => stageBrandAppearanceReturn(returnFile, first, build.commit, origin, base),
      /latest request from this browser/,
    );
  }
});

test("the owner handoff confirms the current saved preview and build before copying", async (t) => {
  const { db } = fixture(t);
  const service = runtime(db);
  const save = (expectedRevision) =>
    manageAdminBrand(
      {
        user: admin,
        request: writeRequest("save"),
        input: {
          action: "save",
          expectedRevision,
          config: brandDefaults(target),
        },
      },
      service,
    );
  const read = (patch = {}, user = admin, configured = service) => {
    const input = {
      action: "preview-handoff",
      revision: "1",
      screen: "overview",
      build: build.commit,
      ...patch,
    };
    return manageAdminBrand(
      {
        user,
        request: new Request(
          `${origin}/_emdash/api/plugins/composer-stacks/brandRead?${new URLSearchParams(input)}`,
        ),
        input,
      },
      configured,
    );
  };
  assert.equal((await read()).code, "CONFLICT");
  assert.equal((await save(0)).revision, 1);
  assert.deepEqual(await read(), {
    ok: true,
    target,
    revision: 1,
    build: build.commit,
    screen: "overview",
    preview: `${origin}/_emdash/admin/plugins/composer-stacks/overview?brandPreview=1`,
  });
  assert.equal((await read({ build: "b".repeat(40) })).code, "CONFLICT");
  assert.equal((await read({ screen: "../users" })).code, "INVALID");
  assert.equal((await read({}, { id: "editor", role: 40 })).code, "FORBIDDEN");
  assert.equal((await read({}, null)).code, "FORBIDDEN");
  assert.equal(
    (await read({}, admin, { ...service, RESOURCE_ACCOUNT_ID: "other" })).code,
    "CONFLICT",
  );
  assert.equal((await save(1)).revision, 2);
  assert.equal((await read()).code, "CONFLICT");
  assert.equal((await read({ revision: "2" })).revision, 2);
});

test("a retained version row saved without a skin still loads, then saves and reopens the press", async (t) => {
  const { db, sqlite } = fixture(t);
  const json = JSON.stringify(legacy);
  sqlite
    .prepare(
      "INSERT INTO composer_admin_brands (scope,revision,draft_json,published_version,operation_id) VALUES (?,?,?,?,?)",
    )
    .run(scope, 5, json, 5, "op-legacy");
  sqlite
    .prepare(
      "INSERT INTO composer_admin_brand_versions (scope,version,config_json,event,actor_id,created_at) VALUES (?,?,?,?,?,?)",
    )
    .run(scope, 5, json, "publish", "admin-1", "2026-11-01 00:00:00");

  const before = await manageAdminBrand(
    { user: admin, request: readRequest(), input: { action: "read" } },
    runtime(db),
  );
  assert.equal(before.ok, true);
  assert.equal(before.draft.skin, "composer");
  assert.equal(before.published.skin, "composer");
  assert.equal(before.publishedVersion, 5);
  assert.equal(before.history[0].config.skin, "composer");
  assert.equal(before.history[0].config.siteName, "Owner admin");

  const candidate = {
    ...before.draft,
    skin: "workshop-press",
    skinPressure: 4,
  };
  const saved = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("save"),
      input: { action: "save", expectedRevision: 5, config: candidate },
    },
    runtime(db),
  );
  assert.equal(saved.ok, true);
  assert.equal(saved.revision, 6);
  assert.equal(saved.draft.skin, "workshop-press");
  assert.equal(saved.draft.skinPressure, 4);
  assert.equal(saved.published.skin, "composer");

  const reopened = await manageAdminBrand(
    { user: admin, request: readRequest(), input: { action: "read" } },
    runtime(db),
  );
  assert.equal(reopened.draft.skin, "workshop-press");
  assert.equal(reopened.history[0].event, "draft");

  const draftCss = await adminBrandStyles(
    {
      user: admin,
      request: new Request(
        `${origin}/_emdash/composer-admin-brand.css?version=6&preview=1`,
      ),
    },
    runtime(db),
  );
  assert.equal(draftCss.status, 200);
  assert.match(await draftCss.text(), /--composer-skin-press:4px/);

  const publishedCss = await adminBrandStyles(
    {
      user: admin,
      request: new Request(
        `${origin}/_emdash/composer-admin-brand.css?version=5`,
      ),
    },
    runtime(db),
  );
  assert.equal(publishedCss.status, 200);
  assert.doesNotMatch(await publishedCss.text(), /composer-skin-press/);
});

test("a saved test appearance publishes, reopens and restores the previous one", async (t) => {
  const { db, sqlite } = fixture(t);
  const original = JSON.stringify(legacy);
  sqlite
    .prepare(
      "INSERT INTO composer_admin_brands (scope,revision,draft_json,published_version,operation_id) VALUES (?,?,?,?,?)",
    )
    .run(scope, 1, original, 1, "op-original");
  sqlite
    .prepare(
      "INSERT INTO composer_admin_brand_versions (scope,version,config_json,event,actor_id,created_at) VALUES (?,?,?,?,?,?)",
    )
    .run(scope, 1, original, "publish", "admin-1", "2026-11-01 00:00:00");

  const saved = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("save"),
      input: {
        action: "save",
        expectedRevision: 1,
        config: { ...legacy, skin: "contact-sheet", skinPressure: 3 },
      },
    },
    runtime(db),
  );
  assert.equal(saved.ok, true);
  assert.equal(saved.revision, 2);
  assert.equal(saved.draft.skin, "contact-sheet");
  assert.equal(saved.published.skin, "composer");
  assert.equal(saved.publishedVersion, 1);

  const reopened = await manageAdminBrand(
    { user: admin, request: readRequest(), input: { action: "read" } },
    runtime(db),
  );
  assert.equal(reopened.draft.skin, "contact-sheet");
  assert.equal(reopened.draft.skinPressure, 3);

  const published = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("publish"),
      input: {
        action: "publish",
        expectedRevision: 2,
        targetVersion: 2,
        target,
      },
    },
    runtime(db),
  );
  assert.equal(published.ok, true);
  assert.equal(published.revision, 3);
  assert.equal(published.publishedVersion, 3);
  assert.equal(published.published.skin, "contact-sheet");

  const laterDraft = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("save"),
      input: {
        action: "save",
        expectedRevision: 3,
        config: { ...legacy, skin: "workshop-press", skinPressure: 4 },
      },
    },
    runtime(db),
  );
  assert.equal(laterDraft.revision, 4);
  assert.equal(laterDraft.published.skin, "contact-sheet");

  const restored = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("rollback"),
      input: {
        action: "rollback",
        expectedRevision: 4,
        targetVersion: 1,
        target,
      },
    },
    runtime(db),
  );
  assert.equal(restored.ok, true);
  assert.equal(restored.revision, 5);
  assert.equal(restored.publishedVersion, 5);
  assert.equal(restored.published.skin, "composer");
  assert.equal(restored.draft.skin, "composer");
  assert.deepEqual(
    restored.history.map((entry) => [entry.version, entry.event]),
    [
      [5, "rollback"],
      [4, "draft"],
      [3, "publish"],
      [2, "draft"],
      [1, "publish"],
    ],
  );

  const sheetCss = await adminBrandStyles(
    {
      user: admin,
      request: new Request(
        `${origin}/_emdash/composer-admin-brand.css?version=3`,
      ),
    },
    runtime(db),
  );
  assert.match(await sheetCss.text(), /border-block-start:var\(--composer-skin-press\)/);

  const restoredCss = await adminBrandStyles(
    {
      user: admin,
      request: new Request(
        `${origin}/_emdash/composer-admin-brand.css?version=5`,
      ),
    },
    runtime(db),
  );
  assert.doesNotMatch(await restoredCss.text(), /composer-skin-press/);

  const stale = await manageAdminBrand(
    {
      user: admin,
      request: writeRequest("publish"),
      input: {
        action: "publish",
        expectedRevision: 4,
        targetVersion: 4,
        target,
      },
    },
    runtime(db),
  );
  assert.equal(stale.ok, false);
  assert.equal(stale.code, "CONFLICT");
});

test("OpenDesign handoff reopens one exact private Brand Studio draft after an interrupted save", async (t) => {
  const { createBrandPatch, renderBrandPreview } =
    await import("../scripts/brand-patch.mjs");
  const { join } = await import("node:path");
  const { db } = fixture(t);
  const service = runtime(db);
  const save = (config, expectedRevision) =>
    manageAdminBrand(
      {
        user: admin,
        request: writeRequest("save"),
        input: {
          action: "save",
          expectedBuild: build.commit,
          config,
          expectedRevision,
        },
      },
      service,
    );
  const read = () =>
    manageAdminBrand(
      { user: admin, request: readRequest(), input: { action: "read" } },
      service,
    );
  const first = await save(brandDefaults(target), 0);
  const input = {
    action: "preview-handoff",
    revision: "1",
    screen: "overview",
    build: build.commit,
  };
  const exact = await manageAdminBrand(
    {
      user: admin,
      request: new Request(
        `${origin}/_emdash/api/plugins/composer-stacks/brandRead?${new URLSearchParams(input)}`,
      ),
      input,
    },
    service,
  );
  const base = {
    origin,
    target: exact.target,
    build: exact.build,
    revision: exact.revision,
    screen: exact.screen,
    viewport: "Phone",
  };
  const request = { schema: brandReturnVersion, base, changes: {} };
  assert.throws(() =>
    createBrandPatch(brandDefaults({ ...target, account: "other" }), request),
  );
  assert.throws(() =>
    createBrandPatch({ ...first.draft, mark: "custom" }, request),
  );
  assert.throws(() =>
    createBrandPatch(first.draft, {
      ...request,
      base: { ...base, build: "b".repeat(40) },
    }),
  );
  const load = (path, file) =>
    JSON.parse(readFileSync(join(path, file), "utf8"));
  const { rmSync } = await import("node:fs");
  const manual = createBrandPatch(first.draft, request);
  assert.equal(load(manual, "result.json").transport, "manual");
  const folder = process.env.BRAND_PATCH_ATOM
    ? createBrandPatch(first.draft, request, process.env.BRAND_PATCH_ATOM)
    : manual;
  if (!process.env.BRAND_PATCH_ATOM)
    t.after(() => rmSync(manual, { recursive: true }));
  const source = load(folder, "return.json");
  if (folder !== manual) {
    assert.deepEqual(source, load(manual, "return.json"));
    assert.deepEqual(load(folder, "plan/receipts/step-reading.json").files, [
      "return.json",
    ]);
    console.log({ folder, manual });
  }
  assert.deepEqual(load(folder, "mapping.json").base, base);
  const start = performance.now();
  const stage = stageBrandAppearanceReturn(
    source,
    first,
    build.commit,
    origin,
    base,
  );
  if (folder !== manual)
    console.log("Native return validation (ms)", performance.now() - start);
  assert.deepEqual(
    stage.differences.map((d) => d.key),
    ["siteName", "typeScale"],
  );
  // Drop the save response. Reconcile against the saved revision before retrying.
  await save(stage.candidate, first.revision);
  const reopened = await read();
  assert.equal(
    renderBrandPreview(reopened.draft),
    readFileSync(join(folder, "after.html"), "utf8"),
  );
  assert.equal(reopened.revision, 2);
  assert.equal(reopened.publishedVersion, null);
  assert.equal(reopened.history.length, 2);
  assert.deepEqual(reopened.draft, {
    ...first.draft,
    siteName: "Maestro Studio",
    typeScale: "large",
  });
  assert.throws(
    () =>
      stageBrandAppearanceReturn(source, reopened, build.commit, origin, base),
    /original preview changed/,
  );
  assert.equal((await save(stage.candidate, 1)).code, "CONFLICT");
  assert.deepEqual(await read(), reopened);
});
