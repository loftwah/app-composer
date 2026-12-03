import reference from "../../config/creator-hub-reference.json" with { type: "json" };
import { selectedSources } from "./app-settings.mjs";
import { projectDirectionVersion } from "./project-direction.mjs";
import { presets, specVersion, validateSpec } from "./spec.mjs";

export const eventHubStart = "event-hub";
export const eventHubStartHref = "/init?start=" + eventHubStart;

export function creatorHubEventSpec() {
  return validateSpec({
    version: specVersion,
    preset: "composition",
    sources: selectedSources(presets.composition.apps),
    config: {
      title: "My event",
      intro: "Find the lineup, plan your visit and leave a note after the event.",
      theme: "daylight",
      layout: "editorial",
    },
    privacy: "review-first",
    deviceTarget: "both",
    projectDirection: {
      version: projectDirectionVersion,
      voice: "Put the practical details first. Use the organiser’s own event name, schedule and links.",
      visual: "Lead with event details and the organiser’s lineup, booking and venue links. Keep the guestbook on a separate page.",
      references: [
        {
          source: reference.apps.showcase.origin + "/",
          decision: "Reuse the profile and moderated guestbook structure. Start with an empty link collection and guestbook.",
          status: "selected",
          usage: "Use the public layout as a reference and supply your own event content.",
        },
      ],
    },
    deployment: { mode: "preview" },
    cards: [],
  });
}
