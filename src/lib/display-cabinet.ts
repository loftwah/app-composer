import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import install from "../../config/display-cabinet.json" with { type: "json" };
import { nativeShareArtwork } from "./share-catalogue-asset.ts";
import { loadStudioShowcase, studioPublicationOrigin } from "./share-films.ts";

export const cabinet = install;
export const manager = "/_emdash/admin/plugins/composer-stacks/cabinet";
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const fields = z.strictObject({
  source: key,
  caption: z.string().trim().min(8).max(260),
  position: z.number().int().min(1).max(99),
  featured: z.boolean(),
  action: z.enum(["art", "project", "film"]),
});
const placement = fields.extend({ version: z.string().min(1).max(200) });
const record = z.strictObject({
  source: key,
  live: placement.nullable(),
  draft: placement.nullable(),
});
const records = z.array(record).max(60);
export type Placement = z.infer<typeof placement>;
export type CabinetRecord = z.infer<typeof record>;
export type Work = {
  source: string;
  version: string;
  title: string;
  image: string;
  alt: string;
  href: string;
  project: string | null;
  kind: "film" | "art";
};
export const change = z.strictObject({
  actor: z.string().min(1).max(128),
  revision: z.number().int().nonnegative(),
  source: key,
  operation: z.enum(["draft", "publish", "hide", "discard"]),
  placement: placement.optional(),
});
export const order = (a: Placement, b: Placement) =>
  Number(b.featured) - Number(a.featured) ||
  a.position - b.position ||
  a.source.localeCompare(b.source);
const studioRead = "https://composer-media-studio.loftwah.workers.dev";
export const poster = (slug: string) =>
  studioRead + "/p/" + slug + "/poster-preview";

// The showcase can contain unlisted pages. Require both records on each read.
async function listedFilms() {
  const signal = AbortSignal.timeout(2500);
  const [films, res] = await Promise.all([
    loadStudioShowcase(),
    fetch(studioRead + "/sitemap.xml", {
      redirect: "manual",
      cache: "no-store",
      signal,
    }),
  ]);
  if (!films || res.status !== 200 || !res.body) {
    await res.body?.cancel();
    throw Error();
  }
  const reader = res.body.getReader();
  let xml = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    xml += decoder.decode(value, { stream: true });
    if (xml.length > 512000) {
      await reader.cancel();
      throw Error();
    }
  }
  if (!xml.includes("</urlset>")) throw Error();
  return films.filter((f) =>
    xml.includes("<loc>" + studioPublicationOrigin + "/p/" + f.slug + "</loc>"),
  );
}
export async function cabinetSources() {
  const works = new Map<string, Work>();
  const art = nativeShareArtwork();
  for (const { id, digest } of cabinet.artwork) {
    const a = art.find((w) => w.assetId === id);
    if (
      !a ||
      a.hiddenFromGallery ||
      !a.original?.sha256 ||
      a.original.sha256 !== digest
    )
      continue;
    const image = new URL(a.thumbnailUrl);
    if (
      image.origin !== cabinet.artworkOrigin ||
      !/^\/campaign\/[a-zA-Z0-9_/.-]+\.webp$/.test(image.pathname)
    )
      continue;
    works.set(id, {
      source: id,
      version: digest,
      kind: "art",
      title: a.title,
      image: image.pathname,
      alt: a.alt,
      href: "/share/artwork/" + id,
      project: a.projectUrl,
    });
  }
  let delayed = false;
  if (cabinet.studio)
    try {
      const listed = await listedFilms();
      await Promise.all(
        cabinet.films.slice(0, 6).map(async (f) => {
          if (
            !listed.some(
              (item) => item.slug === f.slug && item.title === f.title,
            )
          )
            return;
          const source = "studio-" + f.slug;
          try {
            const head = async (path: string) =>
              fetch(path, {
                method: "HEAD",
                cache: "no-store",
                redirect: "manual",
                signal: AbortSignal.timeout(2500),
              });
            const [movie, cover] = await Promise.all([
              head(studioRead + "/p/" + f.slug + "/media"),
              head(poster(f.slug)),
            ]);
            if (
              movie.status !== 200 ||
              cover.status !== 200 ||
              movie.headers.get("etag") !== '"' + f.media + '"' ||
              cover.headers.get("etag") !== '"' + f.poster + '"' ||
              cover.headers.get("Content-Type") !== "image/webp" ||
              Number(cover.headers.get("Content-Length")) > 512000
            )
              return;
            works.set(source, {
              source,
              version: f.media + "-" + f.poster,
              kind: "film",
              title: f.title,
              image: "/api/display-cabinet/poster/" + f.slug,
              alt: f.title + " poster",
              href: studioPublicationOrigin + "/p/" + f.slug,
              project: null,
            });
          } catch {
            delayed = true;
          }
        }),
      );
    } catch {
      delayed = true;
    }
  return { works, delayed };
}
export const eligible = (p: Placement, w?: Work) =>
  !!w &&
  p.source === w.source &&
  p.version === w.version &&
  (p.action === "film"
    ? w.kind === "film"
    : w.kind === "art" && (p.action !== "project" || !!w.project));
export function projectCabinet(
  rows: CabinetRecord[],
  works: Map<string, Work>,
) {
  return rows
    .flatMap(({ live, source }) => {
      const work = works.get(source);
      if (!live || !work || !eligible(live, work)) return [];
      const { version, ...item } = work;
      return [{ ...item, ...live }];
    })
    .sort(order);
}

export async function cabinetState(db: D1Database) {
  const stored = await db
    .prepare(
      "SELECT revision,placements FROM composer_display_cabinet WHERE installation=?",
    )
    .bind(cabinet.installation)
    .first<{ revision: number; placements: string }>();
  const rows = records.parse(
    stored
      ? JSON.parse(stored.placements)
      : cabinet.initial.map((p) => ({
          source: p.source,
          draft: null,
          live: p,
        })),
  );
  return { revision: stored?.revision ?? 0, rows };
}

export async function publicCabinet(db?: D1Database) {
  if (!cabinet.enabled || !db) return null;
  try {
    const [{ works, delayed }, { rows }] = await Promise.all([
      cabinetSources(),
      cabinetState(db),
    ]);
    return {
      name: cabinet.name,
      path: cabinet.path,
      delayed,
      items: projectCabinet(rows, works),
    };
  } catch {
    return null;
  }
}

export function updatePlacement(
  rows: CabinetRecord[],
  works: Map<string, Work>,
  input: z.infer<typeof change>,
) {
  const { source, operation, placement: p } = input;
  const row = rows.find((x) => x.source === source) ?? {
    source,
    live: null,
    draft: null,
  };
  const work = works.get(source);
  if (operation === "draft" && p && p.source === source && eligible(p, work))
    row.draft = p;
  else if (
    operation === "publish" &&
    row.draft &&
    eligible(row.draft, work) &&
    JSON.stringify(p) === JSON.stringify(row.draft)
  ) {
    row.live = row.draft;
    row.draft = null;
  } else if (operation === "hide" && row.live && !p) {
    row.draft ??= row.live;
    row.live = null;
  } else if (operation === "discard" && row.draft && !p) row.draft = null;
  else throw Error("Refresh the source or draft.");
  return records.parse([
    ...rows.filter((r) => r.source !== source),
    ...(row.live || row.draft ? [row] : []),
  ]);
}
