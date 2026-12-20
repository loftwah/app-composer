import { boardLimit } from "./artwork-board.ts";
export type Review = {
  name: string;
  note: string;
  ids: string[];
  choice: string;
};
export const shelfLimit = 24;
export function readReview(value: unknown): Review {
  const bad = () =>
    new Error("Check the shortlist name, note and artwork IDs.");
  if (!value || typeof value !== "object") throw bad();
  const { name, note, ids, choice } = value as Review;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 60 ||
    typeof note !== "string" ||
    note.length > 500 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(
      name + note,
    ) ||
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > boardLimit ||
    new Set(ids).size !== ids.length ||
    ids.some(
      (id) => typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(id),
    ) ||
    (choice !== "" && !ids.includes(choice))
  )
    throw bad();
  return { name: name.trim(), note: note.trim(), ids: [...ids], choice };
}
export function parseShelf(raw: string): Review[] {
  const data = JSON.parse(raw);
  if (
    data?.version !== 1 ||
    !Array.isArray(data.boards) ||
    data.boards.length > shelfLimit
  )
    throw Error("Choose a version 1 shortlist file.");
  return data.boards.map(readReview);
}
export function appendReviews(current: Review[], extra: Review[]) {
  const merged = [...current];
  for (const item of extra) {
    if (!merged.some((r) => JSON.stringify(r) === JSON.stringify(item)))
      merged.push(item);
  }
  if (merged.length > shelfLimit)
    throw Error(
      "You can keep 24 shortlists here. Download your collection before removing any.",
    );
  return merged;
}
