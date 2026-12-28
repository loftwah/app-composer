import { boardThemes, type PublicationBoard } from "./top-nine-publication.ts";

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
const themes = [
  ["#361c60", "#fff", "#ffbfa0"],
  ["#25202a", "#f3be78", "#f3be78"],
  ["#141f2c", "#e4f1ff", "#a4ccff"],
];

export function readerHtml(
  board: PublicationBoard | null,
  url: string,
  revision: string,
) {
  const title = board ? escape(board.title) : "Board unavailable";
  const description = board
    ? escape(
        (board.ranked ? "Ranked" : "Unranked") +
          " · " +
          board.items.join(" · "),
      )
    : "This link no longer opens a public board.";
  const meta = board
    ? `<link rel="canonical" href="${url}">
 <meta property="og:url" content="${url}"><meta property="og:type" content="website">
 <meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
 <meta property="og:image" content="${url}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
 <meta property="og:image:alt" content="${description}"><meta name="twitter:card" content="summary_large_image">
 <meta name="twitter:title" content="${title}"><meta name="twitter:image" content="${url}.png">`
    : "";
  const items = board?.items
    .map((item, i) => {
      const target = board.pages[i];
      const content = target
        ? `<a rel="nofollow ugc noreferrer noopener" href="${escape(target)}">${escape(item)}<small>${escape(new URL(target).hostname)} ↗</small></a>`
        : escape(item);
      return `<li>${board.ranked ? `<strong>#${i + 1}</strong>` : ""}${content}</li>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer">
 <title>${title} · Top Nine</title>${meta}<link rel="stylesheet" href="/top-nine/edition.css"></head>
 <body class="style-${board?.skin ?? 0}"><main><header>TOP NINE <span>${board ? "Edition " + revision : ""}</span></header>
 <h1>${title}</h1>${
   board
     ? `<p>${board.ranked ? "Ranked from 1 to 9" : "In no particular order"} · ${boardThemes[board.skin]}</p>
 <ul>${items}</ul>
 <footer><a href="/top-nine?fresh=1&amp;style=${board.skin}&amp;rank=${board.ranked ? 1 : 0}">Make mine</a>
 <span>Start with nine empty spaces and this style. Your saved draft stays separate.</span></footer>`
     : `<p>This link no longer opens a public board. Ask the person who shared it for their current link.</p><footer><a href="/top-nine?fresh=1">Make a board</a></footer>`
 }</main></body></html>`;
}

// Space Grotesk covers Latin type. Unsupported scripts remain complete in
// the HTML and social metadata. Never substitute made-up titles in a card.
export function readerSvg(board: PublicationBoard) {
  const [paper, ink, accent] = themes[board.skin];
  const print = (value: string, limit: number) => {
    const text = value
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u2013\u2014]/g, "-");
    return /^[\x20-\x7e\u00c0-\u00ff]+$/.test(text)
      ? escape(text.length > limit ? text.slice(0, limit - 3) + "..." : text)
      : "";
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Space Grotesk">
 <rect width="1200" height="630" fill="${paper}"/>
 <text x="58" y="60" fill="${accent}" font-size="25">TOP NINE / ${board.ranked ? "RANKED" : "FAVOURITES"}</text>
 <text x="58" y="129" fill="${ink}" font-size="51" font-weight="700">${print(board.title, 23) || "Your Top Nine"}</text>
 ${board.items
   .map((item, i) => {
     const label = print(item, 16);
     return `<g transform="translate(${58 + (i % 3) * 365} ${162 + Math.floor(i / 3) * 142})"><rect width="355" height="132" fill="${ink}"/>
 ${board.ranked ? `<text x="19" y="39" font-size="23" fill="${paper}">#${i + 1}</text>` : ""}
 <circle cx="318" cy="31" r="10" fill="${paper}"/>
 ${label ? `<text x="19" y="98" font-size="22" font-weight="700" fill="${paper}">${label}</text>` : `<path d="M19 90h240" stroke="${paper}" stroke-width="4"/>`}</g>`;
   })
   .join("")}</svg>`;
}
