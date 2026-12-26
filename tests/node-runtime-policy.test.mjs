import test from "node:test";
import assert from "node:assert/strict";
import { isSupportedNode } from "../lib/get-ready/local-checks.mjs";

test("runtime policy admits the declared Node lines only", () => {
  assert.equal(isSupportedNode("22.23.5"), true);
  assert.equal(isSupportedNode("24.22.3"), true);
  assert.equal(isSupportedNode("26.13.1"), true);
  assert.equal(isSupportedNode("26.14.0"), true);
  assert.equal(isSupportedNode("22.23.4"), false);
  assert.equal(isSupportedNode("24.22.2"), false);
  assert.equal(isSupportedNode("26.13.0"), false);
  assert.equal(isSupportedNode("27.0.0"), false);
  assert.equal(isSupportedNode("23.0.0"), false);
});

test("the EmDash 1.2.0 site-skill recipe keeps its tested 22/24 scope", () => {
  assert.equal(isSupportedNode("22.23.5", { majorLines: [22, 24] }), true);
  assert.equal(isSupportedNode("24.22.3", { majorLines: [22, 24] }), true);
  assert.equal(isSupportedNode("26.13.1", { majorLines: [22, 24] }), false);
});

import { readFileSync } from "node:fs";

test("development pins, manifests and the local runtime gate agree", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8").trim();
  const {runtime} = JSON.parse(read("config/dependency-policy.json"));
  assert.equal(read(".node-version"), runtime.nodeDefault);
  assert.equal(read(".mise.toml").match(/^node\s*=\s*"([^"]+)"/m)?.[1], runtime.nodeDefault);
  assert.equal(JSON.parse(read("package.json")).packageManager, "pnpm@" + runtime.pnpm);
  for (const prefix of ["", "lib/get-ready/", "lib/get-ready-mcp/"]) {
    assert.equal(JSON.parse(read(prefix + "package.json")).engines.node, runtime.node, prefix);
  }
  assert.ok(isSupportedNode(runtime.nodeDefault));
  for (const range of runtime.node.split(" || ")) {
    const [, major, minor, patch, upper] = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/.exec(range);
    assert.equal(Number(major) + 1, Number(upper));
    assert.ok(isSupportedNode([major, minor, patch].join(".")));
    const previous = Number(patch) ? [major, minor, Number(patch)-1] : [major, Number(minor)-1, 999];
    assert.equal(isSupportedNode(previous.join(".")), false);
  }
});

import { readyNodeMinimums, readyNodeLabel } from "../src/lib/ready-node.mjs";

test("the first-agent guide names precisely the adapter's lowest supported patches", () => {
  assert.deepEqual(readyNodeMinimums, ["22.23.5", "24.22.3", "26.13.1"]);
  for (const minimum of readyNodeMinimums) {
    assert(readyNodeLabel.includes(minimum + "+"));
    assert(isSupportedNode(minimum));
    const [major, minor, patch] = minimum.split(".").map(Number);
    assert(!isSupportedNode([major, minor, patch - 1].join(".")));
  }
});
