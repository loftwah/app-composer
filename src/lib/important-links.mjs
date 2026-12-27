import { publicPageCanonical } from "./public-pages.mjs";

export const importantLinksPath = "/tour#important-links";

export const publicLinkGroups = [
  {
    label: "Build something",
    links: [
      { label: "Build your first app", path: "/jobs/first-app" },
      { label: "Get Ready", path: "/ready" },
      { label: "Create an app", path: "/init" },
      { label: "Prompt Library", path: "/prompts" },
      { label: "Bring your own agent", path: "/agent" },
    ],
  },
  {
    label: "Explore Maestro",
    links: [
      { label: "Maestro tour", path: "/tour" },
      { label: "Pitch and vision", path: "/pitch" },
      { label: "Try a live demo", path: "/demo" },
      { label: "Browse by task", path: "/discover" },
      { label: "App library", path: "/apps" },
      { label: "Browse projects", path: "/projects" },
      { label: "Media Studio", path: "/media-studio" },
      { label: "Drum machines", path: "/articles/drum-machines" },
      { label: "Share", path: "/share" },
    ],
  },
  {
    label: "Find answers and evidence",
    links: [
      { label: "Documentation", path: "/docs" },
      { label: "See how Maestro works", path: "/docs/how-it-works" },
      { label: "Runbooks and resources", path: "/resources" },
      { label: "Project Map replay", path: "/share/project-map" },
      { label: "Benchmarks Studio", path: "/benchmarks" },
      { label: "Check what’s live", path: "/release" },
    ],
  },
].map(({ label, links }) => ({
  label,
  links: links.map(({ label, path }) => ({ label, url: publicPageCanonical(path).href })),
}));

export function listImportantLinks() {
  return {
    url: new URL(importantLinksPath, publicPageCanonical("/tour")).href,
    groups: publicLinkGroups,
  };
}
