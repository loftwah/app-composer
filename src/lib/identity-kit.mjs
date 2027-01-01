import captures from "../data/maestro-brand-captures.json" with { type: "json" };

/** @param {string} name @param {keyof typeof captures} key @param {string} critique */
function archive(name, key, critique) {
  return {
    name,
    path: "/campaign/maestro-brand-20261203/" + key + "-480.webp",
    hash: captures[key].digest,
    original: "/share/artwork/maestro-brand-" + key,
    era: "3 Dec 2026",
    critique,
  };
}
export const marks = {
  ink: {
    name: "Ink",
    path: "/brand/maestro-ink.svg",
    hash: "f01ae15db472c781dea2b61341455a025e774105f64b911eb24a5ff17fc05354",
    era: "In use",
    critique:
      "Two blocks feed into one. The arrow carries the idea of building, even when there’s no room for the name.",
  },
  cue: {
    name: "Cue",
    path: "/brand/studies/cue.svg",
    hash: "ac2fb1531d4c9a0a43e7724c451071b6fd9f31cd71af9ef1976963f0e3fda29e",
    era: "New study",
    critique:
      "The raised dot marks the instant before a downbeat. At tab size, check whether it still separates from the M.",
  },
  octave: {
    name: "Octave",
    path: "/brand/studies/octave.svg",
    hash: "bf0798f1b6c9832302447d30c7d6e56c5996eb6ce7b4e0050d56e8eebe4e2880",
    era: "New study",
    critique:
      "Five organ pipes leave an M in the gaps. The straight cut reads quickly, though the profile crop comes close to the outer pipes.",
  },
  downbeat: archive(
    "Downbeat",
    "logo-downbeat",
    "A long sweep gives the M its rhythm. The orange tip nearly disappears at 16 pixels.",
  ),
  letterpress: archive(
    "Letterpress",
    "logo-letterpress",
    "The heavy letter survives reduction. See how much room it leaves inside a circle.",
  ),
  accent: archive(
    "Accent",
    "logo-accent",
    "Three strokes suggest a gesture. Without a name beside it, the initial is harder to find.",
  ),
  baton: archive(
    "Baton",
    "logo-baton",
    "The folded letter points forward. Is it a conductor’s cue or a play button?",
  ),
  blocks: archive(
    "Merging Blocks",
    "current-mark",
    "The original orange tile keeps the familiar path from two blocks to one. Compare the same shape in Ink.",
  ),
};
export const artworks = {
  press: "First pressing",
  echo: "Echo chamber",
  brass: "Brass section",
};
/**
 * @typedef {{mark: keyof typeof marks, art: keyof typeof artworks, name: string,
 *   title: string, credit: string, theme: "light" | "dark"}} Sleeve
 * @typedef {(path: string) => ArrayBuffer | Uint8Array<ArrayBuffer> | Promise<ArrayBuffer | Uint8Array<ArrayBuffer>>} ReadMark
 */
/** @type {Sleeve} */
export const defaults = {
  mark: "cue",
  art: "press",
  name: "Maestro",
  title: "Side A",
  credit: "by Loftwah",
  theme: "dark",
};
export const rights = "Maestro by Loftwah · Identity study · Reuse unconfirmed";
export const limit = 150000;
/** @template {object} T
 * @param {T} options @param {unknown} key @returns {key is keyof T} */
function known(options, key) {
  return typeof key === "string" && Object.hasOwn(options, key);
}
/** @param {unknown} value @param {number} max @returns {value is string} */
function lettering(value, max) {
  return (
    typeof value === "string" &&
    value.length <= max &&
    value.isWellFormed() &&
    !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/u.test(value)
  );
}
/** @param {unknown} input @returns {Sleeve} */
export function check(input) {
  if (
    input &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    Object.keys(input).length === Object.keys(defaults).length &&
    Object.keys(defaults).every((key) => Object.hasOwn(input, key))
  ) {
    const { mark, art, name, title, credit, theme } =
      /** @type {Record<string, unknown>} */ (input);
    if (
      known(marks, mark) &&
      known(artworks, art) &&
      (theme === "light" || theme === "dark") &&
      lettering(name, 18) &&
      lettering(title, 25) &&
      lettering(credit, 28)
    )
      return { mark, art, name, title, credit, theme };
  }
  throw Error("Use single-line lettering and a known mark and sleeve.");
}
/** @param {URLSearchParams} search @returns {Sleeve} */
export function initial(search) {
  const mark = search.get("mark");
  return {
    ...defaults,
    mark: known(marks, mark) ? mark : defaults.mark,
    theme: search.get("theme") === "light" ? "light" : defaults.theme,
  };
}
/** @param {string} s */
const xml = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
/** @param {number} n @param {(index: number) => string} fn */
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
/** @param {Sleeve["art"]} art @param {string} id */
function engraving(art, id) {
  if (art === "echo")
    return repeat(
      48,
      (i) =>
        `<ellipse cx="600" cy="646" rx="${446 - i * 5}" ry="${108 + i * 3}" transform="rotate(${i * 3.75} 600 646)" />`,
    );
  if (art === "brass")
    return repeat(
      52,
      (i) =>
        `<path d="M118 ${350 + i * 8} C 375 ${1150 - i * 4}, 785 ${130 + i * 5},1082 ${934 - i * 8}" />`,
    );
  return (
    `<circle cx="600" cy="646" r="397" fill="url(#${id}-disc)" />` +
    repeat(
      52,
      (i) =>
        `<circle cx="600" cy="646" r="${191 + i * 3.9}" stroke-width="${i % 10 === 0 ? 2 : 0.7}" opacity="${i % 10 === 0 ? 0.8 : 0.5}"/>`,
    ) +
    `<path stroke-width="8" d="M299 391A395 395 0 0 1 608 251M901 901A395 395 0 0 1 592 1041"/>`
  );
}
// The live preview uses same-origin files. Only the downloaded copy embeds
// bytes, and only after comparing them with the reviewed asset digest.
/** @param {Sleeve} s @param {string} id @param {string} [embedded] */
function draw(s, id, embedded) {
  const m = marks[s.mark],
    light = s.theme === "light";
  const [paper, ink, foil] = light
    ? ["#f1f2f4", "#0c1829", "#22527a"]
    : ["#0b1320", "#f5f7fb", "#b3cde0"];
  const metadata = encodeURIComponent(JSON.stringify(s));
  const nameWidth = Math.min(
    1020,
    Math.max(40, Array.from(s.name).length * 110),
  );
  const titleWidth = Math.min(
    620,
    Math.max(24, Array.from(s.title).length * 27),
  );
  const creditWidth = Math.min(
    416,
    Math.max(16, Array.from(s.credit).length * 19),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" width="1200" height="1200" role="img">
<title>${xml(s.name)} · ${xml(s.title)} · ${m.name}</title>
<desc>${rights}. ${m.path} · SHA-256 ${m.hash}</desc>
<metadata id="${id}-maestro-v1">${metadata}</metadata>
<defs>
<linearGradient id="${id}-foil" x2="1" y2=".7"><stop stop-color="${foil}"/><stop offset=".32" stop-color="${ink}"/><stop offset=".57" stop-color="${foil}"/><stop offset=".84" stop-color="${ink}"/><stop offset="1" stop-color="${foil}"/></linearGradient>
<linearGradient id="${id}-disc" x2="1" y2=".5"><stop stop-color="#101927"/><stop offset=".28" stop-color="#3c4b5c"/><stop offset=".43" stop-color="#111b27"/><stop offset=".59" stop-color="#090c11"/><stop offset=".74" stop-color="#374554"/><stop offset="1" stop-color="#111923"/></linearGradient>
</defs>
<rect id="${id}-paper" width="1200" height="1200" fill="${paper}"/>
<g id="${id}-frame" fill="none" stroke="${foil}" stroke-width="2">
<rect x="30" y="30" width="1140" height="1140"/><path d="M65 230H1135M65 1064H1135"/>
${repeat(2, (i) => `<path d="M${76 + 1048 * i} 335v620" stroke-dasharray="2 13" stroke-width="18"/>`)}
</g>
<g id="${id}-engraving" stroke="url(#${id}-foil)" stroke-width="2.6" fill="none">${engraving(s.art, id)}
<circle cx="600" cy="646" r="181" fill="${paper}"/><circle cx="600" cy="646" r="168"/></g>
<g id="${id}-symbol" transform="translate(492 538) scale(1.6875)">${embedded ?? `<image href="${m.path}" width="128" height="128"/>`}</g>
<g id="${id}-lettering" fill="${ink}" font-family="Georgia, serif">
<text x="600" y="189" text-anchor="middle" font-size="188" textLength="${nameWidth}" lengthAdjust="spacingAndGlyphs">${xml(s.name)}</text>
<text x="65" y="1132" font-size="54" font-style="italic" textLength="${titleWidth}" lengthAdjust="spacingAndGlyphs">${xml(s.title)}</text>
<text x="1135" y="1125" text-anchor="end" font-family="Arial,sans-serif" font-size="35" textLength="${creditWidth}" lengthAdjust="spacingAndGlyphs">${xml(s.credit)}</text>
</g></svg>`;
}
/** @param {unknown} input @param {string} side */
export function preview(input, side) {
  return draw(check(input), side === "reference" ? "reference" : "trial");
}
/** @param {unknown} input @param {ReadMark} read */
export async function source(input, read) {
  const s = check(input),
    m = marks[s.mark];
  const bytes = await read(m.path);
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== m.hash)
    throw Error("The mark has changed. Reload its source before exporting.");
  const embedded =
    "original" in m
      ? `<image href="data:image/webp;base64,${btoa(String.fromCharCode(...new Uint8Array(bytes)))}" width="128" height="128"/>`
      : new TextDecoder()
          .decode(bytes)
          .trim()
          .replace(/<svg[^>]*>/, "")
          .replace(/<\/svg>$/, "")
          .replace(/ id="title"/g, "");
  return draw(s, "sleeve", embedded);
}
// No imported SVG markup ever enters the page. Only the settings from a
// byte-for-byte reproducible kit file can replace the current draft.
/** @param {string} text @param {ReadMark} read */
export async function reopen(text, read) {
  if (text.length > limit) throw Error("File too large");
  const data =
    /<metadata id="sleeve-maestro-v1">([^<]{1,4096})<\/metadata>/.exec(text);
  if (!data) throw Error("Unknown file");
  const s = check(JSON.parse(decodeURIComponent(data[1])));
  if ((await source(s, read)) !== text) throw Error("Changed file");
  return s;
}
