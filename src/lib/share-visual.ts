import table from "../data/share-visual.json" with { type: "json" };
import { choiceId, publicChoices } from "./media-selection.ts";
import type { Media } from "./share-library.ts";

type Signature = number[][];
type Mode = "both" | "colour" | "light";
const signatures: Record<string, Signature> = table;
const families = [
  "red",
  "orange",
  "yellow",
  "lime",
  "green",
  "mint",
  "cyan",
  "azure",
  "blue",
  "violet",
  "magenta",
  "rose",
  "grey",
];
const greys = ["charcoal", "grey", "white"];
const swatches = [
  "#df3434",
  "#fb8b24",
  "#eacb20",
  "#92d327",
  "#1ab653",
  "#17bf8e",
  "#10c3d4",
  "#1c8eee",
  "#4444ef",
  "#923afb",
  "#da29d5",
  "#ec217e",
  "#a5a5a5",
];
export function visualLink(id: string | null, m: Media) {
  if (
    !id ||
    m.kind !== "image" ||
    m.category === "Web files" ||
    !m.sha256 ||
    !Object.hasOwn(table, id)
  )
    return;
  const path = "/share/library/visual/" + id;
  return { href: path, json: path + "?format=json" };
}
function palette([bins]: Signature) {
  return families
    .flatMap((name, i) => {
      const values = bins.slice(i * 3, i * 3 + 3);
      if (i === 12)
        return values.map((x, tone) => ({
          name: greys[tone],
          swatch: ["#242333", "#888888", "#eeeeee"][tone],
          percent: Math.round(x / 10),
        }));
      return [
        {
          name,
          swatch: swatches[i],
          percent: Math.round(values.reduce((a, b) => a + b, 0) / 10),
        },
      ];
    })
    .filter((f) => f.percent > 0)
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 3);
}
// Quantised histogram intersection and mean absolute greyscale difference.
// No text, tags, popularity or model outputs influence either distance.
export function measure([a, left]: Signature, [b, right]: Signature, by: Mode) {
  const overlap = a.reduce((sum, x, i) => sum + Math.min(x, b[i]), 0);
  const colour =
    1 -
    (2 * overlap) /
      (a.reduce((x, y) => x + y, 0) + b.reduce((x, y) => x + y, 0));
  const delta = left.map((x, i) => right[i] - x);
  const light =
    delta.reduce((sum, x) => sum + Math.abs(x), 0) / (255 * delta.length);
  const distance =
    by === "light" ? light : by === "colour" ? colour : 0.5 * colour + light;
  const i = delta.reduce(
    (best, d, i) => (Math.abs(d) > Math.abs(delta[best]) ? i : best),
    0,
  );
  const area =
    ["top", "middle", "bottom"][Math.floor(i / 12)] +
    " " +
    ["left", "centre", "right"][Math.floor((i % 6) / 2)];
  const difference =
    delta[i] === 0
      ? "All 36 tiles have the same average brightness."
      : "The largest light change is in the " +
        area +
        ". The match is " +
        Math.abs(delta[i]) +
        " steps " +
        (delta[i] > 0 ? "lighter" : "darker") +
        " there on a 0–255 scale.";
  return {
    distance,
    colourOverlap: Math.round(100 * (1 - colour)),
    meanLightDifference: Math.round(255 * light),
    difference,
  };
}
export async function visualComparison(
  media: Media[],
  digests: Map<string, string>,
  id: string,
  params: URLSearchParams,
) {
  const mode = params.get("by") ?? "both";
  const scope = params.get("scope") ?? "all";
  const selected = params.get("with");
  if (
    !/^[0-9a-f]{64}$/.test(id) ||
    !(mode === "both" || mode === "light" || mode === "colour") ||
    !(scope === "all" || scope === "project") ||
    ["with", "by", "scope"].some((k) => params.getAll(k).length > 1)
  )
    return null;
  // The table contains no names or URLs. A historical vector is never a result.
  // Recompute identity against today's public catalogue and tracked file hashes.
  const candidates = await Promise.all(
    publicChoices(media)
      .filter(
        (m) => m.kind === "image" && m.file && m.sha256 && digests.has(m.file),
      )
      .map(async (m) => {
        const id = await choiceId(m, digests);
        const visual = visualLink(id, m);
        if (!visual) return;
        return {
          id,
          visual,
          file: m.file!,
          title: m.title,
          description: m.detail,
          alt: m.alt || m.detail,
          href: m.href,
          project: m.project,
          width: m.width,
          height: m.height,
          sha256: m.sha256!,
          palette: palette(signatures[id]),
          kit: m.release?.review,
          feedback:
            !m.poster && m.href.startsWith("/share/artwork/")
              ? m.href + "#artwork-feedback"
              : undefined,
          lettering: m.lettering,
          poster: !!m.poster,
        };
      }),
  );
  const original = candidates.find((m) => m?.id === id);
  if (!original) return null;
  const seen = new Set([original.sha256]);
  const compared = candidates
    .flatMap((m) => {
      if (
        !m ||
        seen.has(m.sha256) ||
        (scope === "project" && m.project !== original.project)
      )
        return [];
      seen.add(m.sha256);
      return [{ ...m, ...measure(signatures[id], signatures[m.id], mode) }];
    })
    .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
  const link = (by = mode, range = scope, withId?: string) =>
    original.visual.href +
    "?" +
    new URLSearchParams({
      by,
      scope: range,
      ...(withId ? { with: withId } : {}),
    });
  const items = compared
    .slice(0, 6)
    .map(({ distance, ...m }) => ({ ...m, compare: link(mode, scope, m.id) }));
  const current =
    selected === null ? items[0] : items.find((m) => m.id === selected);
  if (selected !== null && !current) return null;
  return {
    mode,
    scope,
    original,
    count: compared.length,
    items,
    selected: current?.id ?? null,
    method: {
      colour:
        "Ranked by colour overlap alone. Brightness differences are shown for comparison.",
      light:
        "Ranked by the mean brightness difference across 36 tiles. Colour overlap is shown for comparison.",
      both: "Ranked by brightness difference divided by 255 plus half the fraction of colour that does not overlap. Lower is closer.",
    }[mode],
    reuse:
      "Reuse rights are unconfirmed. Check permission before using any image.",
    href: link(mode, scope, current?.id),
    actions: {
      both: link("both"),
      light: link("light"),
      colour: link("colour"),
      all: link(mode, "all"),
      project: link(mode, "project"),
    },
  };
}
