import { releaseCompanions } from "./share-release-companions.ts";
import {
  artworkFiles,
  shareCollectionName,
  type CatalogueArtwork,
} from "./share-catalogue-asset.ts";
import { workshop } from "./creator-hub-films.ts";
import { webFile, type Media } from "./share-library.ts";

export interface ReleaseIndex {
  revision: string;
  digests: string[];
  extras: [string, string][];
}
type Use = {
  id: string;
  project: string;
  role: string;
  title: string;
  href: string;
  credit: string;
  description: string;
  hidden: boolean;
  expected?: string;
  version?: string;
};
export interface CoverageRow {
  project: string;
  path: string;
  sha: string;
  uses: Use[];
  state: "missing" | "changed" | "withdrawn" | "listed" | "unlisted" | "remote";
  duplicates: string[];
}
const localPath = (value: string | null | undefined) => {
  if (!value) return;
  const url = URL.parse(value, "https://composer.loftwah.com");
  if (
    url?.origin === "https://composer.loftwah.com" &&
    !url.pathname.startsWith("//")
  )
    return url.pathname;
};
const hex = (base64: string) =>
  Array.from(atob(base64), (c) =>
    c.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");

export function releaseCoverage(
  paths: string[],
  index: ReleaseIndex,
  remote: string[],
  art: CatalogueArtwork[],
  media: Media[],
  placements: (Use & { path: string })[] = [],
) {
  const uses = new Map<string, Use[]>();
  function include(url: string | null | undefined, use: Use) {
    const path = localPath(url);
    if (!path) return;
    const list = uses.get(path) ?? [];
    if (!list.some((u) => u.id === use.id && u.project === use.project))
      list.push(use);
    uses.set(path, list);
  }
  for (const { path, ...placement } of placements) include(path, placement);
  for (const a of art) {
    const base = {
      id: a.assetId,
      project: shareCollectionName(a.assetId) ?? a.project,
      title: a.title,
      href: "/share/artwork/" + a.assetId,
      credit: a.credit,
      description: a.description,
      hidden: !!a.hiddenFromGallery,
    };
    for (const f of artworkFiles(a))
      include(f.url, {
        ...base,
        role: f.label,
        expected: f.sha256,
        version: f.version,
      });
    include(a.previewUrl, { ...base, role: "Preview" });
    include(a.thumbnailUrl, { ...base, role: "Thumbnail" });
    include(a.kitUrl, { ...base, role: "Package" });
  }
  for (const m of media) {
    if (m.href.startsWith("/share/artwork/")) continue;
    const family = releaseCompanions(m);
    const base = {
      version: family.version,
      project: m.project,
      id: m.href,
      title: m.title,
      href: m.href,
      credit: m.credit || family.credit || "",
      description: m.detail,
      hidden: false,
    };
    if (m.cut) {
      const entry = { ...base, version: workshop.revision };
      include(m.file, {
        ...entry,
        role: m.cut.name + " film",
        expected: m.cut.sha256,
      });
      include(m.thumb, {
        ...entry,
        role: m.cut.name + " poster",
        expected: m.cut.posterSha,
      });
      include(m.transcript, {
        ...entry,
        title: "Creator Hub workshop",
        role: "Transcript",
        expected: workshop.transcriptSha,
      });
      continue;
    }
    for (const [path, role, expected] of family.files ?? [])
      include(path, { ...base, role, expected });
    include(m.file, {
      ...base,
      expected: family.expected,
      role: family.role ?? (m.social ? "Social export" : "Master"),
    });
    include(m.thumb, { ...base, role: "Poster" });
    include(m.captions, { ...base, role: "Captions" });
  }
  const hashes = new Map(
    paths.map((path, i) => [path, index.digests[i]!] as const),
  );
  for (const [path, digest] of index.extras) hashes.set(path, digest);
  const bucket = new Set(remote);
  const groups = new Map<string, string[]>();
  const rows: CoverageRow[] = [];
  for (const path of new Set([...hashes.keys(), ...bucket, ...uses.keys()])) {
    const digest = hashes.get(path);
    const sha = digest ? hex(digest) : "";
    const entries = uses.get(path) ?? [];
    const projects = entries.length
      ? new Set(entries.map((e) => e.project))
      : [webFile(path).project];
    for (const project of projects) {
      const links = entries.filter((e) => e.project === project);
      const active = links.filter((e) => !e.hidden);
      const state =
        links.length && !active.length
          ? "withdrawn"
          : !digest
            ? bucket.has(path)
              ? "remote"
              : "missing"
            : active.some((e) => e.expected && e.expected !== sha)
              ? "changed"
              : active.length
                ? "listed"
                : "unlisted";
      const row: CoverageRow = {
        project,
        path,
        sha,
        uses: links,
        state,
        duplicates: [],
      };
      rows.push(row);
      if (sha && state !== "withdrawn") {
        const key = project + "\0" + sha;
        const group = groups.get(key) ?? [];
        group.push(path);
        groups.set(key, group);
        row.duplicates = group;
      }
    }
  }
  return rows;
}
