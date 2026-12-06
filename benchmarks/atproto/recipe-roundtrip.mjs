import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { TestNetworkNoAppView } from "@atproto/dev-env";
import { runHostedTrial } from "./recipe-hosted.mjs";
import { collection, exportPublic, lexiconVersion, recipe as schema, remixRecipe, validateRecipe } from "./recipe-record.mjs";

const execute = promisify(execFile);
const challenge = {
  ...schema, privateCorpus: "lab-corpus-canary", ownerNote: "lab-preference-canary",
  credential: "lab-credential-canary", command: "lab-action-canary",
};
assert.deepEqual(exportPublic(challenge), schema);

async function account(pds, label, suffix) {
  const handle = label + suffix;
  const response = await fetch(pds.url + "/xrpc/com.atproto.server.createAccount", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ handle, email: label + "@example.invalid", password: randomUUID() }),
  });
  const data = await response.json();
  assert(response.ok, JSON.stringify({ op: "createAccount", status: response.status, error: data.error, message: data.message }));
  return { host: pds.url, did: data.did, token: data.accessJwt };
}

async function write(actor, action, payload) {
  const response = await fetch(actor.host + "/xrpc/com.atproto.repo." + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + actor.token },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

// A clean Node process makes a fresh unauthenticated HTTP request.
async function independentRead(host, repo, rkey, cid) {
  const args = { repo, collection, rkey, ...(cid && { cid }) };
  const endpoint = host + "/xrpc/com.atproto.repo.getRecord?" + new URLSearchParams(args);
  const script = 'const r=await fetch(process.argv[1]); console.log(JSON.stringify({status:r.status,body:await r.json()}));';
  const { stdout } = await execute(process.execPath, ["--input-type=module", "-e", script, endpoint], { timeout: 6000 });
  return JSON.parse(stdout);
}

const start = performance.now();
const network = await TestNetworkNoAppView.create({ extraPdses: 1 });
try {
  const [remixPds] = network.extraPdses;
  assert.notEqual(network.pds.url, remixPds.url);
  const publisher = await account(network.pds, "publisher", ".test");
  const remixer = await account(remixPds, "remixer", ".test2");
  assert.notEqual(publisher.did, remixer.did);
  const rkey = "event-trays";
  const input = { repo: publisher.did, collection, rkey, validate: false };
  const initial = await write(publisher, "createRecord", { ...input, record: exportPublic(challenge) });
  assert(initial.ok, JSON.stringify(initial));
  const before = await independentRead(publisher.host, publisher.did, rkey);
  assert.equal(before.status, 200);
  assert.equal(before.body.cid, initial.data.cid);
  assert.deepEqual(before.body.value, schema);
  validateRecipe(before.body.value);
  const ref = { uri: before.body.uri, cid: before.body.cid };
  const remix = remixRecipe(ref);
  const second = await write(remixer, "createRecord", {
    ...input, repo: remixer.did, rkey: "queue-trays", record: exportPublic({ ...remix, parent: { ...ref, credential: "nest-canary" } }),
  });
  assert(second.ok, JSON.stringify(second));
  const remixRead = await independentRead(remixer.host, remixer.did, "queue-trays");
  assert.equal(remixRead.status, 200);
  assert.deepEqual(remixRead.body.value.parent, ref);
  validateRecipe(remixRead.body.value);
  assert.equal(remixRead.body.cid, second.data.cid);
  const deny = await write(remixer, "putRecord", { ...input, record: schema });
  assert(!deny.ok);
  const updated = await write(publisher, "putRecord", {
    ...input, swapRecord: ref.cid, record: {...schema, revision: 2},
  });
  assert(updated.ok, JSON.stringify(updated));
  const afterUpdate = await independentRead(publisher.host, publisher.did, rkey);
  assert.equal(afterUpdate.body.value.revision, 2);
  assert.notEqual(afterUpdate.body.cid, ref.cid);
  const stale = await write(publisher, "putRecord", {
    ...input, swapRecord: ref.cid, record: {...schema, revision: 3},
  });
  assert(!stale.ok);
  const historical = await independentRead(publisher.host, publisher.did, rkey, ref.cid);
  const deletion = await write(publisher, "deleteRecord", {
    repo: publisher.did, collection, rkey, swapRecord: afterUpdate.body.cid,
  });
  assert(deletion.ok, JSON.stringify(deletion));
  const afterDelete = await independentRead(publisher.host, publisher.did, rkey);
  assert.notEqual(afterDelete.status, 200);
  const remixAfterDelete = await independentRead(remixer.host, remixer.did, "queue-trays");
  assert.deepEqual(remixAfterDelete.body.value.parent, ref);
  assert.deepEqual(before.body.value, schema);

  // Reuse the same command operations against the two real disposable PDSs.
  const actors = new Map([[publisher.did, publisher], [remixer.did, remixer]]);
  const harness = {
    authorize(did, role, operation) {
      const actor = actors.get(did);
      assert(actor);
      assert.equal(role, did === publisher.did ? "publisher" : "remixer");
      return operation({ did, fetchHandler: (path, init) => fetch(actor.host + path, {
        ...init, headers: { ...init.headers, Authorization: `Bearer ${actor.token}` },
      }) });
    },
    async readRecord(_resolver, did, key, cid) {
      const current = await independentRead(actors.get(did).host, did, key, cid);
      if (current.body.error === "RecordNotFound") return null;
      assert.equal(current.status, 200);
      return current.body;
    },
  };
  const publicKey = "asset-hunter-fixture";
  const published = await runHostedTrial(["publish", publisher.did, publicKey], harness);
  const retry = await runHostedTrial(["publish", publisher.did, publicKey], harness);
  assert.deepEqual(retry, { ...published, created: false });
  const remixArgs = ["remix", remixer.did, publicKey, "--source-uri", published.uri, "--source-cid", published.cid];
  await assert.rejects(runHostedTrial(["remix", publisher.did, ...remixArgs.slice(2)], harness), /separate identity/);
  const secondRecord = await runHostedTrial(remixArgs, harness);
  const finishArgs = ["finish", publisher.did, publicKey, ...remixArgs.slice(3), "--remix-uri", secondRecord.uri, "--remix-cid", secondRecord.cid];
  const cancelled = new AbortController();
  const interrupted = {
    ...harness,
    authorize(did, role, operate) {
      return harness.authorize(did, role, (session, resolver) => operate(session, resolver, cancelled.signal));
    },
    checkpoint(receipt) {
      assert.equal(receipt.operation, "update");
      cancelled.abort(new Error("trial interrupted after reading the update"));
    },
  };
  await assert.rejects(runHostedTrial(finishArgs, interrupted), /trial interrupted after reading the update/);
  const retained = await harness.readRecord(undefined, publisher.did, publicKey);
  assert.equal(retained.value.revision, 2);
  const checkpoints = [];
  const finished = await runHostedTrial(finishArgs, { ...harness, checkpoint: receipt => checkpoints.push(receipt) });
  assert.deepEqual(checkpoints.map(receipt => receipt.operation), ["update", "delete", "finish"]);
  assert.equal(checkpoints[0].cid, finished.updated.cid);
  assert.equal(finished.deleted, true);
  assert.deepEqual(finished.remix, { uri: secondRecord.uri, cid: secondRecord.cid });
  assert.equal((await runHostedTrial(finishArgs, harness)).sourceAlreadyAbsent, true);

  console.log(JSON.stringify({
    scope: "Official disposable PDS and PLC instances tested via loopback. No network-facing publish or DNS Lexicon.",
    toolkit: "@atproto/dev-env@0.8.3",
    node: process.version,
    lexiconVersion,
    collection,
    publisher: { did: publisher.did, ...ref },
    remixer: { did: remixer.did, uri: second.data.uri, cid: second.data.cid },
    rawRead: before.status, updateCid: afterUpdate.body.cid,
    crossIdentityWrite: { status: deny.status, code: deny.data.error },
    staleUpdate: { status: stale.status, code: stale.data.error },
    oldCidAfterUpdate: { status: historical.status, code: historical.body.error },
    issuerAfterDelete: { status: afterDelete.status, code: afterDelete.body.error },
    remixAfterSourceDelete: remixAfterDelete.status,
    privateFieldsExcluded: true,
    hostedCommandReplay: { create: true, retry: true, sameIdentityRefused: true, remix: true, update: true, delete: true, updateReceiptBeforeDelete: true, interruptedDeleteRefused: true },
    independentReader: "new unauthenticated Node process per read",
    elapsedMs: Math.round(performance.now() - start),
  }, null, 2));
} finally {
  await network.close();
}
