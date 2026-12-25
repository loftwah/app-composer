import inventory from "../../docs/portfolio/woodhouse-inventory-20261116.json" with { type: "json" };

import composition from "../../composition.lock.json" with { type: "json" };
import dockSource from "../../lib/dock-drop/source.json" with { type: "json" };
import paperwork from "../../lib/paperwork/source.json" with { type: "json" };
import { apps, dockDrop, topNine, isMiniApp } from "./apps.ts";
import { spinDiscovery } from "./spin-origin.mjs";

type ProjectContext = {
  role: "platform" | "mini-app" | "portfolio" | "support" | "reference";
  sourceRepository?: string;
  delivery?: "composer" | "standalone" | "standalone-and-mounted";
  mount?: { path: string; revision: string };
  catalogueId?: string;
  id: string;
  name: string;
  summary: string;
  lifecycle: "active" | "paused" | "retired" | "reference";
  source: string;
  site?: string;
  repository?: string;
  snapshot?: {
    reviewed: string;
    state: string;
    nextProof: string;
    boundary: string;
    source: string;
  };
};

function publicRepository(record: { visibility: string; url?: string }) {
  return record.visibility === "public" ? record.url?.match(/^https:\/\/github\.com\/(loftwah\/[a-z0-9.-]+)$/)?.[1] : undefined;
}

const portfolio = inventory.projects.map((entry): ProjectContext => {
  const lifecycle = entry.lifecycle === "retired" || entry.lifecycle === "paused" ? entry.lifecycle : "active";
  return {
    role: entry.id === "app-composer" ? "platform" : "portfolio",
    sourceRepository: lifecycle === "active" ? publicRepository(entry.repository) : undefined,
    id: entry.id,
    name: entry.id === "app-composer" ? "Maestro" : entry.name,
    summary: entry.id === "app-composer"
      ? "Maestro runs on the reusable App Composer platform. Get Ready checks your setup. Init helps you choose a starting point. Use Decisions to review the current focus."
      : entry.summary,
    lifecycle,
    source: entry.dossier,
    site: entry.live?.url,
    repository: lifecycle === "active" ? publicRepository(entry.repository) : undefined,
    snapshot: {
      reviewed: entry.reviewed,
      state: entry.state,
      nextProof: entry.nextProof,
      boundary: entry.proofBoundary,
      source: entry.statusRecord.url,
    },
  };
});

// Preserve existing map URLs. Public source and the Command centre GitHub
// allowlist are separate. Adding a catalogue entry cannot enable GitHub reads.
const mapId: Record<string, string> = { linkcheck: "link-check", state: "carry-forward" };
const catalogue = [...apps, dockDrop].map((app): ProjectContext => {
  const source = "source" in app ? app.source : dockSource.repository;
  const repository = publicRepository({ visibility: "public", url: source.split("/tree/")[0] });
  const mount = composition.apps.find(pin => pin.id === app.id && pin.repository === source);
  return {
    id: mapId[app.id] ?? app.id, catalogueId: app.id, name: app.name,
    role: isMiniApp(app.id) ? "mini-app" : "platform", lifecycle: "active",
    source, summary: app.description, sourceRepository: repository,
    site: app.id === "paperwork" ? paperwork.origin : "standalone" in app ? app.standalone : app.href,
    delivery: mount ? "standalone-and-mounted" : "standalone",
    mount: mount && { path: app.href, revision: mount.commit },
  };
});

const hosted = [spinDiscovery, topNine].map((app): ProjectContext => ({
  id: app.id, catalogueId: app.id, name: app.name, summary: app.description,
  lifecycle: "active", role: "mini-app", delivery: "composer",
  sourceRepository: "loftwah/app-composer",
  source: `https://github.com/loftwah/app-composer/blob/main/src/pages/${app.id}.astro`,
  site: new URL(app.href, "https://maestro.loftwah.com").href,
}));

const additional: ProjectContext[] = [
  { id: "woodhouse", name: "Woodhouse", role: "reference", lifecycle: "reference",
    summary: "The preceding software factory and public record of Loftwah projects and their delivery evidence.",
    site: "https://woodhouse.loftwah.com/", source: "https://woodhouse.loftwah.com/" },
  { id: "prints-desktop", name: "Prints Desktop", role: "support", lifecycle: "active", repository: "loftwah/prints-desktop",
    summary: "Compare image versions, preserve originals, and work with a Prints library from a local desktop app.",
    site: "https://prints.loftwah.com/", source: "https://github.com/loftwah/prints-desktop" },
  { id: "fastfingaz", name: "Fastfingaz", role: "support", lifecycle: "active", repository: "loftwah/fastfingaz",
    summary: "A local Chrome extension for measuring composition speed while writing in ChatGPT.",
    source: "https://github.com/loftwah/fastfingaz" },
  { id: "creator-hub-guestbook", name: "Creator Hub guestbook", role: "reference", lifecycle: "reference", repository: "loftwah/creator-hub-guestbook",
    summary: "The independent fictional guestbook built for the Creator Hub walkthrough.",
    source: "https://github.com/loftwah/creator-hub-guestbook" },
  { id: "creator-hub-showcase", name: "Creator Hub profile", role: "reference", lifecycle: "reference", repository: "loftwah/creator-hub-showcase",
    summary: "The independent fictional Linkarooie profile built for the Creator Hub walkthrough.",
    source: "https://github.com/loftwah/creator-hub-showcase" },
  { id: "tinnitus-lab", name: "Tinnitus Lab", role: "reference", lifecycle: "reference",
    summary: "An interactive care-between-appointments research example built around fictional hearing observations.",
    site: "https://composer.loftwah.com/tinnitus-lab/", source: "https://composer.loftwah.com/articles/tinnitus-lab" },
];

const enabledRepositories = new Set([
  "loftwah/app-composer-guestbook", "loftwah/app-composer-showcase", "loftwah/composer-media-studio",
  "loftwah/app-composer-paperwork", "loftwah/app-composer-ldraw", "loftwah/app-composer-linkcheck",
  "loftwah/app-composer-hello", "loftwah/app-composer-launch-kit", "loftwah/app-composer-state",
]);

export const projectMapInventory: readonly ProjectContext[] = [
  ...portfolio, ...hosted,
  ...catalogue.map(project => ({
    ...project,
    repository: project.sourceRepository && enabledRepositories.has(project.sourceRepository)
      ? project.sourceRepository : undefined,
  })),
  ...additional.map(project => ({ ...project, sourceRepository: project.repository })),
];

export function projectMapInventoryRead(project?: string) {
  const projects = project === undefined ? projectMapInventory : projectMapInventory.filter(({ id }) => id === project);
  return { version: "composer.project-context/1", projects } as const;
}
