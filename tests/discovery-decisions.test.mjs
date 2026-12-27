import test from "node:test";
import assert from "node:assert/strict";
import { askAboutArtwork } from "../src/lib/artwork-decisions.ts";
import { getBrief } from "../src/lib/portfolio-decisions.ts";
import { artworkRevision, publicShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";

test("Discovery can open investigation and implementation questions in the existing Decisions store", async () => {
  const resolved = await publicShareArtwork("bogan-hustler-game-cover");
  assert.equal(resolved.status, 200);
  const revision = await artworkRevision(resolved.artwork);
  const db = sqliteD1({ schema: migration("0047_portfolio_decisions.sql") });
  try {
    const investigate = await askAboutArtwork(db, "owner-a", resolved.artwork.assetId, revision);
    assert.match(investigate.decision.id, /-investigate$/);
    assert.equal(investigate.decision.category, "Creative review");
    assert.ok(investigate.decision.options.some((option) => option.id === "revise"));

    const implement = await askAboutArtwork(db, "owner-a", resolved.artwork.assetId, revision, "implement");
    assert.match(implement.decision.id, /-implement$/);
    assert.equal(implement.decision.category, "Product direction");
    assert.deepEqual(implement.decision.options.map((option) => option.id), ["build", "revise", "apply", "reference"]);
    assert.equal((await getBrief(db, "owner-a", implement.decision.id)).subject.revision, revision);
    await assert.rejects(askAboutArtwork(db, "owner-a", resolved.artwork.assetId, "a".repeat(64)), { code: "ARTWORK_CHANGED" });
  } finally { db.cleanup(); }
});

test("The workerd trial links the evidence and a recommendation in Discovery", async () => {
  const db = sqliteD1({ schema: migration("0047_portfolio_decisions.sql") });
  try {
    const brief = await getBrief(db, "owner-a", "workerd-private-job");
    assert.equal(brief.category, "Discovery");
    assert.ok(brief.sources.some(({ url }) => url.endsWith("/issues/1874")));
    assert.ok(brief.options.some(({ id }) => id === brief.recommendation.choice));
  } finally {
    db.cleanup();
  }
});
