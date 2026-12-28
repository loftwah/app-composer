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
  const key = JSON.stringify([
    m.project,
    m.kind,
    m.href,
    m.file,
    m.title,
    digests.get(m.file || ""),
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
