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

const text = (value, max) => typeof value === "string" ? [...value.trim()].slice(0, max).join("").toWellFormed() : "";
const escaped = (value) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export function boardMarkup(draft, standalone = false) {
  const heading = standalone ? "h1" : "h3";
  const theme = Object.hasOwn(boardThemes, draft.theme) ? draft.theme : "market";
  const title = text(draft.title, 60) || "Untitled noticeboard";
  const note = text(draft.note, 140);
  const items = text(draft.items, 480).split(/\r?\n/).map((item) => text(item, 80)).filter(Boolean).slice(0, 5);
  return `<article class="noticeboard-app" data-board-theme="${theme}">
    <${heading}>${escaped(title)}</${heading}>
    ${note ? `<p>${escaped(note)}</p>` : ""}
    ${items.length ? `<ul>${items.map((item) => `<li><label><input type="checkbox"><span>${escaped(item)}</span></label></li>`).join("")}</ul>` : ""}
  </article>`;
}

export function boardDownload(draft, css) {
  const title = escaped(text(draft.title, 60) || "Untitled noticeboard");
  const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body { margin: 0; padding: clamp(12px, 6vw, 64px); background: #f4f1eb; font-family: system-ui, sans-serif; }
main { max-width: 38rem; margin: 0 auto; }
${css}
</style>
<main>
${boardMarkup(draft, true)}
</main>
</html>
`;
  return "data:text/html;charset=utf-8," + encodeURIComponent(html);
}
