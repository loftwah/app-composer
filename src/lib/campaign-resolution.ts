import { publicShareArtwork } from "./share-catalogue-asset.ts";
import { campaignDraft, shareCampaign } from "./share-campaigns.ts";

// Only the portfolio's public, source-reviewed campaigns. No account, private
// calendar item or user-controlled URL is looked up by either public endpoint.
export async function campaignResponse(
  url: URL,
  id?: string,
  channel?: string,
  stamp?: string,
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
  };
  const unavailable = (status = 404) => new Response(null, { status, headers });
  const plan = shareCampaign(id);
  const placement = plan?.placements.find((p) => p.id === channel);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    !plan ||
    !placement ||
    url.search ||
    url.username ||
    url.password ||
    (!local && url.origin !== "https://composer.loftwah.com") ||
    (stamp !== undefined && !/^[a-f0-9]{32}$/.test(stamp))
  )
    return unavailable();
  const result = await publicShareArtwork(plan.artworkId);
  if (result.status !== 200) return unavailable(result.status);
  const draft = await campaignDraft(plan, placement, result.artwork);
  if (!draft) return unavailable();
  if (stamp === undefined) return Response.json(draft.record, { headers });
  if (stamp !== draft.record.stamp) return unavailable(410);
  // An empty fragment prevents inheriting an arbitrary fragment from the caller.
  const target = new URL(draft.record.direct);
  if (!target.hash) target.hash = "#";
  return new Response(null, {
    status: 302,
    headers: { ...headers, Location: target.href },
  });
}
