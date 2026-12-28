import paths, { coverage } from "virtual:share-web-files";
import gallery from "./spin-share-20261127.json" with { type: "json" };
import { archiveCurrent, archivePath, archiveHash } from "./spin-archive.mjs";
const extras = new Map(coverage.extras);
const digests = new Map(paths.map((p, i) => [p, coverage.digests[i]]));
const matches = (actual: string | undefined, hex: string) =>
  actual ===
  btoa(
    String.fromCharCode(
      ...(hex.match(/../g) ?? []).map((h) => parseInt(h, 16)),
    ),
  );
export const currentPosters = gallery.filter(
  (a) =>
    a.visibility === "public" &&
    !("hiddenFromGallery" in a && a.hiddenFromGallery) &&
    [a.original, ...(a.formats ?? [])].every(
      (f) =>
        f &&
        f.sha256 &&
        matches(digests.get(new URL(f.url).pathname), f.sha256),
    ),
);
export const archiveAvailable = () =>
  archiveCurrent(currentPosters).then(
    (current) => current && matches(extras.get(archivePath), archiveHash),
  );
export const showKit = async (url: string) =>
  !url.endsWith(archivePath) || (await archiveAvailable());
