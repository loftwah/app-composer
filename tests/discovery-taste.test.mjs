import test from "node:test";
import assert from "node:assert/strict";
import { askAboutArtwork } from "../src/lib/artwork-decisions.ts";
import { readDecisionTasteSignals } from "../src/lib/discovery-taste.ts";
import { currentDiscoverySignals, rankDiscovery } from "../src/lib/discovery-feed.ts";
import { recordDecision } from "../src/lib/portfolio-decisions.ts";
import { artworkRevision, composerShareCollection } from "../src/lib/share-catalogue-asset.ts";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";

const catalogue = [
  ...composerShareCollection("bogan-hustler"),
  ...composerShareCollection("rapper-tycoon"),
  ...composerShareCollection("maestro-brand"),
  ...composerShareCollection("link-check-preview"),
  ...composerShareCollection("who-keeps-the-map"),
  ...composerShareCollection("operation-world-domination"),
];

test("a saved Decisions choice becomes current taste evidence without becoming a like", async () => {
  const bogan = composerShareCollection("bogan-hustler")[0];
  const revision = await artworkRevision(bogan);
  const db = sqliteD1({ schema: [migration("0047_portfolio_decisions.sql"), migration("0048_decision_feedback_media.sql")].join("\n") });
  try {
    const brief = await askAboutArtwork(db, "owner-a", bogan.assetId, revision);
    await recordDecision(db, "owner-a", {
      id: brief.decision.id,
      revision: 0,
      selected: ["pass"],
      note: "Show less work like this.",
    });
    const signals = await readDecisionTasteSignals(db, "owner-a");
    assert.deepEqual(signals.map(({assetId, preference, choice, responseRevision}) => ({assetId, preference, choice, responseRevision})), [
      {assetId:bogan.assetId, preference:"negative", choice:"pass", responseRevision:1},
    ]);
    assert.deepEqual(await readDecisionTasteSignals(db, "owner-b"), []);
    const current = await currentDiscoverySignals(catalogue, signals);
    const feed = rankDiscovery(catalogue, [], current, "2026-12-08");
    assert.equal(feed.decisionCount, 1);
    assert.equal(feed.negativeCount, 1);
    assert.notEqual(feed.picks.find((pick) => pick.artwork.assetId === bogan.assetId)?.liked, true);

    await recordDecision(db, "owner-a", {
      id: brief.decision.id,
      revision: 1,
      selected: ["feature"],
      note: "Use this direction for the next game cover.",
    });
    const revised = await readDecisionTasteSignals(db, "owner-a");
    assert.equal(revised[0].preference, "positive");
    assert.equal(revised[0].responseRevision, 2);
    const promoted = rankDiscovery(catalogue, [], await currentDiscoverySignals(catalogue, revised), "2026-12-08");
    const rapper = promoted.picks.find((pick) => pick.artwork.assetId === "rapper-tycoon-first-release-sleeve");
    assert.ok(rapper);
    assert.match(rapper.reason, /saved Decision/);
    assert.match(rapper.evidence.join(" "), /feature/);
  } finally { db.cleanup(); }
});
