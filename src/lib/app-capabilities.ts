// Composer's verified, read-only capability catalogue. An entry describes an
// operation the app already supports; it never grants permission, executes code
// or carries a credential. Optional app-owned declarations are validated by
// scripts/validate-app-manifest.mjs and remain additive to this catalogue.
import { validateCapabilityOperation } from "../../scripts/lib/app-capability-declaration.mjs";
import composition from "../../composition.lock.json" with { type: "json" };
import { apps, topNine } from "./apps.ts";

export const capabilitiesVersion = 1;
export const capabilitiesReviewed = "2026-12-15";

export type CapabilityKind = "read" | "effect";
export type CapabilityAvailability =
  | "public"
  | "guest-invitation"
  | "owner-scope"
  | "local";

export interface CapabilityOperation {
  name: string;
  description: string;
  kind: CapabilityKind;
  method: "GET" | "POST";
  path: string;
  availability: CapabilityAvailability;
  requires: string[];
  confirmation: boolean;
  verified: string;
}

export interface AppCapabilities {
  id: string;
  name: string;
  origin: string;
  repository: string;
  status: "verified" | "limited";
  storage: "app-owned" | "browser-local" | "none";
  ui: string;
  guides: { label: string; href: string }[];
  operations: CapabilityOperation[];
}

const appKeys = [
  "id",
  "name",
  "origin",
  "repository",
  "status",
  "storage",
  "ui",
  "guides",
  "operations",
];

function text(value: unknown, max: number, label: string) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw new Error("Capability " + label + " must be short readable text");
  return value.trim();
}

function exactKeys(value: object, keys: string[], label: string) {
  const actual = Object.keys(value).sort().join(",");
  const expected = [...keys].sort().join(",");
  if (actual !== expected)
    throw new Error("Capability " + label + " has unsupported fields");
}

/** Validates the catalogue shape; it does not grant anything it describes. */
export function validateCapabilities(value: AppCapabilities[]) {
  if (!Array.isArray(value) || !value.length)
    throw new Error("Capability catalogue is empty");
  const known = new Set<string>([...apps, topNine].map((app) => app.id));
  const ids = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw new Error("Capability app must be an object");
    exactKeys(entry, appKeys, "app");
    if (!known.has(entry.id))
      throw new Error("Capability app is not in the shipped library: " + entry.id);
    if (ids.has(entry.id))
      throw new Error("Capability app is repeated: " + entry.id);
    ids.add(entry.id);
    text(entry.name, 80, "app name");
    const origin = new URL(text(entry.origin, 2048, "origin"));
    if (origin.protocol !== "https:" || origin.username || origin.password)
      throw new Error("Capability origin must be public HTTPS");
    if (!/^https:\/\/github\.com\/[a-z0-9-]+\/[a-z0-9-]+$/.test(entry.repository))
      throw new Error("Capability repository must be an exact GitHub URL");
    if (!["verified", "limited"].includes(entry.status))
      throw new Error("Capability status is unsupported");
    if (!["app-owned", "browser-local", "none"].includes(entry.storage))
      throw new Error("Capability storage is unsupported");
    if (!entry.ui.startsWith("/") && !entry.ui.startsWith("https://"))
      throw new Error("Capability UI must be a supported link");
    if (!Array.isArray(entry.guides) || entry.guides.length > 3)
      throw new Error("Capability guides must be bounded");
    for (const guide of entry.guides) {
      exactKeys(guide, ["label", "href"], "guide");
      text(guide.label, 60, "guide label");
      if (!guide.href.startsWith("/") && !guide.href.startsWith("https://"))
        throw new Error("Capability guide must be a supported link");
    }
    if (!Array.isArray(entry.operations) || entry.operations.length > 8)
      throw new Error("Capability operations must be bounded");
    const names = new Set<string>();
    for (const [index, item] of entry.operations.entries()) {
      validateCapabilityOperation(item, index);
      if (names.has(item.name))
        throw new Error("Capability operation is repeated: " + item.name);
      names.add(item.name);
    }
  }
  // A credential or secret field never belongs in a public catalogue.
  if (/(?:"[^"]*(?:secret|password|api[_-]?key|authorization)[^"]*"\s*:)/i.test(JSON.stringify(value)))
    throw new Error("Capability catalogue must not carry credentials");
  return value;
}

const catalogue: AppCapabilities[] = [
  {
    id: "linkcheck",
    name: "Link Check",
    origin: "https://share.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-linkcheck",
    status: "verified",
    storage: "none",
    ui: "https://share.loftwah.com",
    guides: [
      { label: "Product guide", href: "/for/developer" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-linkcheck" },
    ],
    operations: [
      {
        name: "inspect-page",
        description:
          "Read one public HTTPS page and return bounded metadata, icon, share-image and discovery findings. Raw HTML only.",
        kind: "read",
        method: "POST",
        path: "/api/inspect",
        availability: "public",
        requires: ["public-https-url"],
        confirmation: false,
        verified: "2026-11-06",
      },
      {
        name: "read-health",
        description:
          "Read public liveness and the exact deployed source revision. It does not query storage or prove a user journey.",
        kind: "read",
        method: "GET",
        path: "/healthz",
        availability: "public",
        requires: ["none"],
        confirmation: false,
        verified: "2026-11-06",
      },
    ],
  },
  {
    id: "guestbook",
    name: "Here / there",
    origin: "https://guestbook.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-guestbook",
    status: "verified",
    storage: "app-owned",
    ui: "https://guestbook.loftwah.com",
    guides: [
      { label: "Contribution contract", href: "/docs" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-guestbook" },
    ],
    operations: structuredClone(
      composition.apps.find(app => app.id === "guestbook")?.manifest.agentCapabilities?.operations,
    ) as CapabilityOperation[],
  },
  {
    id: "showcase",
    name: "Linkarooie",
    origin: "https://showcase.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-showcase",
    status: "verified",
    storage: "app-owned",
    ui: "https://showcase.loftwah.com",
    guides: [
      { label: "Profile settings", href: "/docs" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-showcase" },
    ],
    operations: [
      {
        name: "read-public-profile",
        description:
          "Read one explicitly published profile snapshot. Draft profile edits and owner configuration stay private.",
        kind: "read",
        method: "GET",
        path: "/p/:handle/",
        availability: "public",
        requires: ["none"],
        confirmation: false,
        verified: "2026-11-06",
      },
    ],
  },
  {
    id: "ldraw",
    name: "LDraw",
    origin: "https://ldraw.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-ldraw",
    status: "limited",
    storage: "browser-local",
    ui: "https://ldraw.loftwah.com",
    guides: [
      { label: "Editable diagram workflow", href: "/ldraw" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-ldraw" },
    ],
    operations: [],
  },
  {
    id: "paperwork",
    name: "Paperwork",
    origin: "https://paperwork.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-paperwork",
    status: "verified",
    storage: "browser-local",
    ui: "https://paperwork.loftwah.com",
    guides: [
      { label: "Product guide", href: "/paperwork" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-paperwork" },
    ],
    operations: [],
  },
  {
    id: "state",
    name: "Carry / forward",
    origin: "https://ai.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-state",
    status: "limited",
    storage: "browser-local",
    ui: "https://ai.loftwah.com",
    guides: [
      { label: "Fictional-only boundary", href: "/state" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-state" },
    ],
    operations: [],
  },
  {
    id: "launch-kit",
    name: "Launch Kit",
    origin: "https://composer-launch-kit.loftwah.workers.dev",
    repository: "https://github.com/loftwah/app-composer-launch-kit",
    status: "verified",
    storage: "browser-local",
    ui: "https://composer-launch-kit.loftwah.workers.dev",
    guides: [
      { label: "Package and adoption", href: "/launch-kit" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-launch-kit" },
    ],
    operations: [],
  },
  {
    id: "hello",
    name: "Hello World",
    origin: "https://ready.loftwah.com",
    repository: "https://github.com/loftwah/app-composer-hello",
    status: "limited",
    storage: "none",
    ui: "https://ready.loftwah.com",
    guides: [
      { label: "First-deployment journey", href: "/ready" },
      { label: "Independent source", href: "https://github.com/loftwah/app-composer-hello" },
    ],
    operations: [],
  },
  {
    id: "top-nine",
    name: "Your Top Nine",
    origin: "https://composer.loftwah.com",
    repository: "https://github.com/loftwah/app-composer",
    status: "limited",
    storage: "app-owned",
    ui: "/top-nine",
    guides: [{ label: "Top Nine editor", href: "/top-nine" }],
    operations: [
      {
        name: "read-public-edition",
        description: "Read a current public board using the exact link its owner shared.",
        kind: "read",
        method: "GET",
        path: "/share/top-nine/:key/:revision",
        availability: "public",
        requires: ["public-edition-link"],
        confirmation: false,
        verified: "2026-12-28",
      },
      {
        name: "review-top-nine",
        description: "Review the current and previous editions in the signed-in owner panel.",
        kind: "read",
        method: "GET",
        path: "/_emdash/api/plugins/composer-stacks/topNineRead",
        availability: "owner-scope",
        requires: ["interactive-session", "workspace-owner"],
        confirmation: false,
        verified: "2026-12-28",
      },
      {
        name: "manage-top-nine",
        description: "Publish, unlist or delete a reviewed board in the signed-in owner panel.",
        kind: "effect",
        method: "POST",
        path: "/_emdash/api/plugins/composer-stacks/topNineWrite",
        availability: "owner-scope",
        requires: ["interactive-session", "workspace-owner", "reviewed-revision"],
        confirmation: true,
        verified: "2026-12-28",
      },
    ],
  },
];

export const appCapabilities = validateCapabilities(catalogue);
