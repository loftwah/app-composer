// Challenge v1 uses stable letter IDs. Append rounds without reordering the deck.
export const bouts = [
  ["A Sunday script you’ll still maintain on Monday", "Ruby", "Python"],
  ["The only save button left in the building", "Autosave", "Save as…"],
  ["One screen for a long train ride", "A pocket console", "A laptop"],
  ["The soundtrack to a tight deadline", "One song on repeat", "Dead silence"],
  [
    "Fix a bug with a mate in another city",
    "Share screens",
    "Send a tiny test",
  ],
  [
    "A new high score at the local arcade",
    "Three initials",
    "A pixel portrait",
  ],
  ["The only map you get for a maze", "Full map", "Trail of crumbs"],
  ["Keep one relic of the early web", "Guestbooks", "Webrings"],
  ["First night with a new game", "Read the manual", "Press everything"],
  ["The last space on your desk", "Another monitor", "A better speaker"],
  ["The boss keeps beating you", "Ask a friend", "One more go"],
  ["Your game gets one extra feature", "Level editor", "Couch co-op"],
] as const;
export const letters = bouts.map((_, i) => String.fromCharCode(97 + i));
export function readDeck(search: string) {
  const params = new URLSearchParams(search);
  const deck = params.get("v1") ?? "";
  return params.size === 1 &&
    deck.length === 5 &&
    new Set(deck).size === 5 &&
    [...deck].every((id) => letters.includes(id))
    ? deck
    : "abcde";
}
export function remix(previous: string) {
  const remaining = letters.filter((id) => !previous.includes(id));
  let deck = "";
  while (deck.length < 5)
    deck += remaining.splice(
      Math.floor(Math.random() * remaining.length),
      1,
    )[0];
  return deck;
}
export function tally(plays: number[]) {
  if (plays.length !== 20 || plays.some((n) => n !== 0 && n !== 1))
    throw Error("Finish both turns.");
  const points = [0, 0];
  const rows = Array.from({ length: 5 }, (_, i) => {
    const [a, guessB] = plays.slice(i * 2);
    const [b, guessA] = plays.slice(10 + i * 2);
    if (guessB === b) points[0]++;
    if (guessA === a) points[1]++;
    return { a, b, hitA: guessB === b, hitB: guessA === a };
  });
  return { points, rows };
}
