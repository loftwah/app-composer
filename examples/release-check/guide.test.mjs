import test from "node:test";
import assert from "node:assert/strict";
import { render } from "./guide.mjs";
import { scenarios } from "./plain/contract.ts";

test("the example guide describes the actual GET results and omits private inputs", async () => {
  const files = await render();
  const { operationId, diagnostics } = JSON.parse(files["diagnostics.json"]);
  const { paths } = JSON.parse(files["openapi.json"]);
  const operation = paths["/check"].get;
  assert.deepEqual(Object.keys(paths["/check"]), ["get"]);
  assert.equal(operation.operationId, operationId);
  assert.deepEqual(operation.parameters[0].schema.enum, scenarios);
  assert.deepEqual(diagnostics.map(row => row.scenario), scenarios);
  for (const { status, scenario, ...result } of diagnostics) {
    assert.deepEqual(operation.responses[status].content["application/json"].examples[scenario].value, result);
    for (const name of ["guide.md", "index.html"])
      assert.ok(files[name].includes(scenario + " · HTTP " + status + " · " + result.code));
  }
  const find = name => diagnostics.find(row => row.scenario === name);
  assert.equal(find("denied").reads, 0);
  assert.equal(find("denied").status, 403);
  assert.equal(find("recover").results[1].attempts, 2);
  assert.equal(find("timeout").results[1].code, "timeout");
  assert.doesNotMatch(JSON.stringify(files), /internal diagnosis|release-7|11111111111111111111/);
});
