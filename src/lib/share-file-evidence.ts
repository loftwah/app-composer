import type { Media } from "./share-library.ts";
import { releaseCompanions } from "./share-release-companions.ts";
import measured from "../data/share-image-facts.json" with { type: "json" };
import reviewed from "../data/share-lettering.json" with { type: "json" };
import splice from "../data/broadcast-kit-edit-splice.json" with { type: "json" };

export type ImageEvidence = {
  width: number;
  height: number;
  transparency: "transparent" | "opaque";
  lettering?: string;
  sha256: string;
};
const pixels: Record<string, number[]> = measured;
const lettering: Record<
  string,
  { project: string; path: string; href: string; text: string }
> = reviewed;
// Current manifest hashes must also match the actual decoded versions.
// A future master replacement needs a fresh alpha check.
const checkedMasters = new Set([
  "4e88d4c7259d08d6f3b51e74803a827d93e551ff39fa2df95b84f113a67e837f",
  "153ac2a4f3c1bbfae8d49c78e5132125375b3a77d200a83050b5271b47b71dfd",
]);
function hex(digest: string) {
  return Array.from(atob(digest), (c) =>
    c.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");
}

// Start with the current, public, listed catalogue. Never enumerate a past
// review as a result. Owner Web files are combined only after this step.
export function releaseEvidence(
  media: Media[],
  digests: ReadonlyMap<string, string>,
) {
  function image(m: Media, path?: string): ImageEvidence | undefined {
    const digest = path && digests.get(path);
    if (!digest || !Object.hasOwn(pixels, digest)) return;
    const [width, height, minAlpha] = pixels[digest];
    const review = lettering[digest];
    return {
      width,
      height,
      transparency: minAlpha === 255 ? "opaque" : "transparent",
      sha256: hex(digest),
      ...(review &&
      review.path === path &&
      review.href === m.href &&
      review.project === m.project
        ? { lettering: review.text }
        : {}),
    };
  }
  return media.map((m): Media => {
    if (m.category === "Web files") return m;
    if (m.kind === "image") {
      const facts = image(m, m.file);
      return facts ? { ...m, ...facts } : m;
    }
    const item = {
      ...m,
      posterEvidence: m.kind === "video" ? image(m, m.thumb) : undefined,
    };
    if (!m.recipe) return item;
    const digest = m.file && digests.get(m.file);
    const source = releaseCompanions(m);
    if (!digest || !source.expected || hex(digest) !== source.expected) {
      return {
        ...item,
        recipe: undefined,
        sourceLicence: undefined,
        sourceManifest: undefined,
      };
    }
    item.sha256 = source.expected;
    if (m.kind === "audio") {
      // The packaging script copies finished WAVs. Point to the pinned
      // editable renderer that actually mixes the four cues instead.
      if (source.version === "b3476b1892462bfa07d690c824b6b002a054cd72") {
        item.editable =
          "https://github.com/loftwah/app-composer/blob/" +
          source.version +
          "/examples/build-desk/broadcast/render-carts.py";
      }
      item.recipe = item.editable;
    } else if (m.file === splice.preview.path) {
      // Only these two exact VP9 masters were decoded and checked for alpha.
      const masters = splice.masters.filter((master) => {
        const bytes = digests.get(master.path);
        return (
          bytes &&
          hex(bytes) === master.sha256 &&
          checkedMasters.has(master.sha256) &&
          source.files?.some(([file]) => file === master.path)
        );
      });
      if (masters.length) {
        item.alphaMasters = masters;
        item.editable = m.recipe;
      }
    }
    return item;
  });
}
