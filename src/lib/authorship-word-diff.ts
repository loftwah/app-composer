export type TextChange = { text: string; kind: "kept" | "added" | "removed" };

export function authorshipWordDiff(original: string, edited: string): TextChange[] {
  const tokens = (text: string) => text.match(/\s*\S+|\s+$/gu) ?? [];
  const before = tokens(original);
  const after = tokens(edited);
  const rows = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));

  for (let left = before.length - 1; left >= 0; left--) {
    for (let right = after.length - 1; right >= 0; right--) {
      rows[left][right] = before[left] === after[right]
        ? rows[left + 1][right + 1] + 1
        : Math.max(rows[left + 1][right], rows[left][right + 1]);
    }
  }

  const changes: TextChange[] = [];
  const push = (text: string, kind: TextChange["kind"]) => {
    const last = changes.at(-1);
    if (last?.kind === kind) last.text += text;
    else changes.push({ text, kind });
  };

  let left = 0;
  let right = 0;
  while (left < before.length || right < after.length) {
    if (left < before.length && right < after.length && before[left] === after[right]) {
      push(before[left++], "kept");
      right++;
    } else if (left < before.length && (right === after.length || rows[left + 1][right] >= rows[left][right + 1])) {
      push(before[left++], "removed");
    } else {
      push(after[right++], "added");
    }
  }
  return changes;
}
