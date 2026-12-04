import type { WritingBrief, WritingRecord } from "./writing-desk.ts";

const eligible = new Set<WritingBrief["format"]>(["social", "caption", "article", "script", "creative"]);

// Clef Flash, 4 December 2026, scored four fictional readiness classes on a 0–3
// scale. The input described source-context and owner-review status. No drafts,
// names or source notes were sent. Scores are reused on every visit.
const editorialPriority = {
  early: 0.7274,
  sourced: 1.6523,
  reviewed: 1.6179,
  sourcedReviewed: 1.9838,
};
const week = 7 * 24 * 60 * 60 * 1000;

export function shareWritingDrafts(records: WritingRecord[], now = Date.now()) {
  return records.flatMap(({ id, brief, updatedAt, reviewed }) => {
    const text = brief.text.trim();
    if (!eligible.has(brief.format) || !text) return [];
    const sourced = Boolean(brief.evidence.trim());
    const readiness = reviewed ? (sourced ? "sourcedReviewed" : "reviewed") : (sourced ? "sourced" : "early");
    const age = Math.max(0, now - Date.parse(updatedAt));
    const score = 0.65 / (1 + age / week) + 0.35 * editorialPriority[readiness] / 3;
    const characters = Array.from(text);
    const excerpt = characters.slice(0, 320).join("") + (characters.length > 320 ? "…" : "");
    return [{ id, project: brief.project, format: brief.format, updatedAt, excerpt, score }];
  }).sort((a, b) => b.score - a.score || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
    .slice(0, 2)
    .map(({ id, project, format, updatedAt, excerpt }) => ({ id, project, format, updatedAt, excerpt }));
}

export type ShareWritingDraft = ReturnType<typeof shareWritingDrafts>[number];
