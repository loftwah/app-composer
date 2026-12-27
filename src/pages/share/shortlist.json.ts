import type { APIRoute } from "astro";
import { boardLimit } from "../../lib/artwork-board";
import {
  artworkRevision,
  publicShareArtwork,
} from "../../lib/share-catalogue-asset.ts";
import { publicPageCanonical } from "../../lib/public-pages.mjs";

// Re-read only public catalogue records. Never accept a browser-provided
// image URL, credit, title or revision as provenance for an export.
export const GET: APIRoute = async ({ url }) => {
  const ids = url.searchParams.get("board")?.split(",") ?? [];
  const reply = (data: unknown, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  if (
    url.searchParams.size !== 1 ||
    !ids.length ||
    ids.length > boardLimit ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !/^[a-z0-9][a-z0-9-]{0,127}$/.test(id))
  )
    return reply(null, 400);
  const items = await Promise.all(
    ids.map(async (id) => {
      const result = await publicShareArtwork(id);
      if (result.status !== 200 || result.artwork.hiddenFromGallery)
        return null;
      const { title, credit, alt, sourceUrl } = result.artwork;
      return {
        id,
        title,
        credit,
        alt,
        sourceUrl,
        canonical: publicPageCanonical("/share/artwork/" + id).href,
        revision: await artworkRevision(result.artwork),
      };
    }),
  );
  return items.includes(null) ? reply(null, 503) : reply(items);
};
