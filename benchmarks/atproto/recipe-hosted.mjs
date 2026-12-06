import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { extractPdsUrl } from "@atproto/oauth-client-node";
import { collection, exportPublic, recipe, remixRecipe } from "./recipe-record.mjs";
import { RecipeGrantError, withRecipeSession } from "./recipe-oauth.mjs";

const operations = Object.freeze({ publish: "publisher", remix: "remixer", finish: "publisher" });
const didPattern = /^did:(?:plc:[a-z2-7]{24}|web:[a-zA-Z0-9.:%-]+)$/;
const keyPattern = /^asset-hunter-[a-z0-9-]{1,40}$/;
const endpoint = action => `/xrpc/com.atproto.repo.${action}`;

function fromUri(uri, cid) {
  const [repo, type, rkey, extra] = (uri?.startsWith("at://") ? uri.slice(5) : "").split("/");
  if (!didPattern.test(repo) || type !== collection || !keyPattern.test(rkey) || extra !== undefined || !cid) {
    throw new RecipeGrantError("Use the exact test AT URI and CID from the preceding receipt.");
  }
  remixRecipe({ uri, cid });
  return { repo, rkey, uri, cid };
}

async function read(identityResolver, repo, rkey, cid) {
  const identity = await identityResolver.resolve(repo, { signal: AbortSignal.timeout(8_000) });
  assert.equal(identity.did, repo, "The resolved identity did not match the receipt.");
  const pds = new URL(extractPdsUrl(identity.didDoc));
  assert(pds.protocol === "https:" && !pds.username && !pds.password, "The identity must resolve to an HTTPS PDS.");
  const url = new URL(endpoint("getRecord"), pds);
  url.search = new URLSearchParams({ repo, collection, rkey, ...(cid && { cid }) });
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(8_000) });
  const record = await response.json();
  if ([400, 404].includes(response.status) && record.error === "RecordNotFound") return null;
  assert(response.ok, `Public record read returned HTTP ${response.status}.`);
  assert.equal(record.uri, `at://${repo}/${collection}/${rkey}`);
  if (cid) assert.equal(record.cid, cid, "The independently read CID did not match.");
  return record;
}

async function write(session, action, input, signal) {
  signal?.throwIfAborted();
  const response = await session.fetchHandler(endpoint(action), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo: session.did, collection, ...input }),
    signal: AbortSignal.timeout(10_000),
  });
  assert(response.ok, `${action} returned HTTP ${response.status}. Read the same test key before retrying.`);
  return action === "createRecord" ? await response.json() : await response.body?.cancel();
}

async function create(session, resolver, rkey, value, readRecord, signal) {
  const existing = await readRecord(resolver, session.did, rkey);
  const written = existing ?? await write(session, "createRecord", { rkey, record: value, validate: false }, signal);
  const record = await readRecord(resolver, session.did, rkey, written.cid);
  assert(record, "The test record was unavailable after the write.");
  assert.deepEqual(record.value, value, "This test key already points to different content.");
  return { uri: record.uri, cid: record.cid, created: !existing };
}

export async function runHostedTrial(args, { authorize = withRecipeSession, readRecord = read, checkpoint = () => {} } = {}) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "source-uri": { type: "string" }, "source-cid": { type: "string" },
      "remix-uri": { type: "string" }, "remix-cid": { type: "string" },
    },
  });
  const [mode, did, key] = positionals;
  assert.equal(positionals.length, 3, "Use preflight DID publisher|remixer, or publish|remix|finish DID asset-hunter-KEY.");
  assert(didPattern.test(did), "Provide the approved public DID.");
  if (mode === "preflight") {
    return authorize(did, key, undefined, async resolver =>
      await readRecord(resolver, did, "asset-hunter-preflight") === null ? "RecordNotFound" : "Found");
  }
  const role = Object.hasOwn(operations, mode) && operations[mode];
  assert(role, "Choose publish, remix, finish or preflight.");
  assert(keyPattern.test(key), "Use a dedicated asset-hunter- test key.");
  const source = mode === "publish" ? undefined : fromUri(values["source-uri"], values["source-cid"]);
  const remix = mode === "finish" ? fromUri(values["remix-uri"], values["remix-cid"]) : undefined;
  if (mode === "remix") assert.notEqual(did, source.repo, "A separate identity must publish the remix.");
  if (mode === "finish") {
    assert.equal(did, source.repo, "Only the original publisher can update its test record.");
    assert.equal(key, source.rkey, "Use the original recipe-test key.");
    assert.notEqual(did, remix.repo, "A separate identity must publish the remix.");
  }
  const complete = receipt => {
    checkpoint({ operation: mode, ...receipt });
    return receipt;
  };
  return await authorize(did, role, async (session, resolver, signal) => {
    if (mode === "publish") return complete(await create(session, resolver, key, recipe, readRecord, signal));
    if (mode === "remix") {
      const original = await readRecord(resolver, source.repo, source.rkey, source.cid);
      assert(original, "The original CID must resolve before remixing.");
      assert.deepEqual(original.value, recipe);
      const result = await create(session, resolver, key, remixRecipe(source), readRecord, signal);
      return complete({ ...result, source: { uri: source.uri, cid: source.cid } });
    }
    const linked = await readRecord(resolver, remix.repo, remix.rkey, remix.cid);
    assert(linked, "The independent remix CID must resolve before updating the original.");
    assert.deepEqual(linked.value, remixRecipe(source));
    const original = await readRecord(resolver, did, key);
    if (!original) return complete({ sourceAlreadyAbsent: true, remix: { uri: linked.uri, cid: linked.cid } });
    const revised = exportPublic({ ...recipe, revision: 2 });
    if (original.cid === source.cid) {
      assert.deepEqual(original.value, recipe);
      await write(session, "putRecord", { rkey: key, record: revised, swapRecord: source.cid, validate: false }, signal);
    } else {
      assert.deepEqual(original.value, revised, "The original test key changed outside this trial.");
    }
    const update = await readRecord(resolver, did, key);
    assert(update, "The revised test record was unavailable.");
    assert.deepEqual(update.value, revised);
    const updated = { uri: update.uri, cid: update.cid };
    checkpoint({ operation: "update", ...updated });
    await write(session, "deleteRecord", { rkey: key, swapRecord: update.cid }, signal);
    assert.equal(await readRecord(resolver, did, key), null, "The source record still resolves after deletion.");
    checkpoint({ operation: "delete", uri: source.uri, deleted: true });
    const remaining = await readRecord(resolver, remix.repo, remix.rkey, remix.cid);
    assert(remaining, "The independent remix did not resolve after source deletion.");
    assert.deepEqual(remaining.value, remixRecipe(source));
    return complete({ updated, deleted: true, remix: { uri: remaining.uri, cid: remaining.cid } });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const receipt = await runHostedTrial(process.argv.slice(2), {
      checkpoint(value) { console.log(JSON.stringify({ checkpoint: value })); },
    });
    console.log(JSON.stringify(receipt));
  } catch (error) {
    // OAuth and transport errors can include callback parameters.
    const reason = (error instanceof assert.AssertionError || error instanceof RecipeGrantError) ? error.message.split("\n")[0] : error.name;
    console.error(`Recipe trial stopped. ${reason}`);
    process.exitCode = 1;
  }
}
