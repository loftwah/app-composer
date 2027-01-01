import type { Media } from "./share-library.ts";
import { shelfLimit } from "./shortlist-library.ts";

export type Choice = { id: string; tags: string[]; draft?: string };
// 24 drafts of 220 UTF-16 units plus tags, including JSON escapes.
export const listLimit = 65536;
export const draftLimit = 220;
export function selection(raw: string): Choice[] {
  const bad = () =>
    Error("Choose a Maestro media selection with up to 24 items.");
  if (raw.length > listLimit) throw bad();
  const value = JSON.parse(raw);
  if (
    value?.format !== "maestro.media-selection/1" ||
    !Array.isArray(value.items) ||
    value.items.length > shelfLimit
  )
    throw bad();
  const ids = new Set();
  return value.items.map((item: Choice) => {
    if (
      typeof item?.id !== "string" ||
      !/^[a-f0-9]{64}$/.test(item.id) ||
      ids.has(item.id) ||
      (item.draft !== undefined &&
        (typeof item.draft !== "string" || item.draft.length > draftLimit)) ||
      !Array.isArray(item.tags) ||
      item.tags.length > 12 ||
      new Set(item.tags).size !== item.tags.length ||
      item.tags.some((t) => typeof t !== "string" || !tagPattern.test(t))
    )
      throw bad();
    ids.add(item.id);
    return {
      id: item.id,
      tags: [...item.tags],
      ...(item.draft ? { draft: item.draft } : {}),
    };
  });
}
export const tagPattern = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u;
export function pack(items: Choice[]) {
  return JSON.stringify({ format: "maestro.media-selection/1", items });
}

// Keys identify references in the current public catalogue. Local replacements
// also change identity when the same URL starts serving different bytes.
export async function choiceId(m: Media, digests: Map<string, string>) {
  // Only use evidence attached by the public catalogue, never an imported list.
  // Keep existing web manifest keys stable when more metadata becomes available.
  const revision = digests.get(m.file || "") ??
    (m.sha256 || m.catalogueVersion ? [m.sha256, m.catalogueVersion] : undefined);
  const key = JSON.stringify([
    m.project,
    m.kind,
    m.href,
    m.file,
    m.title,
    revision,
  ]);
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

export function publicChoices(published: Media[]) {
  const choices = published.filter((m) => m.category !== "Web files");
  for (const m of published)
    if (m.kind === "video" && m.thumb && m.category !== "Web files")
      choices.push({
        project: m.project, category: m.category, tags: m.tags,
        detail: m.detail, href: m.href, thumb: m.thumb,
        ...m.posterEvidence,
        title: m.title + " · Poster",
        kind: "image",
        poster: true,
        file: m.thumb,
      });
  return choices;
}

// Links carry ordered public references only. Never serialize local notes or tags.
export function picksPath(items: Pick<Choice, "id">[]) {
  return "/share/picks/" + items.map(({ id }) => id.slice(0, 16)).join("-");
}

export async function resolvePicks(key: string, published: Media[], digests: Map<string,string>) {
  const ids = key.split("-");
  if (ids.length > shelfLimit || ids.some(id => !/^[a-f0-9]{16}$/.test(id)) ||
      new Set(ids).size !== ids.length) return [];
  const index = new Map<string, Media | null>();
  await Promise.all(publicChoices(published).map(async item => {
    const id = (await choiceId(item, digests)).slice(0,16);
    index.set(id, index.has(id) ? null : item);
  }));
  if (ids.some(id => !index.get(id))) return [];
  return ids.map(id => index.get(id)!);
}
