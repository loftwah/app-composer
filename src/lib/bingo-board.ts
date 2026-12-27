/** Files describe the 24 playable squares. Only a saved game includes
 * zero-based grid positions. The centre is always free. */
export const bingoFileLimit = 8192;
export type BingoBoard = { phrases: string[]; marks?: number[] };
const schema = "composer.bingo/1";

export function validPhrases(values: unknown): values is string[] {
  return Array.isArray(values) && values.length === 24 &&
    values.every(value => typeof value === "string" && value.length > 0 && value.length <= 42 &&
      !/[\u0000-\u001f\u007f]/.test(value) && value.trim().replace(/\s+/g, " ") === value) &&
    new Set(values).size === 24;
}

export function readBingo(text: string): BingoBoard | null {
  if (new TextEncoder().encode(text).length > bingoFileLimit) return null;
  try {
    const data = JSON.parse(text);
    if (data?.schema !== schema || !validPhrases(data.phrases)) return null;
    const { phrases, marks } = data;
    if (marks === undefined) return Object.keys(data).length === 2 ? { phrases } : null;
    if (Object.keys(data).length !== 3 || !Array.isArray(marks) ||
        marks.some(i => !Number.isInteger(i) || i < 0 || i > 24 || i === 12) ||
        new Set(marks).size !== marks.length) return null;
    return { phrases, marks };
  } catch {
    return null;
  }
}

export function writeBingo({ phrases, marks }: BingoBoard): string | null {
  const text = JSON.stringify({ schema, phrases, marks }, null, 2) + "\n";
  return readBingo(text) ? text : null;
}

export function shuffleBingo(phrases: string[], random = Math.random) {
  const shuffled = phrases.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const positions = Array.from({ length: 5 }, (_, index) => index);
export const bingoLines = [
  ...positions.map((row) => positions.map((col) => row * 5 + col)),
  ...positions.map((col) => positions.map((row) => row * 5 + col)),
  positions.map((index) => index * 6),
  positions.map((index) => 4 + index * 4),
];
