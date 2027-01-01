import { publishedMedia } from "./share-library.ts";
import { verifiedWorkshopCut } from "./creator-hub-films.ts";
import { releaseEvidence } from "./share-file-evidence.ts";

// The library and recipients must agree about visible files and poster identity.
// Private web files and annotation drafts never participate.
export function publishedSelection(
  artwork: Parameters<typeof publishedMedia>[0],
  edits: Parameters<typeof publishedMedia>[1],
  digests: Map<string, string>,
  attached: Map<string, string>,
) {
  const visible = publishedMedia(artwork, edits).filter(
    m => !m.cut || verifiedWorkshopCut(m, digests, attached),
  );
  return releaseEvidence(visible, digests);
}
