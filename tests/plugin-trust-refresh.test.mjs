import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installedDiscovery } from "../scripts/plugin-trust-refresh.mjs";
import { refreshPluginTrust } from "../src/lib/plugin-trust-refresh.ts";

const read = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const snapshot = read("../src/data/plugin-trust-20261107.json");

test("the pinned EmDash discovery client accepts archived responses without a registry connection", async () => {
  const calls = [];
  const discovery = await installedDiscovery(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = url.pathname.split(".").at(-1);
    const slug =
      url.searchParams.get("package") ?? url.searchParams.get("slug");
    calls.push([url.origin, init.redirect, method, slug]);
    const name =
      method === "getPackage"
        ? slug === "freeform"
          ? "resolve-solspace.com-freeform"
          : "resolve-ecommerceave.com-emdash-stripe-checkout"
        : slug === "freeform"
          ? "getLatestRelease-solspace"
          : "getLatestRelease-stripe";
    return Response.json(
      read("../docs/research/2026-10-25/evidence/" + name + ".json"),
    );
  });
  const refreshed = await refreshPluginTrust(snapshot, discovery);
  assert.deepEqual(
    calls,
    snapshot.packages.flatMap((p) =>
      ["getPackage", "getLatestRelease"].map((method) => [
        "https://registry.emdashcms.com",
        "error",
        method,
        p.slug,
      ]),
    ),
  );
  assert.deepEqual(
    refreshed.packages.map((p) => p.refreshFailed),
    [false, false],
  );
  assert.deepEqual(
    refreshed.packages.map((p) => p.version),
    ["0.1.4", "0.10.3"],
  );
  for (const p of refreshed.packages) {
    assert.deepEqual(
      p.profileLabels.map((l) => l.val),
      ["listing-passed"],
    );
    assert.equal(p.profileLabels[0].cid, p.profileCid);
    assert.equal(p.labels[0].cid, p.releaseCid);
  }
});
