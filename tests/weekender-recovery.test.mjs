import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import {
  compareInventory,
  requireUnprotectedInventory,
  requireLocalSource,
  verifyRecoveredReader,
} from "../scripts/lib/weekender-recovery.mjs";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const from = "http://localhost:57010",
  to = "http://localhost:57011";
const fixture = (origin) => ({
  fictional: true,
  site: { origin },
  articles: [
    { id: 1, status: "publish", title: "Saturday", url: origin + "/market/" },
    { id: 2, status: "private", title: "Draft", url: origin + "/notes/" },
  ],
  pages: [],
  comments: [],
  media: [
    { id: 3, url: origin + "/guide.txt", bytes: 4, sha256: digest("demo") },
  ],
  taxonomies: { post_tag: [], category: [] },
});
test("a local recovery needs two distinct owned roots, projects and ports", () => {
  const source = {
    stage: "source-exported",
    port: 57010,
    root: "source",
    project: "source",
    sourceOrigin: from,
  };
  const target = { port: 57011, root: "target", project: "target" };
  requireLocalSource(source, target);
  for (const patch of [
    { port: 57011, sourceOrigin: to },
    { root: "target" },
    { project: "target" },
    { sourceOrigin: "https://example.com" },
    { stage: "source-off" },
    { cloudflared: { pid: 4 } },
  ])
    assert.throws(() => requireLocalSource({ ...source, ...patch }, target));
});
test("only the loopback origin changes. Late edits and missing media stop the replay", () => {
  const source = fixture(from),
    dest = fixture(to);
  assert.equal(compareInventory(source, dest, from, to).attachments, 1);
  dest.articles[0].title = "Saturday at six";
  assert.throws(() => compareInventory(source, dest, from, to), /articles/);
  assert.throws(
    () => compareInventory(source, { ...fixture(to), media: [] }, from, to),
    /media/,
  );
});
test("the local reader rejects redirects, a missing title, a public private page and changed media", async () => {
  const source = fixture(from);
  const read = async (url, options) => {
    assert.equal(url.origin, from);
    assert.equal(options.redirect, "manual");
    return url.pathname === "/notes/"
      ? new Response("Missing", { status: 404 })
      : new Response(url.pathname === "/market/" ? "Saturday" : "demo");
  };
  const verify = (route, body, status) =>
    verifyRecoveredReader(
      source,
      from,
      (url, opts) =>
        url.pathname === route
          ? new Response(body, { status })
          : read(url, opts),
      digest,
    );
  assert.equal(
    (await verifyRecoveredReader(source, from, read, digest)).length,
    3,
  );
  await assert.rejects(verify("/market/", "Moved", 301), /status/);
  await assert.rejects(verify("/market/", "Missing", 200), /title/);
  await assert.rejects(verify("/notes/", "Draft", 200), /status/);
  await assert.rejects(verify("/guide.txt", "gone", 200), /media/);
  source.articles[0].url = "https://example.com/market/";
  await assert.rejects(
    verifyRecoveredReader(source, from, read, digest),
    /origin/,
  );
});
test("the reviewed publisher toolchain matches the generated recipe with no stale overlay", () => {
  const root = new URL("../", import.meta.url);
  const pins = JSON.parse(
    readFileSync(new URL("labs/wordpress/weekender/versions.json", root)),
  ).destination.recipeSHA256;
  for (const name of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "cloudflare.config.ts",
  ]) {
    assert.equal(
      pins[name],
      digest(
        readFileSync(new URL("lib/content-model/site-template/" + name, root)),
      ),
      name,
    );
    assert(
      !existsSync(
        new URL("labs/wordpress/weekender/destination/" + name, root),
      ),
    );
  }
});

test("require an independent visibility observation before handing off any source", () => {
  const inventory = fixture(from);
  assert.throws(
    () => requireUnprotectedInventory(inventory),
    /unconfirmed visibility/,
  );
  for (const article of inventory.articles) article.passwordProtected = false;
  requireUnprotectedInventory(inventory);
  for (const status of ["publish", "future"]) {
    inventory.pages = [{ status, passwordProtected: true }];
    assert.throws(
      () => requireUnprotectedInventory(inventory),
      /protected content/,
    );
  }
});
