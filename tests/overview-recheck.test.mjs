import test from "node:test";
import assert from "node:assert/strict";
import { sourceRecheckResult, workspaceResourceFindings } from "../src/lib/overview-attention.ts";

const source = { id: "orders", label: "Orders", atLimit: false };

test("a checked zero is a successful read; unavailable and restricted are not", () => {
  assert.deepEqual(
    sourceRecheckResult(
      { ...source, status: "checked", count: 0, note: "" },
      "12:00 UTC",
    ),
    {
      ok: true,
      message: "Orders rechecked. 0 retained problem records, read 12:00 UTC.",
    },
  );
  for (const status of ["unavailable", "restricted"]) {
    const result = sourceRecheckResult(
      { ...source, status, count: null, note: "Could not read orders." },
      "12:00 UTC",
    );
    assert.equal(result.ok, false);
    assert.equal(result.message, "Could not read orders.");
  }
  assert.equal(sourceRecheckResult(undefined, "12:00 UTC").ok, false);
  assert.equal(
    sourceRecheckResult(
      { ...source, status: "checked", count: null, note: "Count unavailable." },
      "12:00 UTC",
    ).ok,
    false,
  );
});

test("archived configurations stay out of attention only with complete evidence", () => {
  const drift = { code: "source-drift" };
  const unconfirmed = { code: "unfinished-operation" };
  const tags = { code: "provider-tag-drift" };
  const resource = {
    bindings: [{ stackStatus: "archived" }],
    findings: [drift, { code: "unapplied-settings" }, { code: "stale-check" }, unconfirmed, tags],
  };
  assert.deepEqual(workspaceResourceFindings(resource, true), [unconfirmed, tags]);
  assert.deepEqual(workspaceResourceFindings(resource, false), resource.findings);
  assert.deepEqual(workspaceResourceFindings({ ...resource, bindings: [] }, true), resource.findings);
  assert.deepEqual(workspaceResourceFindings({
    ...resource,
    bindings: [...resource.bindings, { stackStatus: "published" }],
  }, true), resource.findings);
});
