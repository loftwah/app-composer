import collection from "./tekz.json" with { type: "json" };
import { tekz } from "./tekz.mjs";
import { publicPageCanonical } from "./public-pages.mjs";

const { crate, songs } = collection;
// The fragment opens a finished board without replacing the visitor's device draft.
// Each tile keeps its destination attached when moved in the Top Nine editor.
/** @param {string} title @param {string} subtitle @param {[string, string][]} entries */
function board(title, subtitle, entries) {
  return {
    game: "top-nine",
    title,
    subtitle,
    byline: "Protektahz Live",
    profile: tekz.play,
    skin: 0,
    items: entries.map(([item]) => item),
    pages: entries.map(([, url]) => url),
  };
}
/** @param {ReturnType<typeof board>} result */
function boardPath(result) {
  return `/top-nine#${new URLSearchParams({ result: JSON.stringify(result) })}`;
}

// Album order, one appearance per guest line-up. Track 14 reprises track 2.
const guests = board(
  "Nine guest cuts from the Tekz",
  "Protektahz Of Da Lost Art · Open a guest’s track on YouTube",
  [2, 3, 4, 5, 7, 8, 10, 11, 13].map(number => {
    const song = songs[number - 1];
    return [`${String(number).padStart(2, "0")} · ${song.feat}`, song.url];
  }),
);

// Keep the first sleeve per artist. Dre’s second LP stays in the complete ten.
const records = board(
  "Nine artists from Loftwah’s crate",
  "Open a sleeve for the track list and a song to start with",
  crate.filter((record, i) => crate.findIndex(r => r.artist === record.artist) === i)
    .map(r => [`${r.artist} · ${r.title}`, `${publicPageCanonical(tekz.path)}#record-${r.rank}`]),
);

export const tekzNine = boardPath(guests);
export const hipHopNine = boardPath(records);

// Only these two exact recipient boards get decorative art. The URLs come
// from the published feature, never from the visitor’s fragment or draft.
const guestArt = [
  "stage-9", "stage-21", "stage-117", "stage-45", "album",
  "stage-13", "gold", "vault", "stage-9",
];

/** @param {unknown} snapshot */
export function tekzPreviewArt(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  const received = /** @type {Record<string, unknown>} */ (snapshot);
  for (const board of [guests, records]) {
    if (/** @type {const} */ (["title", "subtitle", "byline", "profile", "game", "items", "pages"]).some(
      key => JSON.stringify(received[key]) !== JSON.stringify(board[key]),
    ) || received.hrefs || received.approvedCovers || received.ranked) continue;
    return board.pages.map((url, i) => {
      const name = board === guests ? guestArt[i] : url.split("#record-")[1];
      return `${tekz.path}/${name}.webp`;
    });
  }
  return null;
}
