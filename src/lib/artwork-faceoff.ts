export const sets = [
  ["Game night", 11, 14, 25, 31],
  ["A trip through the web", 26, 27, 28],
  ["Maker posters", 5, 9, 10, 41],
  ["The software courtroom", 20, 24, 38],
  ["Developer portraits", 12, 13, 16, 17],
  ["Late-night listening", 3, 40],
  ["The pitch meeting", 32, 35, 42],
  ["Study guides", 18, 19, 37],
  ["Confession booth", 29, 30],
  ["Choose a route", 2, 15, 33],
] as const;
export const criteria = {
  small: "Which catches your eye at thumbnail size?",
  clear: "Which gets its idea across faster?",
  wall: "Which would you put on your wall?",
};
export type Criterion = keyof typeof criteria;
export type Entry = {
  id: string;
  revision: string;
  title: string;
  credit: string;
  image: string;
  alt: string;
};
export type Vote = number | null;
export function parseIds(input: string) {
  const ids = input.split(",");
  return ids.length >= 2 &&
    ids.length <= 4 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => /^[a-z0-9][a-z0-9-]{0,127}$/.test(id))
    ? ids
    : null;
}
export function matches(count: number) {
  if (!Number.isInteger(count) || count < 2 || count > 4)
    throw Error("Choose two to four pieces.");
  const pairs: [number, number][] = [];
  for (let i = 0; i < count; i++)
    for (let j = i + 1; j < count; j++)
      pairs.push((i + j) % 2 ? [i, j] : [j, i]);
  return pairs;
}
export function rank(count: number, votes: Vote[]) {
  const pairs = matches(count);
  if (votes.length !== pairs.length) throw Error("Finish each pairing.");
  const table = Array.from({ length: count }, (_, index) => ({
    index,
    wins: 0,
    ties: 0,
    points: 0,
  }));
  for (const [i, [left, right]] of pairs.entries()) {
    const vote = votes[i];
    if (vote === null) {
      for (const side of [left, right]) {
        table[side].ties++;
        table[side].points++;
      }
    } else if (vote === left || vote === right) {
      table[vote].wins++;
      table[vote].points += 2;
    } else throw Error("Invalid pick.");
  }
  return table.sort((a, b) => b.points - a.points);
}
export function roundKey(items: Entry[], criterion: Criterion) {
  return (
    items.map((item) => item.id + "." + item.revision).join(",") +
    "/" +
    criterion
  );
}
export function parseBallot(
  raw: string,
  key: string,
  count: number,
  complete = true,
): Vote[] {
  if (raw.length > 8192) throw Error();
  const file = JSON.parse(raw);
  if (file?.version !== 1 || file.key !== key || !Array.isArray(file.votes))
    throw Error();
  const pairs = matches(count);
  if (
    file.votes.length > pairs.length ||
    (complete && file.votes.length !== pairs.length)
  )
    throw Error();
  for (const [i, pair] of pairs.slice(0, file.votes.length).entries()) {
    if (file.votes[i] !== null && !pair.includes(file.votes[i])) throw Error();
  }
  return file.votes;
}
