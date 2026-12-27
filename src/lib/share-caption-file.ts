import { z } from "zod";
import { SHARE_CAPTION_LOCAL_CHARACTERS, type CatalogueResolvedAsset } from "./share-calendar.ts";

export const captionFileLimit = 16_384;

function captionFile(workspace: string, asset: CatalogueResolvedAsset) {
  return z.strictObject({
    format: z.literal("composer-private-caption-v1"),
    workspace: z.literal(workspace),
    artwork: z.literal(asset.assetId),
    revision: z.literal(asset.assetRevision),
    sha256: z.literal(asset.bytesSha256),
    caption: z.string().max(SHARE_CAPTION_LOCAL_CHARACTERS).refine((value) => Boolean(value.trim())),
  });
}

export function saveCaptionText(workspace: string, asset: CatalogueResolvedAsset, caption: string) {
  const text = JSON.stringify(captionFile(workspace, asset).parse({
    format: "composer-private-caption-v1", workspace, artwork: asset.assetId,
    revision: asset.assetRevision, sha256: asset.bytesSha256, caption,
  }), null, 2);
  if (new TextEncoder().encode(text).length > captionFileLimit) throw new Error("Caption file too large");
  return text;
}

export function loadCaptionText(workspace: string, asset: CatalogueResolvedAsset, text: string) {
  if (new TextEncoder().encode(text).length > captionFileLimit) throw new Error("Caption file too large");
  return captionFile(workspace, asset).parse(JSON.parse(text)).caption;
}
