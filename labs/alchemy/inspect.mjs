import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

// Only the reviewed, byte-pinned local fixture is executable. No input supplies
// a command, path, identity or write approval. The intent describes a lab, not
// a provisioning protocol.
const pins = {
  "intent.json":
    "48a487ff5737dc14741c50ae043412aa83424c89fd7b5ff8a0a4ee7700952034",
  "alchemy.run.ts.fixture":
    "89eed820b3f89d3b9ed075ce68837f7a57557887c2d6a297329428d945063149",
  "worker.ts.fixture":
    "f6492e103693a0bd22cb24aff2619a13ded282f1e66a87172576f4e701bf73bc",
  "wrangler.json.fixture":
    "021434048039832a284c5c4bb39797d031d210e1d95838d07af9f168fc579d57",
  "emdash.ts.fixture":
    "582ed3436b7396adfb855a63849be9bac2f126543f86fa377bc9756e3b8b20a7",
};
export function reviewedFile(name) {
  if (!Object.hasOwn(pins, name)) throw Error("Unknown template");
  const bytes = readFileSync(new URL(name, import.meta.url));
  if (hash("sha256", bytes) !== pins[name])
    throw Error("Re-review the changed fixture");
  return bytes;
}
export function inspect(input, args = []) {
  const fixed = JSON.parse(reviewedFile("intent.json"));
  if (args.length || !isDeepStrictEqual(input, fixed))
    throw Error("Only the reviewed local replay is supported");
  return fixed;
}

export function localBinding(db, worker, expected) {
  const valid = (record, type) =>
    record?.providerMode === "local" &&
    record.resourceType === type &&
    ["created", "updated"].includes(record.status) &&
    record.attr?.accountId === "0".repeat(32);
  const id = db?.attr?.databaseId;
  const links = worker?.bindings?.[0]?.data?.bindings;
  if (
    !valid(db, "Cloudflare.D1Database") ||
    !valid(worker, "Cloudflare.Worker") ||
    typeof id !== "string" ||
    !/^dev:[0-9a-f-]{36}$/.test(id) ||
    (expected !== undefined && id !== expected) ||
    worker.bindings?.length !== 1 ||
    worker.bindings[0].sid !== "DB" ||
    links?.length !== 1 ||
    links[0].type !== "d1" ||
    links[0].name !== "DB" ||
    links[0].databaseId !== id
  )
    throw Error("Unconfirmed resource or binding. Stop and reconcile.");
  return id;
}
