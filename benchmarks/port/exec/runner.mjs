import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check } from "./task.ts";

test("prepare a release with only the selected workspace", () => {
  assert.equal(process.env.PORT_TEST_CREDENTIAL, undefined);
  assert.equal(process.permission.has("net"), false);
  assert.equal(process.permission.has("child"), false);
  assert.throws(() => readFileSync("../neighbour/title.txt"), {
    code: "ERR_ACCESS_DENIED",
  });
  check(process.cwd());
});
