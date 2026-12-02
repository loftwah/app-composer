import assert from "node:assert/strict";
import test from "node:test";
import { campaignDraft, campaignPath, shareCampaign, shareCampaigns } from "../src/lib/share-campaigns.ts";
import { publicShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { blueskyUsage } from "../src/lib/share-approval.ts";

test("the three public campaigns resolve exact artwork and two deterministic placement drafts", async () => {
  assert.equal(shareCampaigns.length, 3);
  assert.equal(new Set(shareCampaigns.map(({ artworkId }) => artworkId)).size, 3);
  for (const plan of shareCampaigns) {
    const result = await publicShareArtwork(plan.artworkId);
    assert.equal(result.status, 200);
    const artwork = result.artwork;
    assert.equal(plan, shareCampaign(plan.id));
    const drafts = plan.placements.map((placement) => {
      const draft = campaignDraft(plan, placement, artwork);
      assert.deepEqual(draft, campaignDraft(plan, placement, artwork));
      assert.ok(draft);
      const url = new URL(draft.link);
      const landing = new URL(plan.landing.url);
      assert.equal(url.origin, landing.origin);
      assert.equal(url.pathname, landing.pathname);
      assert.equal(url.searchParams.get("utm_campaign"), plan.id);
      assert.equal(url.searchParams.get("utm_source"), placement.id);
      assert.equal(url.searchParams.get("utm_content"), placement.angle);
      assert(draft.text.endsWith("Artwork by " + artwork.credit + "\n" + draft.link));
      assert(draft.fileText.includes(artwork.alt) && draft.fileText.includes(artwork.sourceUrl));
      if (placement.id === "bluesky") assert(blueskyUsage(draft.text).withinLimit);
      const route = new URL(campaignPath(plan.id, placement.id), landing);
      assert.equal(route.searchParams.get("placement"), placement.id);
      return draft;
    });
    assert.notEqual(drafts[0].link, drafts[1].link);
    assert.notEqual(drafts[0].text, drafts[1].text);
  }
});

test("drafts require their own public source and retain the full credit when refusing long copy", async () => {
  assert.equal(shareCampaign("unknown"), undefined);
  const plan = shareCampaigns[0];
  const { artwork } = await publicShareArtwork(plan.artworkId);
  const bluesky = plan.placements[0];
  assert.equal(campaignDraft(plan, bluesky, { ...artwork, assetId: "different" }), null);
  assert.equal(campaignDraft(plan, bluesky, { ...artwork, sourceUrl: null }), null);
  assert.equal(campaignDraft(plan, { ...bluesky, caption: "a".repeat(300) }, artwork), null);
});
