import assert from "node:assert/strict";
import test from "node:test";
import {
  campaignDraft,
  campaignPath,
  shareCampaign,
  shareCampaigns,
} from "../src/lib/share-campaigns.ts";
import { publicShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import { blueskyUsage } from "../src/lib/share-approval.ts";

test("public campaigns resolve exact artwork and three deterministic placement drafts", async () => {
  assert.equal(
    new Set(shareCampaigns.map(({ artworkId }) => artworkId)).size,
    shareCampaigns.length,
  );
  for (const plan of shareCampaigns) {
    const result = await publicShareArtwork(plan.artworkId);
    assert.equal(result.status, 200);
    const artwork = result.artwork;
    assert.equal(plan, shareCampaign(plan.id));
    const drafts = await Promise.all(
      plan.placements.map(async (placement) => {
        const draft = await campaignDraft(plan, placement, artwork);
        assert.deepEqual(draft, await campaignDraft(plan, placement, artwork));
        assert.ok(draft);
        const url = new URL(draft.record.direct);
        const landing = new URL(plan.landing.url);
        assert.equal(url.origin, landing.origin);
        assert.equal(url.pathname, landing.pathname);
        assert.equal(url.searchParams.get("utm_campaign"), plan.id);
        assert.equal(url.searchParams.get("utm_source"), placement.id);
        assert.equal(url.searchParams.get("utm_id"), plan.id);
        assert.equal(url.searchParams.get("utm_content"), draft.record.content);
        assert.ok(draft.record.content.startsWith(placement.angle + "-"));
        assert(
          draft.text.endsWith(
            "Artwork by " + artwork.credit + "\n" + draft.link,
          ),
        );
        assert(
          draft.fileText.includes(artwork.alt) &&
            draft.fileText.includes(artwork.sourceUrl),
        );
        if (placement.id === "bluesky")
          assert(blueskyUsage(draft.text).withinLimit);
        const route = new URL(campaignPath(plan.id, placement.id), landing);
        assert.equal(route.searchParams.get("placement"), placement.id);
        return draft;
      }),
    );
    assert.equal(new Set(drafts.map((draft) => draft.link)).size, 3);
    assert.equal(plan.placements[2].id, "x");
    assert.equal(drafts[2].limit, null);
    assert.match(drafts[2].fileName, /-x-draft.txt$/);
    assert.notEqual(drafts[0].text, drafts[1].text);
  }
});

test("drafts require their own public source and retain the full credit when refusing long copy", async () => {
  assert.equal(shareCampaign("unknown"), undefined);
  const plan = shareCampaigns[0];
  const { artwork } = await publicShareArtwork(plan.artworkId);
  const bluesky = plan.placements[0];
  assert.equal(
    await campaignDraft(plan, bluesky, { ...artwork, assetId: "different" }),
    null,
  );
  assert.equal(
    await campaignDraft(plan, bluesky, { ...artwork, sourceUrl: null }),
    null,
  );
  assert.equal(
    await campaignDraft(
      plan,
      { ...bluesky, caption: "a".repeat(300) },
      artwork,
    ),
    null,
  );
});

test("both challenges retain the exact preset or audio excerpt through QR and placement tags", async () => {
  const { campaignCodes } = await import("../src/lib/share-campaigns.ts");
  for (const id of ["build-break", "two-intros"]) {
    const plan = shareCampaign(id);
    const { artwork } = await publicShareArtwork(plan.artworkId);
    const codes = campaignCodes(plan, "1".repeat(64));
    assert.equal(codes.length, 2);
    for (const { link } of [
      ...codes,
      ...(await Promise.all(
        plan.placements.map(async (p) => ({
          link: (await campaignDraft(plan, p, artwork)).record.direct,
        })),
      )),
    ]) {
      const url = new URL(link);
      assert.equal(url.searchParams.get("utm_campaign"), id);
      if (id === "build-break")
        assert.equal(url.searchParams.get("preset"), "tech-films");
      else assert.equal(url.hash, "#example=after-hours");
    }
  }
});

test("registered public redirects resolve only the reviewed version, independent of analytics", async () => {
  const { campaignResponse } =
    await import("../src/lib/campaign-resolution.ts");
  const home = new URL("https://composer.loftwah.com");
  const paths = new Set();
  for (const plan of shareCampaigns) {
    for (const p of plan.placements) {
      const record = await (await campaignResponse(home, plan.id, p.id)).json();
      const managed = new URL(record.managed);
      assert(!paths.has(record.managed));
      paths.add(record.managed);
      assert.equal(
        record.link,
        p.id === "bluesky" ? record.managed : record.direct,
      );
      const response = await campaignResponse(
        managed,
        plan.id,
        p.id,
        record.stamp,
      );
      assert.equal(response.status, 302);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.equal(
        response.headers.get("location"),
        record.direct + (new URL(record.direct).hash ? "" : "#"),
      );
      for (const override of [
        "?url=https://elsewhere.test",
        "?utm_id=other",
        "?gclid=foreign",
      ]) {
        assert.equal(
          (
            await campaignResponse(
              new URL(managed + override),
              plan.id,
              p.id,
              record.stamp,
            )
          ).status,
          404,
        );
      }
      assert.equal(
        (
          await campaignResponse(
            new URL("https://another.example"),
            plan.id,
            p.id,
            record.stamp,
          )
        ).status,
        404,
      );
      assert.equal(
        (await campaignResponse(managed, "foreign", p.id, record.stamp)).status,
        404,
      );
      assert.equal(
        (await campaignResponse(managed, plan.id, "private", record.stamp))
          .status,
        404,
      );
      assert.equal(
        (await campaignResponse(managed, plan.id, p.id, "0".repeat(32))).status,
        410,
      );
      const { artwork } = await publicShareArtwork(plan.artworkId);
      for (const variant of [
        { ...artwork, revisionSource: "changed" },
        { ...artwork, credit: "New credit" },
      ]) {
        const changed = await campaignDraft(plan, p, variant);
        assert.notEqual(changed.record.managed, record.managed);
        assert.notEqual(changed.record.direct, record.direct);
      }
    }
  }
});
