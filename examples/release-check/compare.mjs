import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import plain from "./plain/index.ts";
import effect from "./effect/index.ts";
import { sample, scenarios } from "./plain/contract.ts";

for (const file of ["contract.ts", "check.test.mjs"]) {
  const source = (kind) =>
    readFile(new URL("./" + kind + "/" + file, import.meta.url), "utf8");
  assert.equal(await source("plain"), await source("effect"), file);
}
async function run(worker, name) {
  const request =
    name === "receipt"
      ? new Request("https://example.com/check", {
          method: "POST",
          body: JSON.stringify(sample()),
        })
      : new Request("https://example.com/check?scenario=" + name);
  const reply = await worker.fetch(request);
  return { status: reply.status, ...(await reply.json()) };
}
for (const name of [...scenarios, "receipt"]) {
  const a = await run(plain, name);
  assert.deepEqual(a, await run(effect, name), name);
  console.log(
    name,
    a.status,
    a.code,
    a.reads,
    a.results.map((r) => r.code).join(" "),
  );
}
