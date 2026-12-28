import { renderPrompt } from "./prompt-library.ts";
import workshop from "./workshop-share-20261122.json" with { type: "json" };
export function reviewPrompt(
  id: string,
  target: { repository: string; pin: string; title: string },
  journey: string,
) {
  const project = target.repository + " at " + target.pin;
  const scope =
    "Check " +
    target.title +
    " once. " +
    (id === "health" ? journey + " " : "") +
    "Report only worthwhile improvements. Do not make changes.";
  return renderPrompt(id, {
    project,
    journey,
    goal: journey,
    scope,
    comparison:
      "Compare " +
      target.pin +
      " with its first parent. Stop if either revision is unavailable.",
  });
}
const poster = workshop.find(
  (w) => w.id === "composer-workshop-01-manifesto" && w.visibility === "public",
)!;
export const workshopReview = [
  "Review the public Workshop campaign once. Help a newcomer work out how to make and share one useful thing.",
  "Read the existing artwork page at https://composer.loftwah.com/share/artwork/" +
    poster.id +
    " and the public feedback journey at https://composer.loftwah.com/share/workflow-replay#composer.",
  "Check this exact source before reviewing it: " +
    poster.sourceUrl +
    " · " +
    poster.original.url +
    " · SHA-256 " +
    poster.original.sha256 +
    ". Stop if the image changed or you cannot check it.",
  "Return one point of confusion and a draft next step that links the poster to a real action. Cite the evidence and name the phone check to run. Keep the result in chat. Do not reuse the artwork, publish or send anything.",
].join("\n\n");
