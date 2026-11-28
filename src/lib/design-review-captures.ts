const sources = import.meta.glob("../data/decision-art/capture/*.webp", {
  eager: true,
  import: "default",
  query: "?inline",
}) as Record<string, string>;

export function designReviewCapture(digest: string) {
  if (!/^[a-f0-9]{64}$/.test(digest)) return undefined;
  return sources[`../data/decision-art/capture/${digest}.webp`];
}
