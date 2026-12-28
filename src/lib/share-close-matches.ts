import type { Media } from "./share-library.ts";
import type { CaptionCue } from "./share-captions.ts";

// Keep a conservative boundary around short, ordinary descriptions. Never
// use a weaker match to interpret a URL, a negative constraint or a selector.
const common = new Set(
  "and for the that with from into some this these those about where your their near beside".split(
    " ",
  ),
);
const tokens = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const termsFor = (text: string) => [...new Set(tokens(text))];

export function closeMatches(
  candidates: Media[],
  query: string,
  where: string,
  eligible: (item: Media) => boolean,
  captions?: ReadonlyMap<string, CaptionCue[]>,
): Media[] {
  if (
    !/^[\p{L}\p{N}][\p{L}\p{N} ’'-]{2,119}$/u.test(query) ||
    /(?:^|\s)-|\b(?:not|except|avoid|without|exclude|never|no|or|nor|don['’]?t)\b/i.test(
      query,
    )
  )
    return [];
  const terms = termsFor(query);
  const core = terms.filter((word) => word.length >= 3 && !common.has(word));
  if (core.length < 2 || terms.length > 12) return [];
  const required = Math.max(2, Math.ceil((core.length * 2) / 3));
  const results: { score: number; item: Media }[] = [];
  for (const item of candidates) {
    if (item.category === "Web files" || !eligible(item)) continue;
    let best: { score: number; item: Media } | undefined;
    function consider(
      basis: "metadata" | "captions" | "lettering",
      text: string,
      name?: string,
      cue?: CaptionCue,
    ) {
      const normal = text.toLowerCase().replace(/[’']/g, "");
      // Cheap prefilter only. Final evidence must match whole words in one field.
      let count = 0;
      for (const term of core) if (normal.includes(term)) count++;
      if (count < required) return;
      const present = new Set(tokens(text));
      const content = core.filter((word) => present.has(word));
      if (content.length < required) return;
      const matched = terms.filter((word) => present.has(word));
      const missing = terms.filter((word) => !present.has(word));
      if (!missing.length) return;
      const score = content.length * 16 + matched.length;
      if (best && score <= best.score) return;
      best = {
        score,
        item: {
          ...item,
          match: { basis, text, fields: name ? [name] : undefined },
          overlap: { matched, missing },
          cue,
        },
      };
    }
    if (!where || where === "metadata") {
      consider("metadata", item.title, "Title");
      consider("metadata", item.detail, "Description");
      if (item.alt) consider("metadata", item.alt, "Alt text");
    }
    if ((!where || where === "lettering") && item.lettering)
      consider("lettering", item.lettering);
    if (
      (!where || where === "captions") &&
      item.kind === "video" &&
      item.captions &&
      item.file
    ) {
      for (const cue of captions?.get(item.captions) ?? [])
        consider("captions", cue.text, undefined, cue);
    }
    if (best) results.push(best);
  }
  const seen = new Set<string>();
  const top: Media[] = [];
  for (const { item } of results.sort((a, b) => b.score - a.score)) {
    const id = item.file ?? item.href;
    if (seen.has(id)) continue;
    seen.add(id);
    top.push(item);
    if (top.length === 3) break;
  }
  return top;
}
