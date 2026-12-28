import { zip } from "../../lib/launch-kit/archive.mjs";
import { bodyboarding } from "./bodyboarding.mjs";
import { sha256Bytes, type CatalogueArtwork } from "./share-catalogue-asset.ts";
import type { Media } from "./share-library.ts";
import playback from "../data/share-playback.json" with { type: "json" };
import { watchMediaPaths } from "./watch-files.ts";

const site = "https://composer.loftwah.com";
const root = "/campaign/spin/";
const demo = root + "wheel-demo-20261127e.mp4";
const poster = root + "wheel-demo-poster-20261127e.webp";
const captions = root + "wheel-demo-20261127e.en.vtt";
const body = "loftwah-pro-bodyboarding";
const terms =
  "Reuse rights are unconfirmed. Ask the rights holder before reusing the work. Downloading this kit grants no licence.";
const encode = (text: string) => new TextEncoder().encode(text);
const facts: Record<string, number[]> = playback;
function item(
  path: string,
  label: string,
  sha256?: string,
  include?: string,
  dimensions = facts[path] ?? [],
) {
  const [width, height, seconds] = dimensions;
  return { label, url: site + path, width, height, seconds, sha256, include };
}
type Entry = ReturnType<typeof item>;
type Sheet = {
  slug: string;
  project: string;
  title: string;
  credit: string;
  reason: string;
  source: string;
  player: string;
  destination: string;
  entries: Entry[];
  alt?: string;
  caption?: string;
};
async function edition(sheet: Sheet) {
  const payload = { format: "maestro.release-kit/1", terms, ...sheet };
  const revision = await sha256Bytes(encode(JSON.stringify(payload)));
  const base = "/share/library/kit/" + sheet.slug + "/" + revision;
  return {
    ...payload,
    revision,
    manifest: base + ".json",
    download: base + ".zip",
    review:
      "/share/library?source=published&project=" +
      sheet.project +
      "&release=" +
      sheet.slug +
      "#release",
  };
}
export type ReleaseKit = Awaited<ReturnType<typeof edition>>;

// Join only native public records to their own listed placements. The movie
// players are links. Nothing here resolves a URL supplied by the caller.
export async function releaseKits(
  media: Media[],
  art: CatalogueArtwork[],
  digests: Map<string, string>,
  extras: Map<string, string>,
  watch = watchMediaPaths,
) {
  const kits = new Map<string, ReleaseKit>();
  const visible = (project: string, file: string) =>
    media.find(
      (m) =>
        m.project === project && m.file === file && m.category !== "Web files",
    );
  const matches = (path: string, sha: string, map = digests) =>
    map.get(path) ===
    btoa(
      String.fromCharCode(
        ...(sha.match(/../g) ?? []).map((x) => parseInt(x, 16)),
      ),
    );
  const feature = visible(body, bodyboarding.film);
  const short = visible(body, bodyboarding.short);
  const cover =
    "cf4b40bb76d0021ffd50371bddca4422e8eca39b6d34530c0225d71366859ba4";
  if (
    feature?.thumb === bodyboarding.cover &&
    short?.thumb === bodyboarding.cover &&
    bodyboarding.film === "/media-studio/watch/bodyboarding-1e557cb2.mp4" &&
    bodyboarding.short === "/media-studio/watch/bodyboarding-b0bfe0d9.mp4" &&
    watch.includes(bodyboarding.film) &&
    watch.includes(bodyboarding.short) &&
    matches(bodyboarding.cover, cover)
  ) {
    kits.set(
      body,
      await edition({
        slug: body,
        project: body,
        title: bodyboarding.name + " · " + bodyboarding.releaseName,
        reason:
          "Two cuts of the Apollo Bay ride share one article cover. Watch either with captions in the article.",
        credit:
          "Article by Dean Lofts. Separate film and cover credits are unconfirmed.",
        source: site + bodyboarding.path,
        player: site + bodyboarding.path,
        destination: bodyboarding.play,
        entries: [
          item(bodyboarding.cover, "Article cover", cover),
          item(bodyboarding.film, "Wide film"),
          item(bodyboarding.short, "Vertical short"),
        ],
      }),
    );
  }
  const film = visible("spin", demo);
  const filmHash =
    "3c4283bab2d97fef7972f367c74cf21ba76daf7fb16fd0e4f78b6bd5c7844b9f";
  const posterHash =
    "47c50f30c6d6bc0830496ce81c3cca358a89d83f12bf1a65a409cb948b5ecfd1";
  const vttHash =
    "73d30b7a061224ba4f80dc88980e99628db5052bb7d60423018dd17e93e1bb62";
  if (
    film?.captions === captions &&
    film.thumb === poster &&
    matches(demo, filmHash) &&
    matches(poster, posterHash) &&
    matches(captions, vttHash, extras)
  ) {
    await Promise.all(
      art.map(async (a) => {
        const slug = a.assetId.replace(/^composer-/, "");
        if (
          !a.credit.startsWith("Maestro · ") ||
          !/^composer-spin-arcade-[a-z-]+$/.test(a.assetId) ||
          a.hiddenFromGallery ||
          a.kitUrl !== site + root + "arcade/spin-arcade.zip" ||
          !a.original ||
          !a.caption ||
          !a.projectUrl?.startsWith("https://spin.loftwah.com/")
        )
          return;
        const path =
          root + "arcade/" + slug.slice("spin-arcade-".length) + ".jpg";
        const row = visible("spin", path);
        if (
          row?.href !== "/share/artwork/" + a.assetId ||
          a.previewUrl !== site + path ||
          a.original.url !== a.previewUrl
        )
          return;
        const formats =
          slug === "spin-arcade-wide" ? ["square", "portrait", "story"] : [];
        if (
          a.formats.length !== formats.length ||
          a.formats.some(
            (f, i) => f.url !== site + root + "arcade/" + formats[i] + ".jpg",
          )
        )
          return;
        const entries: Entry[] = [];
        for (const f of [a.original, ...a.formats]) {
          const path = f.url.slice(site.length);
          if (
            !f.url.startsWith(site + root + "arcade/") ||
            !/^\/campaign\/spin\/arcade\/[a-z-]+\.jpg$/.test(path) ||
            !f.width ||
            !f.height ||
            !f.sha256 ||
            !matches(path, f.sha256)
          )
            return;
          entries.push(
            item(path, f.label, f.sha256, path.split("/").pop(), [
              f.width,
              f.height,
            ]),
          );
        }
        kits.set(
          slug,
          await edition({
            slug,
            project: "spin",
            title: a.title,
            alt: a.alt,
            caption: a.caption,
            reason:
              "This poster opens a Spin wheel. The takeaway demo shows how to make a choice with the same app.",
            credit:
              "Artwork by Maestro. Separate demo credits are unconfirmed.",
            source: site + row.href,
            player:
              site +
              "/share/library?project=spin&kind=video&q=make+the+call&source=published",
            destination: a.projectUrl,
            entries: [
              ...entries,
              item(demo, "Takeaway demo", filmHash),
              item(poster, "Demo poster", posterHash),
              item(
                captions,
                "English captions for the demo",
                vttHash,
                "demo.en.vtt",
              ),
            ],
          }),
        );
      }),
    );
  }
  return kits;
}
export function withReleaseKits(media: Media[], kits: Map<string, ReleaseKit>) {
  const refs = new Map<string, ReleaseKit>();
  for (const kit of kits.values())
    for (const entry of kit.entries) {
      const path = entry.url.slice(site.length);
      if (
        kit.project === body ||
        kit.slug === "spin-arcade-wide" ||
        entry.include?.endsWith(".jpg")
      )
        refs.set(path, kit);
    }
  return media.map((m) => {
    const release = refs.get(m.file ?? "");
    if (release && release.project === m.project)
      return { ...m, release, kit: release.download };
    if (m.kit?.endsWith("/spin-arcade.zip")) return { ...m, kit: undefined };
    return m;
  });
}

export async function packageRelease(
  kit: ReleaseKit,
  read: (path: string) => Promise<Uint8Array>,
) {
  const files = new Map<string, Uint8Array>();
  const note = [
    kit.title,
    kit.credit,
    kit.terms,
    "",
    kit.reason,
    "Source · " + kit.source,
    "Play · " + kit.destination,
    "Watch with captions · " + kit.player,
    "",
    ...kit.entries.map(
      (e) => (e.include ?? "Link only") + " · " + e.label + " · " + e.url,
    ),
    "",
    "Check the current edition · " + site + kit.review,
  ];
  files.set("readme.txt", encode(note.join("\n") + "\n"));
  files.set("manifest.json", encode(JSON.stringify(kit, null, 2)));
  if (kit.caption) files.set("post.txt", encode(kit.caption + "\n"));
  if (kit.alt) files.set("alt.txt", encode(kit.alt + "\n"));
  for (const entry of kit.entries)
    if (entry.include) {
      const bytes = await read(entry.url.slice(site.length));
      if ((await sha256Bytes(bytes)) !== entry.sha256)
        throw Error("Changed file");
      files.set(entry.include, bytes);
    }
  return zip(files);
}
