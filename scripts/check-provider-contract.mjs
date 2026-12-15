import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import lock from "../composition.lock.json" with { type: "json" };
import manifest from "../tests/fixtures/field-notes/app.manifest.json" with { type: "json" };
import { validateComposition } from "./contracts.mjs";

const checkout = process.argv[2];
if (!checkout)
  throw Error(
    "Pass a local Linkarooie checkout containing the commit in composition.lock.json.",
  );
const pin = lock.apps.find((app) => app.id === "showcase");
assert.match(pin.commit, /^[0-9a-f]{40}$/);
validateComposition([...lock.apps.map((app) => app.manifest), manifest]);
const directory = mkdtempSync(join(tmpdir(), "composer-provider-"));
try {
  const load = (file) => import(pathToFileURL(join(directory, file)).href);
  for (const [file, digest] of Object.entries({
    "item-provider.ts":
      "acc8ae4da551924602b480d15023e6df1eddeb4dcc4c08bb8479441f4beebed6",
    "card-view.ts":
      "0e8de0e57ef798aa8506da40743580a6aadde796487a8f90bd2a1864f48e23b8",
  })) {
    const source = execFileSync(
      "git",
      ["-C", checkout, "cat-file", "blob", pin.commit + ":src/" + file],
      { maxBuffer: 65536 },
    );
    assert.equal(
      createHash("sha256").update(source).digest("hex"),
      digest,
      "Review changes to " + file + " before updating this check.",
    );
    writeFileSync(join(directory, file), source, { flag: "wx" });
  }
  const { providerItems, resolveCard } = await load("item-provider.ts");
  const { cardDestination } = await load("card-view.ts");
  await exercise(providerItems, resolveCard, cardDestination);
  console.log(
    "Field Notes passed discovery, revision, open and withdrawal against Linkarooie " +
      pin.commit,
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}

async function exercise(providerItems, resolveCard, cardDestination) {
  const origin = "https://notes.example.invalid";
  const provider = manifest.id;
  const [operation] = manifest.agentCapabilities.operations;
  const path = operation.path;
  const item = {
    contract: 1,
    provider,
    id: "bird-1",
    title: "A heron at the creek",
    description: "Seen from the footbridge",
    visibility: "public",
    revision: 1,
    url: origin + "/item/bird-1",
    image: origin + "/media/bird-1",
  };
  let current = item;
  let reads = 0;
  const env = {
    PROVIDER_ID: provider,
    PROVIDER_ORIGIN: origin,
    ITEM_PROVIDER: {
      async fetch(request) {
        reads++;
        assert.equal(request.method, operation.method);
        assert.equal(request.redirect, "manual");
        assert.equal(request.headers.has("authorization"), false);
        assert.equal(request.headers.has("cookie"), false);
        if (request.url === origin + path)
          return Response.json({
            contract: 1,
            provider,
            items: current ? [current] : [],
          });
        assert.equal(request.url, origin + path + "/" + item.id);
        return current
          ? Response.json(current)
          : new Response(null, { status: 404 });
      },
    },
  };
  const listing = await providerItems(env);
  assert.equal(listing.items.length, 1);
  const card = Object.freeze({
    id: "feature-1",
    provider: listing.provider,
    item_id: listing.items[0].id,
  });
  const first = await resolveCard(env, card);
  assert.equal(first.title, item.title);
  assert.equal(cardDestination(first, "", manifest.routes[0]), item.url);
  assert.equal(
    cardDestination(first, "/showcase", manifest.routes[0]),
    "/notes/item/bird-1",
  );
  current = {
    ...item,
    revision: 2,
    title: "Two herons at the creek",
    image: item.image + "-2",
  };
  const second = await resolveCard(env, card);
  assert.equal(second.title, current.title);
  assert.equal(second.image, current.image);
  assert.equal(reads, 3);
  for (const change of [
    { visibility: "hidden" },
    { contract: 2 },
    { provider: "other" },
    { id: "bird-2" },
    { image: "https://other.example.invalid/photo" },
    { url: "https://user@notes.example.invalid/item/bird-1" },
  ]) {
    current = { ...item, ...change };
    assert.equal(await resolveCard(env, card), null);
  }
  current = null;
  assert.equal(await resolveCard(env, card), null);
  assert.deepEqual((await providerItems(env)).items, []);
  current = item;
  assert.equal(
    await resolveCard({ ...env, ITEM_PROVIDER: undefined }, card),
    null,
  );
  assert.equal(await resolveCard({ ...env, PROVIDER_ID: "other" }, card), null);
}
