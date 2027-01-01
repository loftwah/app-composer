export const boardThemes = {
  market: "Marigold",
  night: "Lilac",
  field: "Lime",
};

export const boardExamples = {
  market: {
    title: "Saturday night market",
    note: "Doors at six. Bring a jacket and something to share.",
    items: "Find the dumpling stall\nPick a record for the DJ\nMeet by the orange gate",
    theme: "market",
  },
  games: {
    title: "Games night",
    note: "Friday at seven. Everyone gets a turn picking a game.",
    items: "Set out the cards\nPick a first game\nSave the best replay",
    theme: "night",
  },
  release: {
    title: "Release night",
    note: "A short checklist for putting a new track into the world.",
    items: "Listen to the final export\nCheck the cover credit\nOpen the live track link",
    theme: "field",
  },
};

/** @typedef {(typeof boardExamples)[keyof typeof boardExamples]} BoardDraft */

/** @param {unknown} value @param {number} max */
const text = (value, max) => typeof value === "string" ? [...value.trim()].slice(0, max).join("").toWellFormed() : "";
/** @param {string} value */
const escaped = (value) => value.replace(/[&<>"']/g, (char) => /** @type {Record<string, string>} */ ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

/** @param {BoardDraft} draft */
export function boardTitle(draft) {
  return text(draft.title, 60) || "Untitled noticeboard";
}

/** @param {BoardDraft} draft */
function boardFields(draft) {
  return {
    theme: Object.hasOwn(boardThemes, draft.theme) ? draft.theme : "market",
    title: boardTitle(draft),
    note: text(draft.note, 140),
    items: text(draft.items, 480).split(/\r?\n/).map((item) => text(item, 80)).filter(Boolean).slice(0, 5),
  };
}

/** @param {BoardDraft} draft */
export function boardMarkup(draft, standalone = false) {
  const heading = standalone ? "h1" : "h3";
  const { theme, title, note, items } = boardFields(draft);
  return `<article class="noticeboard-app" data-board-theme="${theme}">
    <${heading}>${escaped(title)}</${heading}>
    ${note ? `<p>${escaped(note)}</p>` : ""}
    ${items.length ? `<ul>${items.map((item) => `<li><label><input type="checkbox"><span>${escaped(item)}</span></label></li>`).join("")}</ul>` : ""}
  </article>`;
}

/** @param {BoardDraft} draft @param {string} css */
export function boardHtml(draft, css) {
  const title = escaped(boardTitle(draft));
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body { margin: 0; padding: clamp(12px, 6vw, 64px); background: #fff; font-family: system-ui, sans-serif; }
main { max-width: 38rem; margin: 0 auto; }
${css}
</style>
<main>
${boardMarkup(draft, true)}
</main>
</html>
`;
}

/** @param {BoardDraft} draft @param {string} css */
export function boardDownload(draft, css) {
  return "data:text/html;charset=utf-8," + encodeURIComponent(boardHtml(draft, css));
}

const sharePrefix = "#board-v1=";
const maxShareLength = 8192;

/** @param {BoardDraft} draft */
export function boardFragment(draft) {
  const { title, note, items, theme } = boardFields(draft);
  const json = JSON.stringify([title, note, items.join("\n"), theme]);
  const bytes = new TextEncoder().encode(json);
  return sharePrefix + btoa(String.fromCharCode(...bytes)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** @param {string} hash @returns {BoardDraft|null} */
export function readBoardFragment(hash) {
  if (hash.length > maxShareLength || !hash.startsWith(sharePrefix)) return null;
  const value = hash.slice(sharePrefix.length);
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    /** @type {unknown} */
    const fields = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(fields) || fields.length !== 4 || fields.some((field) => typeof field !== "string")) return null;
    const [title, note, items, theme] = /** @type {[string, string, string, string]} */ (fields);
    const draft = { title, note, items, theme };
    // Only links produced by this version enter the editor. The fields remain plain text.
    return boardFragment(draft) === hash ? draft : null;
  } catch {
    return null;
  }
}

export const maxBoardFileBytes = 32_768;

/** @param {string} value */
const unescaped = (value) => value.replace(/&(amp|lt|gt|quot|#39);/g, (_, /** @type {string} */ entity) => /** @type {Record<string, string>} */ ({
  amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'",
})[entity]);

/** @param {string} html @returns {BoardDraft|null} */
export function readBoardFile(html) {
  if (html.length > maxBoardFileBytes || !html.startsWith("<!doctype html>")) return null;
  // Read the known export markup as text so an imported file never becomes a document.
  const board = /\n<main>\s*<article class="noticeboard-app" data-board-theme="([a-z]+)">\s*<h1>([^<]*)<\/h1>\s*(?:<p>([^<]*)<\/p>\s*)?(?:<ul>([^\0]*?)<\/ul>\s*)?<\/article>\s*<\/main>\s*<\/html>\s*$/.exec(html);
  if (!board || !Object.hasOwn(boardThemes, board[1])) return null;
  const [, theme, title, note = "", list = ""] = board;
  const rows = [...list.matchAll(/<li><label><input type="checkbox"><span>([^<]*)<\/span><\/label><\/li>/g)];
  if (rows.length > 5 || rows.map(([row]) => row).join("") !== list) return null;
  return { title: unescaped(title), note: unescaped(note), items: rows.map((row) => unescaped(row[1])).join("\n"), theme };
}
