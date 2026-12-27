import { cleanText } from "./share-experience-draft.ts";

/** One personal sorting board for the Internet Workshop. Four authored row
 * names describe what someone wants to keep nearby; they are not grades,
 * votes or a public ranking. Entries stay in this tab, and no result link is
 * ever produced. Kept pure so the add, edit, move, remove and export
 * contracts can be checked without a browser. */
export const tierListTiers = [
  { id: "keep", label: "Keep close" },
  { id: "space", label: "Worth the space" },
  { id: "trying", label: "Trying it on" },
  { id: "not", label: "Not for me" },
] as const;

export const tierListTierCount = tierListTiers.length;
/** One visible entry on the board and in the PNG. */
export const tierListEntryLimit = 52;
/** The optional list title printed above the rows. */
export const tierListTitleLimit = 60;
/** A whole board holds at most twelve entries, six in any one row. */
export const tierListEntryTotal = 12;
export const tierListRowEntryLimit = 6;
export const tierListDefaultTitle = "My tier list";
export const tierListExampleTitle = "Things that help me make things";

/** The general starter. Nothing here is
 * filled in automatically; the person asks for it on an empty board. */
export const tierListStarter = [
  { row: 0, text: "The pen that is always in my bag" },
  { row: 0, text: "A notebook with numbered pages" },
  { row: 1, text: "A second screen, after a month of doubt" },
  { row: 2, text: "A weekly review I keep restarting" },
  { row: 3, text: "Every notification, on every device" },
] as const;

export const tierListMossWorkshopTitle = "What belongs in the Moss handoff?";
export const tierListMossWorkshopStarter = [
  { row: 0, text: "Four deliveries in their original order" },
  { row: 0, text: "The editable trays and the two counts" },
  { row: 1, text: "A short replay showing the missing click" },
  { row: 1, text: "A fifth delivery for the next group" },
  { row: 2, text: "A one-page handout for the facilitator" },
  { row: 3, text: "A screenshot without the event order" },
] as const;

export type TierListBoard = string[][];

export function emptyTierListBoard(): TierListBoard {
  return tierListTiers.map(() => []);
}

export function tierListCount(board: readonly (readonly string[])[]): number {
  return board.reduce((total, row) => total + row.length, 0);
}

/** A row accepts one more entry only while the whole board and that row still
 * have room. Values outside the four authored rows never accept anything. */
export function tierListHasRoom(board: readonly (readonly string[])[], row: number): boolean {
  return Number.isInteger(row) && row >= 0 && row < tierListTierCount
    && tierListCount(board) < tierListEntryTotal
    && (board[row]?.length ?? 0) < tierListRowEntryLimit;
}

export function addTierListEntry(
  board: readonly (readonly string[])[],
  row: number,
  value: unknown,
): TierListBoard | null {
  const text = cleanText(value, tierListEntryLimit);
  if (!text || !tierListHasRoom(board, row)) return null;
  return board.map((entries, index) => (index === row ? [...entries, text] : [...entries]));
}

/** One entry's text while it is being edited. The value is capped but not
 * trimmed, so a person can type a space or clear a row without the control
 * rewriting the value under the cursor. Blank entries stay on the board as an
 * empty field and never reach the export or result. */
export function editTierListEntry(
  board: readonly (readonly string[])[],
  row: number,
  index: number,
  value: unknown,
): TierListBoard | null {
  if (!Number.isInteger(row) || row < 0 || row >= tierListTierCount) return null;
  if (!Number.isInteger(index) || index < 0 || index >= board[row].length) return null;
  const text = typeof value === "string" ? value.slice(0, tierListEntryLimit) : "";
  return board.map((entries, rowIndex) =>
    rowIndex === row ? entries.map((entry, entryIndex) => (entryIndex === index ? text : entry)) : [...entries]);
}

/** Move one entry to the end of another row. Moving within its current row is
 * not a move and changes nothing; a full destination is refused rather than
 * silently dropping an entry. */
export function moveTierListEntry(
  board: readonly (readonly string[])[],
  fromRow: number,
  index: number,
  toRow: number,
): { board: TierListBoard; index: number } | null {
  if (!Number.isInteger(fromRow) || fromRow < 0 || fromRow >= tierListTierCount) return null;
  if (!Number.isInteger(index) || index < 0 || index >= board[fromRow].length) return null;
  if (!Number.isInteger(toRow) || toRow < 0 || toRow >= tierListTierCount) return null;
  if (fromRow === toRow) return { board: board.map((row) => [...row]), index };
  if (board[toRow].length >= tierListRowEntryLimit) return null;
  const next = board.map((row) => [...row]);
  const [entry] = next[fromRow].splice(index, 1);
  next[toRow].push(entry);
  return { board: next, index: next[toRow].length - 1 };
}

/** Move one entry one place earlier or later within its current row. The
 * caller gets the new index so focus can follow the same entry after render. */
export function moveTierListEntryWithinRow(
  board: readonly (readonly string[])[],
  row: number,
  index: number,
  direction: "earlier" | "later",
): { board: TierListBoard; index: number } | null {
  if (!Number.isInteger(row) || row < 0 || row >= tierListTierCount || !board[row]) return null;
  if (!Number.isInteger(index) || index < 0 || index >= board[row].length) return null;
  if (direction !== "earlier" && direction !== "later") return null;
  const nextIndex = direction === "earlier" ? index - 1 : index + 1;
  if (nextIndex < 0 || nextIndex >= board[row].length) return null;
  const next = board.map((entries) => [...entries]);
  [next[row][index], next[row][nextIndex]] = [next[row][nextIndex], next[row][index]];
  return { board: next, index: nextIndex };
}

export function removeTierListEntry(
  board: readonly (readonly string[])[],
  row: number,
  index: number,
): TierListBoard | null {
  if (!Number.isInteger(row) || row < 0 || row >= tierListTierCount) return null;
  if (!Number.isInteger(index) || index < 0 || index >= board[row].length) return null;
  const next = board.map((entries) => [...entries]);
  next[row].splice(index, 1);
  return next;
}

/** The starter fills an empty board only; it never replaces typed entries. */
export function startTierListBoard(starter: readonly { row: number; text: string }[] = tierListStarter): TierListBoard {
  let board = emptyTierListBoard();
  for (const entry of starter) {
    board = addTierListEntry(board, entry.row, entry.text) ?? board;
  }
  return board;
}

export interface TierListSnapshot {
  title: string;
  /** Entries in reading order: first row top to bottom, then the next row. */
  items: string[];
  /** How many entries each of the four rows prints, always summing to items. */
  tierSizes: number[];
}

/** The exact printable board. Empty fields are omitted, so a cleared entry
 * cannot print a blank line; an empty board produces no result at all. */
export function tierListSnapshot(title: unknown, board: readonly (readonly string[])[], fallbackTitle = tierListDefaultTitle): TierListSnapshot | null {
  const rows = tierListTiers.map((_, row) =>
    (board[row] ?? []).map((entry) => cleanText(entry, tierListEntryLimit)).filter(Boolean));
  if (!rows.some((row) => row.length)) return null;
  return {
    title: cleanText(title, tierListTitleLimit) || fallbackTitle,
    items: rows.flat(),
    tierSizes: rows.map((row) => row.length),
  };
}

/** Four printable rows from one snapshot. A malformed size list falls back to
 * one first row rather than losing or duplicating text in the export. */
export function tierListRows(items: unknown, tierSizes: unknown): string[][] {
  const texts = Array.isArray(items)
    ? items.filter((item): item is string => typeof item === "string").map((item) => item.slice(0, tierListEntryLimit))
    : [];
  const sizes = Array.isArray(tierSizes) && tierSizes.length === tierListTierCount
    && tierSizes.every((size) => Number.isInteger(size) && size >= 0)
    ? tierSizes as number[]
    : null;
  if (!sizes || sizes.reduce((total, size) => total + size, 0) !== texts.length) {
    return [texts, [], [], []];
  }
  let cursor = 0;
  return sizes.map((size) => {
    const row = texts.slice(cursor, cursor + size);
    cursor += size;
    return row;
  });
}

/** Editable local files preserve row and entry order, unfinished fields and
 * spaces. The exported image uses tierListSnapshot and omits blank entries. */
export const tierFileLimit = 8192;
const tierSchema = "composer.tier-list/1";
export type TierDraft = { title: string; rows: TierListBoard };

function validField(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && !/[\u0000-\u001f\u007f]/.test(value);
}

export function readTierFile(text: string): TierDraft | null {
  if (new TextEncoder().encode(text).length > tierFileLimit) return null;
  try {
    const data = JSON.parse(text);
    if (data?.schema !== tierSchema || Object.keys(data).length !== 3 ||
        !validField(data.title, tierListTitleLimit) ||
        !Array.isArray(data.rows) || data.rows.length !== tierListTierCount) return null;
    for (const row of data.rows) {
      if (!Array.isArray(row) || row.length > tierListRowEntryLimit ||
          !row.every(value => validField(value, tierListEntryLimit))) return null;
    }
    if (tierListCount(data.rows) > tierListEntryTotal) return null;
    return { title: data.title, rows: data.rows };
  } catch {
    return null;
  }
}

export function writeTierFile({ title, rows }: TierDraft): string | null {
  const text = JSON.stringify({ schema: tierSchema, title, rows }, null, 2) + "\n";
  return readTierFile(text) ? text : null;
}

/** A one-column list fills available spaces from top to bottom. Explicit
 * spreadsheet rankings never spill into a different row. */
export function pasteTierEntries(text: string, board: TierListBoard): { rows: TierListBoard } | { error: string } {
  if (text.length > tierFileLimit) return { error: "Paste a shorter list of up to 12 entries." };
  const rows = board.map(row => row.slice());
  let added = 0;
  for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    const cells = line.split("\t").map(cell => cell.trim());
    const at = "Line " + (index + 1);
    let row: number;
    if (cells.length === 1) {
      row = rows.findIndex(entries => entries.length < tierListRowEntryLimit);
    } else {
      const heading = cells.shift()!.toLowerCase();
      row = tierListTiers.findIndex((tier, i) => heading === String(i + 1) || heading === tier.label.toLowerCase());
      if (row < 0) return { error: at + " needs a row name or a number from 1 to 4 in the first column." };
    }
    const items = cells.filter(Boolean);
    if (!items.length) return { error: at + " needs at least one item after the row name." };
    for (const item of items) {
      if (!validField(item, tierListEntryLimit)) return { error: at + " needs plain text up to 52 characters per item." };
      if (tierListCount(rows) >= tierListEntryTotal) return { error: at + " takes the list over 12 entries. Remove an item first." };
      if (!tierListHasRoom(rows, row)) return { error: at + " takes " + tierListTiers[row].label + " over six entries. Choose another row." };
      rows[row].push(item);
      added++;
    }
  }
  return added ? { rows } : { error: "Paste at least one item first." };
}
