import { spinTemplate } from "./spin-display.mjs";
import type { CatalogueArtwork } from "./share-catalogue-asset.ts";

export const boardLimit = 4;

export function boardPath(ids: string[]) {
  return "/share?" + new URLSearchParams({ board: ids.join(",") });
}

export function publicBoard(catalogue: CatalogueArtwork[], ids: string[]) {
  if (
    !ids.length ||
    ids.length > boardLimit ||
    new Set(ids).size !== ids.length
  )
    return null;
  const visible = new Map(
    catalogue
      .filter((item) => !item.hiddenFromGallery)
      .map((item) => [item.assetId, item]),
  );
  const pieces = ids.flatMap((id) => {
    const item = visible.get(id);
    if (!item) return [];
    return [
      {
        id,
        title: item.title,
        image: item.thumbnailUrl,
        alt: item.alt,
        caption: item.project,
      },
    ];
  });
  return pieces.length === ids.length ? pieces : null;
}

export function boardEntries(pieces: { title: string }[]) {
  return pieces.map((piece, i) => {
    const title = piece.title
      .replace(/[\s\u202a-\u202e\u2066-\u2069]+/gu, " ")
      .trim();
    const short =
      title.length > 53
        ? title.slice(0, 52).replace(/[\ud800-\udbff]$/, "") + "…"
        : title;
    return i + 1 + ". " + short;
  });
}
export function boardDraw(
  pieces: { id: string; title: string }[],
  slots = false,
) {
  const entries = boardEntries(pieces);
  const url = new URL(
    spinTemplate(
      { question: "Which artwork should we pick?", entries, bestOf: 1 },
      slots,
    ),
  );
  url.searchParams.set("board", pieces.map((piece) => piece.id).join(","));
  return url.href;
}
