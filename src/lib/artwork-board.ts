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
