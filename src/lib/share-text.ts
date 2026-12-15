export const BLUESKY_TEXT_GRAPHEMES = 300;
export const BLUESKY_TEXT_BYTES = 3000;

export interface BlueskyUsage {
  count: number;
  limit: number;
  unit: "graphemes";
  bytes: number;
  byteLimit: number;
  withinLimit: boolean;
}

export function portfolioBlueskyText(
  caption: string,
  asset: { credit: string; projectUrl: string },
): string {
  return `${caption.trim()}\n\nArtwork by ${asset.credit}\n${asset.projectUrl}`;
}

export function graphemeCount(value: string): number {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [
      ...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(value),
    ].length;
  }
  return Array.from(value).length;
}

export function blueskyUsage(value: string): BlueskyUsage {
  const count = graphemeCount(value);
  const bytes = new TextEncoder().encode(value).length;
  return {
    count,
    limit: BLUESKY_TEXT_GRAPHEMES,
    unit: "graphemes",
    bytes,
    byteLimit: BLUESKY_TEXT_BYTES,
    withinLimit: count <= BLUESKY_TEXT_GRAPHEMES && bytes <= BLUESKY_TEXT_BYTES,
  };
}

export function campaignFile(title: string, text: string, alt: string, source: string) {
  return [
    title, "Draft", text, "Image alt text", alt, "Artwork source", source,
    "Review the artwork source and confirm reuse rights before sharing.",
  ].join("\n\n") + "\n";
}
