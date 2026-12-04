import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type { ShareWritingDraft } from "../lib/share-writing-drafts.ts";
import { writingDeskPage, writingDeskRoute } from "../lib/writing-desk.ts";

const slots = [5, 17];

export function mountShareWritingDrafts(grid: HTMLElement, relayout: () => void) {
  const artwork = [...grid.querySelectorAll("[data-artwork-id]")];
  if (artwork.length < slots[0]) return;

  void apiFetch(`${writingDeskRoute}/share`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(7000),
  }).then((response) => parseApiResponse<ShareWritingDraft[]>(response))
    .then((drafts) => {
      if (!grid.isConnected) return;
      for (const [index, draft] of drafts.entries()) {
        const reference = artwork[slots[index] - 1];
        if (!reference) break;
        const tile = document.createElement("article");
        tile.className = "gallery-tile gallery-writing-draft";

        const label = document.createElement("p");
        label.className = "gallery-writing-label";
        label.textContent = "Private draft";

        const heading = document.createElement("h2");
        const link = document.createElement("a");
        link.href = `${writingDeskPage}?${new URLSearchParams({ draft: draft.id })}`;
        link.textContent = draft.project;
        heading.append(link);

        const excerpt = document.createElement("p");
        excerpt.className = "gallery-writing-excerpt";
        excerpt.textContent = draft.excerpt;

        tile.append(label, heading, excerpt);
        reference.after(tile);
      }
      relayout();
    }).catch(() => {
      // The artwork wall and the Writing Desk link stay available independently.
    });
}
