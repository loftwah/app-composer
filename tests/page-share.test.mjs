import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { currentShareURL } from "../public/brand/page-share-url.mjs";
import { maintainPublicUiAssets } from "../scripts/public-ui-assets.mjs";

test("emitted page URLs keep their published revision and omit drafts", async () => {
  const metadata = ["Example", "Public", ""];
  const published = await currentShareURL(
    "https://example.test/public/?draft=1#private",
    ...metadata,
  );
  assert.equal(
    published,
    "https://example.test/public/?share=33ec17c4cbeb55e3",
  );
  await assert.rejects(
    currentShareURL("https://user@example.test/", ...metadata),
  );
});

test("a shared refresh preserves the controller that records Linkarooie share actions", (t) => {
  const root = mkdtempSync(join(tmpdir(), "linkarooie-share-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "@loftwah/composer-showcase" }),
  );
  const brand = join(root, "public/brand");
  mkdirSync(join(brand, "apps"), { recursive: true });
  for (const name of [
    "page-share-url.mjs",
    "page-share.mjs",
    "page-share.css",
    "theme-control.css",
  ])
    writeFileSync(join(brand, name), "app-owned");
  writeFileSync(join(brand, "profile-share.js"), "import './page-share.mjs';");
  assert.throws(() => maintainPublicUiAssets([root], { write: true }), /profile adapter/);
  assert.equal(
    readFileSync(join(brand, "page-share.mjs"), "utf8"),
    "app-owned",
  );
  assert.deepEqual(
    readFileSync(join(brand, "page-share-url.mjs")),
    Buffer.from("app-owned"),
  );
});

test("share-only refresh checks both apps before copying just their shared modules", (t) => {
  const root = mkdtempSync(join(tmpdir(), "page-share-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const apps = ["guestbook", "showcase"].map((id) => {
    const app = join(root, id);
    mkdirSync(join(app, "public/brand"), { recursive: true });
    writeFileSync(
      join(app, "package.json"),
      JSON.stringify({ name: "@loftwah/composer-" + id }),
    );
    return app;
  });
  const file = (i, name) => join(apps[i], "public/brand", name);
  const helper = "page-share-url.mjs";
  const controller = "page-share.mjs";
  for (const i of [0, 1]) {
    writeFileSync(file(i, controller), "controller");
    writeFileSync(file(i, "launcher.js"), "keep");
  }
  const adapter = 'listen("page-share:success", "linkarooie:share")';
  writeFileSync(file(1, "profile-share.js"), adapter);
  writeFileSync(file(0, helper), "before");
  const run = (mode, ...flags) =>
    spawnSync(
      process.execPath,
      ["scripts/public-ui-assets.mjs", mode, "--share-only", ...flags, ...apps],
      { encoding: "utf8" },
    );
  const blocked = run("--write");
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /page-share-url.mjs/);
  assert.equal(readFileSync(file(0, helper), "utf8"), "before");
  writeFileSync(file(1, helper), "before");
  assert.equal(run("--write", "--launcher-only").status, 1);
  assert.throws(() =>
    maintainPublicUiAssets(apps, { launcherOnly: true, shareOnly: true }),
  );
  const check = run("--check");
  assert.equal(check.status, 1);
  assert.equal(check.stdout.match(/^Differs /gm)?.length, 4);
  assert.equal(readFileSync(file(0, helper), "utf8"), "before");
  const write = run("--write");
  assert.equal(write.status, 0, write.stderr);
  assert.equal(write.stdout.match(/^Updated /gm)?.length, 4);
  for (const i of [0, 1]) {
    assert.deepEqual(
      readFileSync(file(i, helper)),
      readFileSync("public/brand/" + helper),
    );
    assert.equal(readFileSync(file(i, "launcher.js"), "utf8"), "keep");
  }
  assert.deepEqual(
    readFileSync(file(0, controller)),
    readFileSync("public/brand/" + controller),
  );
  assert.deepEqual(readFileSync(file(1, controller)), readFileSync(file(0, controller)));
  assert.equal(readFileSync(file(1, "profile-share.js"), "utf8"), adapter);
  assert.equal(run("--check").status, 0);
  assert.doesNotMatch(run("--write").stdout, /^Updated /m);
});
