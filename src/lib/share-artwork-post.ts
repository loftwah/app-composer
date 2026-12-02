import { blueskyUsage, portfolioBlueskyText } from "./share-approval.ts";
import type { CatalogueArtwork } from "./share-catalogue-asset.ts";

export function artworkPostText(
  artwork: Pick<CatalogueArtwork, "title" | "description" | "caption" | "credit" | "sourceUrl">,
  canonical: string,
): string {
  return [
    artwork.title,
    artwork.caption || artwork.description,
    artwork.credit,
    artwork.sourceUrl,
    canonical,
  ]
    .filter((value): value is string => Boolean(value))
    .join("\n\n");
}

export function artworkBlueskyDraft(
  artwork: Pick<CatalogueArtwork, "caption" | "description" | "credit" | "projectUrl" | "sourceUrl">,
) {
  const caption = artwork.caption || artwork.description;
  if (!caption?.trim() || !artwork.projectUrl || !artwork.sourceUrl) return null;
  const text = portfolioBlueskyText(caption, {
    credit: artwork.credit,
    projectUrl: artwork.projectUrl,
  });
  const usage = blueskyUsage(text);
  return usage.withinLimit ? { text, count: usage.count, limit: usage.limit } : null;
}

export function artworkPostBrief(
  artwork: Pick<CatalogueArtwork, "assetId" | "title" | "description" | "caption" | "credit" | "sourceUrl" | "alt">,
  canonicalUrl: string,
  downloadUrl: string,
  revision: string,
) {
  return {
    schema: "app-composer/public-artwork-post",
    version: 1,
    status: "draft",
    caption: artworkPostText(artwork, canonicalUrl),
    artwork: {
      id: artwork.assetId,
      revision,
      title: artwork.title,
      canonicalUrl,
      downloadUrl,
      alt: artwork.alt,
      credit: artwork.credit,
      sourceUrl: artwork.sourceUrl ?? null,
      reuse: "unconfirmed",
    },
  } as const;
}
