import assert from "node:assert/strict";
import test from "node:test";
import { deviceTransaction } from "../src/lib/device-transaction.ts";

test("a blocked version store cannot silently save when it unblocks later", async () => {
  const calls = [];
  const request = {
    transaction: { abort: () => calls.push("aborted") },
    result: { close: () => calls.push("closed") },
  };
  const save = deviceTransaction(
    { open: () => request }, "fixture", ["files"], "readwrite",
    () => calls.push("initialised"), () => calls.push("wrote"),
  );
  request.onblocked();
  await assert.rejects(save, { name: "InvalidStateError" });
  request.onupgradeneeded();
  request.onsuccess();
  assert.deepEqual(calls, ["aborted", "closed"]);
});

test("a failed index write aborts its pending file and closes the connection", async () => {
  const calls = [];
  const request = { result: {
    transaction: () => ({ abort: () => calls.push("aborted") }),
    close: () => calls.push("closed"),
  } };
  const save = deviceTransaction(
    { open: () => request }, "fixture", ["files", "versions"], "readwrite",
    () => assert.fail("existing store"), () => {
      calls.push("queued");
      throw Error("index unavailable");
    },
  );
  request.onsuccess();
  await assert.rejects(save, /index unavailable/);
  assert.deepEqual(calls, ["queued", "aborted", "closed"]);
});
