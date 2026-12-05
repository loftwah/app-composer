import { composerOrigin } from "./public-pages.mjs";

export const importantAdminLinksPath = "/_emdash/admin/plugins/composer-stacks/important-links";

export const adminLinkGroups = [
  {
    label: "Review and publish",
    links: [
      { label: "Decisions", path: "composer-decisions/review" },
      { label: "Inbox", path: "composer-stacks/enquiries" },
      { label: "Creator Desk", path: "composer-writing/creator" },
      { label: "Writing Desk", path: "composer-writing/desk" },
      { label: "Share Calendar", path: "composer-stacks/share-calendar" },
      { label: "Share artwork", path: "composer-stacks/share-artwork" },
    ],
  },
  {
    label: "Run the workspace",
    links: [
      { label: "Command Centre", path: "composer-stacks/command-centre" },
      { label: "Project analytics", path: "composer-analytics/projects" },
      { label: "Delivery runs", path: "composer-stacks/delivery" },
      { label: "Workflows", path: "composer-stacks/workflows" },
      { label: "Connections", path: "composer-stacks/connections" },
    ],
  },
].map(({ label, links }) => ({
  label,
  links: links.map(({ label, path }) => ({
    label,
    url: new URL(`/_emdash/admin/plugins/${path}`, composerOrigin).href,
  })),
}));
