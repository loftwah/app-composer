import test from "node:test";
import assert from "node:assert/strict";
import { artworkRevision, composerShareCollection } from "../src/lib/share-catalogue-asset.ts";
import { currentDiscoverySignals, rankDiscovery } from "../src/lib/discovery-feed.ts";

const catalogue = [
  ...composerShareCollection("bogan-hustler"),
  ...composerShareCollection("rapper-tycoon"),
  ...composerShareCollection("maestro-brand"),
  ...composerShareCollection("link-check-preview"),
  ...composerShareCollection("who-keeps-the-map"),
  ...composerShareCollection("operation-world-domination"),
];
const bogan = catalogue.find((item) => item.assetId === "bogan-hustler-game-cover");
const rapper = catalogue.find((item) => item.assetId === "rapper-tycoon-first-release-sleeve");

async function signal(artwork, overrides = {}) {
  return {
    assetId: artwork.assetId,
    revision: await artworkRevision(artwork),
    vote: "up",
    liked: true,
    quickOnly: true,
    discoverySignal: null,
    updatedAt: "2026-12-08T00:00:00.000Z",
    ...overrides,
  };
}

test("Discovery starts with a varied, duplicate-free selection from the real catalogue", () => {
  const feed = rankDiscovery(catalogue, [], [], "2026-12-08");
  assert.equal(feed.picks.length, 8);
  assert.equal(new Set(feed.picks.map((pick) => pick.artwork.assetId)).size, 8);
  assert.ok(new Set(feed.picks.map((pick) => pick.artwork.project)).size >= 4);
  assert.ok(feed.picks.every((pick) => pick.artwork.visibility !== "private"));
  assert.ok(feed.picks.every((pick) => pick.reason && pick.evidence.length > 0));
});

test("a real creative reaction changes the next creative recommendation and explains why", async () => {
  const baseline = rankDiscovery(catalogue, [], [], "2026-12-08");
  const adapted = rankDiscovery(catalogue, [], [await signal(bogan)], "2026-12-08");
  assert.ok(adapted.picks.findIndex((pick) => pick.artwork.assetId === rapper.assetId) <
    baseline.picks.findIndex((pick) => pick.artwork.assetId === rapper.assetId));
  const pick = adapted.picks.find((item) => item.artwork.assetId === rapper.assetId);
  assert.match(pick.reason, /Bogan Hustler/);
  assert.ok(pick.evidence.some((item) => /Game Studio/i.test(item)));
});

test("an engineering reaction promotes useful product work without collapsing variety", async () => {
  const linkCheck = catalogue.find((item) => item.assetId === "link-check-preview");
  const adapted = rankDiscovery(catalogue, [], [await signal(linkCheck)], "2026-12-08");
  assert.equal(adapted.positiveCount, 1);
  assert.ok(adapted.picks.some((pick) => pick.artwork.project === "linkcheck"));
  assert.ok(new Set(adapted.picks.map((pick) => pick.artwork.project)).size >= 3);
});

test("not-for-me and skip signals stay distinct and contrast remains a real different direction", async () => {
  const less = await signal(bogan, { vote: "down", liked: false, discoverySignal: "less" });
  const feed = rankDiscovery(catalogue, [], [less], "2026-12-08");
  assert.equal(feed.negativeCount, 1);
  const rapperPick = feed.picks.find((pick) => pick.artwork.assetId === rapper.assetId);
  if (rapperPick?.contrast) {
    assert.notEqual(rapperPick.contrast.project, rapperPick.artwork.project);
    assert.equal(rapperPick.contrast.category, rapperPick.artwork.category);
  }
  const skipped = await signal(bogan, { vote: "down", liked: false, discoverySignal: "skip" });
  const small = rankDiscovery([bogan, rapper, linkCheckForTest()], [], [skipped], "2026-12-08");
  assert.equal(small.skippedCount, 1);
  assert.equal(small.picks.at(-1).artwork.assetId, bogan.assetId);
});

test("stale feedback revisions never shape the current feed", async () => {
  const stale = await signal(bogan, { revision: "a".repeat(64) });
  assert.deepEqual(await currentDiscoverySignals(catalogue, [stale]), []);
  const current = await signal(bogan);
  assert.deepEqual((await currentDiscoverySignals(catalogue, [current])).map((item) => item.assetId), [bogan.assetId]);
});

function linkCheckForTest() {
  return catalogue.find((item) => item.assetId === "link-check-preview");
}
