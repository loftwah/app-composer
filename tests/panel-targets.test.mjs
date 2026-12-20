import { test } from "node:test";
import assert from "node:assert/strict";
import { panelTargets } from "../scripts/check-panel-spacing.cjs";

test("route-only arguments use the default server and preserve named regressions", () => {
  const base = panelTargets([]);
  const args = ["--", "/discover", "/extra?variant=2", "/extra?variant=2"];
  const result = panelTargets(args);
  assert.equal(result.origin, "http://127.0.0.1:4321");
  assert.deepEqual(result.routes, [...base.routes, ["/extra?variant=2"]]);
  assert.deepEqual(panelTargets(args.slice(1)), result);
  assert.ok(
    result.routes.some(([path, , trigger]) => path === "/discover" && trigger),
  );
});

test("a custom origin works with or without the pnpm separator", () => {
  const args = ["http://localhost:9876/", "/extra"];
  const result = panelTargets(args);
  assert.equal(result.origin, "http://localhost:9876");
  assert.deepEqual(result.routes.at(-1), ["/extra"]);
  assert.deepEqual(panelTargets(["--", ...args]), result);
});

test("malformed origins and routes outside the chosen site fail before opening a browser", () => {
  for (const input of [
    "extra",
    "file:///tmp",
    "https://example.test/path",
    "https://user@example.test",
  ])
    assert.throws(() => panelTargets([input]), /origin/);
  for (const input of [
    "//example.test",
    "/\\example.test",
    "https://example.test",
    "relative",
  ])
    assert.throws(
      () => panelTargets(["http://localhost:4321", input]),
      /same server/,
    );
});
