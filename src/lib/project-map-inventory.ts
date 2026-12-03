import inventory from "../../docs/portfolio/woodhouse-inventory-20261116.json" with { type: "json" };

type ProjectContext = {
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
    id: entry.id,
    name: entry.id === "app-composer" ? "Maestro" : entry.name,
    summary: entry.summary,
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

const connectedPurpose: Record<string, string> = {
  guestbook: "Collect visitor photos and messages in a moderated guestbook.",
  showcase: "Curate links, projects and approved guestbook photos for publication.",
  "media-studio": "Organise source media, make images and films, and approve publication in an independent workspace.",
};

const connected = inventory.connected.flatMap((entry): ProjectContext[] => {
  const summary = connectedPurpose[entry.id];
  const repository = publicRepository(entry.repository);
  return summary && repository ? [{
    id: entry.id,
    name: entry.name,
    summary,
    lifecycle: "active",
    source: `https://github.com/${repository}`,
    site: entry.live?.url,
    repository,
  }] : [];
});

const additional: ProjectContext[] = [
  { id: "woodhouse", name: "Woodhouse", lifecycle: "reference",
    summary: "The preceding software factory and public record of Loftwah projects and their delivery evidence.",
    site: "https://woodhouse.loftwah.com/", source: "https://woodhouse.loftwah.com/" },
  { id: "prints-desktop", name: "Prints Desktop", lifecycle: "active", repository: "loftwah/prints-desktop",
    summary: "Compare image versions, preserve originals, and work with a Prints library from a local desktop app.",
    site: "https://prints.loftwah.com/", source: "https://github.com/loftwah/prints-desktop" },
  { id: "fastfingaz", name: "Fastfingaz", lifecycle: "active", repository: "loftwah/fastfingaz",
    summary: "A local Chrome extension for measuring composition speed while writing in ChatGPT.",
    source: "https://github.com/loftwah/fastfingaz" },
  { id: "paperwork", name: "Paperwork", lifecycle: "active", repository: "loftwah/app-composer-paperwork",
    summary: "Fill PDF forms, draw and add visual signatures from the browser without uploading the document.",
    site: "https://paperwork.loftwah.com/", source: "https://github.com/loftwah/app-composer-paperwork" },
  { id: "ldraw", name: "LDraw", lifecycle: "active", repository: "loftwah/app-composer-ldraw",
    summary: "Make drawings and diagrams in a browser-local Excalidraw workspace.",
    site: "https://composer.loftwah.com/ldraw", source: "https://github.com/loftwah/app-composer-ldraw" },
  { id: "link-check", name: "Link Check", lifecycle: "active", repository: "loftwah/app-composer-linkcheck",
    summary: "Inspect where a public link leads and review its search and sharing metadata.",
    site: "https://share.loftwah.com/", source: "https://github.com/loftwah/app-composer-linkcheck" },
  { id: "hello", name: "Hello World", lifecycle: "reference", repository: "loftwah/app-composer-hello",
    summary: "An independent starter and the deployment reference for the Get Ready journey.",
    site: "https://ready.loftwah.com/", source: "https://github.com/loftwah/app-composer-hello" },
  { id: "launch-kit", name: "Launch Kit", lifecycle: "active", repository: "loftwah/app-composer-launch-kit",
    summary: "Turn local artwork into icons, PWA assets and social images, with optional adoption into a Composer draft.",
    site: "https://composer.loftwah.com/launch-kit", source: "https://github.com/loftwah/app-composer-launch-kit" },
  { id: "carry-forward", name: "Carry / forward", lifecycle: "reference", repository: "loftwah/app-composer-state",
    summary: "A fictional-data demonstration of encrypted, portable assistant context.",
    site: "https://ai.loftwah.com/", source: "https://github.com/loftwah/app-composer-state" },
  { id: "creator-hub-guestbook", name: "Creator Hub guestbook", lifecycle: "reference", repository: "loftwah/creator-hub-guestbook",
    summary: "The independent fictional guestbook built for the Creator Hub walkthrough.",
    source: "https://github.com/loftwah/creator-hub-guestbook" },
  { id: "creator-hub-showcase", name: "Creator Hub profile", lifecycle: "reference", repository: "loftwah/creator-hub-showcase",
    summary: "The independent fictional Linkarooie profile built for the Creator Hub walkthrough.",
    source: "https://github.com/loftwah/creator-hub-showcase" },
  { id: "tinnitus-lab", name: "Tinnitus Lab", lifecycle: "reference",
    summary: "An interactive care-between-appointments research example built around fictional hearing observations.",
    site: "https://composer.loftwah.com/tinnitus-lab/", source: "https://composer.loftwah.com/articles/tinnitus-lab" },
];

export const projectMapInventory: readonly ProjectContext[] = [...portfolio, ...connected, ...additional];

export function projectMapInventoryRead(project?: string) {
  const projects = project === undefined ? projectMapInventory : projectMapInventory.filter(({ id }) => id === project);
  return { version: "composer.project-context/1", projects } as const;
}
