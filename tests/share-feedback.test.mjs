import test from "node:test";
import assert from "node:assert/strict";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";
import { handleShareFeedback, readDiscoverySignals } from "../src/lib/share-feedback.ts";
import { artworkRevision, publicShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { briefingAudioFeedback, shareFilms } from "../src/lib/share-films.ts";

const origin = "https://composer.test";
const first = shareFilms[0];
const second = shareFilms[1];
const save = {
  action: "save", assetId: first.id, revision: first.revision,
  vote: "down", reasons: ["Hard to read on a phone"], note: "Enlarge the menu in the opening.",
};
const make = (payload, requestOrigin = origin) => new Request(origin + "/api/share-feedback", payload ? {
  method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(payload),
} : undefined);

test("film feedback is private, optionally reasoned, editable and scoped to the asset revision", async () => {
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const owner = "owner-a";
  const call = (payload, auth = owner, site = origin) => handleShareFeedback(make(payload, site), auth, db);
  try {
    assert.equal((await call(save, "")).status, 401);
    assert.equal((await call(save, owner, "https://other.test")).status, 403);
    assert.equal((await call({...save, actorId:"owner-b"})).status, 400);
    assert.equal((await call({...save, revision:"a".repeat(64)})).status, 409);
    assert.equal((await call({...save, reasons:["Good sound"]})).status, 400);
    assert.equal((await call({...save, note:"x".repeat(10_000)})).status, 400);
    const receipt = await call(save);
    assert.equal(receipt.status, 200);
    assert.equal(receipt.headers.get("Cache-Control"), "private, no-store");
    const {item} = await receipt.json();
    assert.deepEqual([item.revision, item.note, item.reasons], [first.revision, save.note, save.reasons]);
    assert.equal(Object.hasOwn(item, "actorId"), false);
    const vote = {action:"film-vote", assetId:first.id, revision:first.revision, vote:"up"};
    assert.equal((await call(vote, "")).status, 401);
    assert.equal((await call({...vote, revision:"a".repeat(64)})).status, 409);
    assert.equal((await call({...vote, note:"Do not replace the saved note."})).status, 400);
    const repeated = (await (await call({...vote,vote:"down"})).json()).item;
    assert.deepEqual([repeated.vote, repeated.note, repeated.reasons], ["down", save.note, save.reasons]);
    const changed = (await (await call(vote)).json()).item;
    assert.deepEqual([changed.vote, changed.note, changed.reasons], ["up", save.note, []]);
    const revised = await call({...save, vote:"up", reasons:[], note:""});
    assert.equal((await revised.json()).item.vote, "up");
    await call({...save, assetId:second.id, revision:second.revision});
    assert.deepEqual((await (await call(undefined, "owner-b")).json()).items, []);
    const remove = {action:"remove", assetId:first.id, revision:first.revision};
    assert.equal((await call(remove, "owner-b")).status, 200);
    assert.equal((await (await call()).json()).items.length, 2);
    assert.equal((await call(remove)).status, 200);
    const remaining = (await (await call()).json()).items;
    assert.deepEqual(remaining.map(item=>item.assetId), [second.id]);
  } finally { db.cleanup(); }
});

test("briefing audio feedback uses the matching recording and private actor", async () => {
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const [first, second] = briefingAudioFeedback;
  const audio = { action: "save", assetId: first.id, revision: first.revision,
    vote: "down", reasons: ["Hard to follow"], note: "Clarify the transition." };
  const call = (payload, actor = "listener-a") => handleShareFeedback(make(payload), actor, db);
  try {
    assert.equal((await call(audio, "")).status, 401);
    assert.equal((await call({ ...audio, revision: second.revision })).status, 409);
    assert.equal((await call({ ...audio, reasons: ["Needs more real product footage"] })).status, 400);
    const receipt = await call(audio);
    assert.equal(receipt.status, 200);
    const { item } = await receipt.json();
    assert.deepEqual([item.href, item.assetId, item.revision], [first.href, first.id, first.revision]);
    const vote = { action: "film-vote", assetId: second.id, revision: second.revision, vote: "up" };
    assert.equal((await call(vote)).status, 200);
    assert.deepEqual((await (await call(undefined, "listener-b")).json()).items, []);
    const saved = (await (await call()).json()).items;
    assert.deepEqual(new Set(saved.map(item => item.assetId)), new Set([first.id, second.id]));
  } finally { db.cleanup(); }
});

test("Discovery less and skip signals reuse private feedback without overwriting notes or likes", async () => {
  const resolved = await publicShareArtwork("bogan-hustler-game-cover");
  assert.equal(resolved.status, 200);
  const revision = await artworkRevision(resolved.artwork);
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const call = (actor, payload) => handleShareFeedback(make(payload), actor, db);
  const key = { assetId: resolved.artwork.assetId, revision };
  try {
    assert.equal((await call("", { ...key, action: "discovery-signal", signal: "less", active: true })).status, 401);
    assert.equal((await call("alice", { ...key, action: "discovery-signal", signal: "less", active: true })).status, 200);
    assert.deepEqual((await readDiscoverySignals("alice", db)).map((item) => [item.assetId, item.discoverySignal]), [[key.assetId, "less"]]);
    assert.deepEqual(await readDiscoverySignals("bob", db), []);

    await call("alice", { ...key, action: "quick-like", liked: true });
    await call("alice", { ...key, action: "discovery-signal", signal: "skip", active: true });
    const read = () => handleShareFeedback(new Request(origin + "/api/share-feedback?" + new URLSearchParams(key)), "alice", db);
    const skipped = await (await read()).json();
    assert.equal(skipped.signal, "skip");
    assert.equal(skipped.item, null);
    assert.equal(skipped.liked, true);

    await call("alice", { ...key, action: "discovery-signal", signal: "skip", active: false });
    const restored = await (await read()).json();
    assert.equal(restored.signal, null);
    assert.equal(restored.liked, true);
    assert.equal(restored.item, null);

    await call("alice", { ...key, action: "save", vote: "up", reasons: [], note: "Keep the crew together." });
    await call("alice", { ...key, action: "discovery-signal", signal: "less", active: true });
    await call("alice", { ...key, action: "discovery-signal", signal: "less", active: false });
    const detailed = await (await read()).json();
    assert.equal(detailed.item.note, "Keep the crew together.");
    assert.equal(detailed.liked, true);
    assert.equal(detailed.signal, null);
  } finally { db.cleanup(); }
});

test("optional craft rating stays separate from likes and survives unrelated edits", async () => {
  const resolved = await publicShareArtwork("bogan-hustler-game-cover");
  assert.equal(resolved.status, 200);
  const revision = await artworkRevision(resolved.artwork);
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const call = (payload) => handleShareFeedback(make(payload), "alice", db);
  const read = () => handleShareFeedback(new Request(origin + "/api/share-feedback?" + new URLSearchParams({assetId:resolved.artwork.assetId,revision})), "alice", db);
  const key = { assetId: resolved.artwork.assetId, revision };
  const save = { ...key, action: "save", vote: "up", reasons: [], note: "Strong cover." };
  try {
    assert.equal((await call({...save, quality:0})).status, 400);
    assert.equal((await call({...save, quality:6})).status, 400);
    assert.equal((await call({...save, quality:4})).status, 200);
    assert.equal((await (await read()).json()).item.quality, 4);
    assert.equal((await (await read()).json()).liked, true);

    await call({...save, note:"Strong cover, clearer title."});
    assert.equal((await (await read()).json()).item.quality, 4);
    await call({...key, action:"quick-like", liked:false});
    assert.equal((await (await read()).json()).liked, false);
    assert.equal((await (await read()).json()).item.quality, 4);
    await call({...save, quality:null});
    assert.equal((await (await read()).json()).item.quality, null);
  } finally { db.cleanup(); }
});
