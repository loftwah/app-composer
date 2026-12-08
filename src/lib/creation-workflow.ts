import { z } from "zod";

// A creation record is deliberately provider- and medium-neutral. The same
// source beat can become a sketch, a lesson, a game cue or an evaluation case;
// the destination and output format live on the revision, not in shared rules.
export const creationRoles = ["creator", "collaborator", "other", "assistant", "mixed"] as const;
export const creationOrigins = ["x", "chatgpt", "project", "transcript", "synthetic", "media"] as const;
export const creationUses = ["exact", "adapt", "context"] as const;
export const creationDurations = ["private", "internal", "public"] as const;

const isoDate = z.string().datetime({ offset: true });
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/);

export const creationSource = z.strictObject({
  id,
  workspace: id,
  title: z.string().trim().min(1).max(160),
  author: z.string().trim().min(1).max(120),
  role: z.enum(creationRoles),
  origin: z.enum(creationOrigins),
  capturedAt: isoDate,
  url: z.url().optional(),
  text: z.string().max(20_000).optional(),
  distillation: z.string().trim().max(4_000).optional(),
  context: z.string().trim().min(1).max(4_000),
  use: z.enum(creationUses),
  visibility: z.enum(creationDurations),
  correctionOf: id.optional(),
}).superRefine((value, ctx) => {
  if (!value.text && !value.distillation) {
    ctx.addIssue({ code: "custom", message: "A source needs text or a permission-safe distillation." });
  }
  if (value.role === "other" && value.use === "exact" && value.visibility !== "public") {
    ctx.addIssue({ code: "custom", message: "Another person's exact words need a public source or an adaptation." });
  }
});
export type CreationSource = z.infer<typeof creationSource>;

export const creationOutput = z.strictObject({
  kind: z.enum(["video", "still", "audio", "copy", "captions", "prompt", "diagram", "exercise"]),
  href: z.string().trim().min(1).max(500),
  label: z.string().trim().min(1).max(120),
  version: z.string().trim().min(1).max(80),
  bytes: z.number().int().nonnegative().optional(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type CreationOutput = z.infer<typeof creationOutput>;

export const creationRevision = z.strictObject({
  revision: z.number().int().positive(),
  parent: z.number().int().positive().nullable(),
  createdAt: isoDate,
  treatment: z.string().trim().min(1).max(4_000),
  format: z.string().trim().min(1).max(80),
  sourceIds: z.array(id).max(40),
  revealAt: z.number().min(0).max(600).optional(),
  cueAt: z.number().min(0).max(600).optional(),
  changeNote: z.string().trim().min(1).max(1_000),
  judgement: z.enum(["none", "agent", "owner", "viewer"]),
  outputs: z.array(creationOutput).max(30),
});
export type CreationRevision = z.infer<typeof creationRevision>;

export const creationPlacement = z.strictObject({
  destination: z.string().trim().min(1).max(120),
  href: z.string().trim().min(1).max(500),
  state: z.enum(["preview", "verified", "blocked", "queued", "exception"]),
  owner: z.string().trim().min(1).max(160),
  note: z.string().trim().min(1).max(1_000),
  verifiedAt: isoDate.optional(),
});
export type CreationPlacement = z.infer<typeof creationPlacement>;

export const creationProject = z.strictObject({
  id,
  workspace: id,
  title: z.string().trim().min(1).max(160),
  request: z.string().trim().min(1).max(1_000),
  audience: z.string().trim().min(1).max(300),
  destination: z.string().trim().min(1).max(160),
  format: z.string().trim().min(1).max(80),
  sources: z.array(creationSource).min(1).max(80),
  revisions: z.array(creationRevision).min(1).max(80),
  placements: z.array(creationPlacement).max(40),
  createdAt: isoDate,
  updatedAt: isoDate,
}).superRefine((value, ctx) => {
  const sources = new Set<string>();
  for (const source of value.sources) {
    if (sources.has(source.id)) ctx.addIssue({ code: "custom", path: ["sources"], message: "Source IDs must be unique." });
    sources.add(source.id);
    if (source.workspace !== value.workspace) {
      ctx.addIssue({ code: "custom", path: ["sources"], message: `Source ${source.id} belongs to another workspace.` });
    }
  }
  const revisions = value.revisions.map((item) => item.revision);
  if (revisions.some((revision, index) => revision !== index + 1)) {
    ctx.addIssue({ code: "custom", path: ["revisions"], message: "Revisions must be contiguous from 1." });
  }
  for (const revision of value.revisions) {
    const expectedParent = revision.revision === 1 ? null : revision.revision - 1;
    if (revision.parent !== expectedParent) {
      ctx.addIssue({ code: "custom", path: ["revisions"], message: "Each revision keeps the preceding revision as its parent." });
    }
    for (const sourceId of revision.sourceIds) {
      if (!sources.has(sourceId)) {
        ctx.addIssue({ code: "custom", path: ["revisions"], message: `Revision ${revision.revision} uses an unknown source.` });
      }
    }
  }
});
export type CreationProject = z.infer<typeof creationProject>;

export const creationRequest = z.strictObject({
  workspace: id,
  request: z.string().trim().min(1).max(1_000),
  audience: z.string().trim().min(1).max(300),
  destination: z.string().trim().min(1).max(160),
  format: z.string().trim().min(1).max(80),
});
export type CreationRequest = z.infer<typeof creationRequest>;

export const creationReadRequest = z.strictObject({ id });
export const creationBriefRequest = z.strictObject({
  id,
  revision: z.number().int().positive().optional(),
});
export const creationSaveRequest = z.strictObject({
  id,
  requestId: z.uuid(),
  revision: z.number().int().nonnegative(),
  project: creationProject,
});
export const creationRetimeRequest = z.strictObject({
  id,
  requestId: z.uuid(),
  revision: z.number().int().positive(),
  revealAt: z.number().min(0).max(600),
});

type SourceLedgerEntry = {
  id: string;
  title: string;
  author: string;
  role: CreationSource["role"];
  origin: CreationSource["origin"];
  use: CreationSource["use"];
  visibility: CreationSource["visibility"];
  href?: string;
  exactText?: string;
  distillation?: string;
  withheld: boolean;
};

const label = (source: CreationSource) => {
  const role = source.role === "other" ? "OTHER AUTHOR — not the creator"
    : source.role === "assistant" ? "ASSISTANT TEXT — context, not authored source"
      : source.role === "mixed" ? "MIXED / UNVERIFIED ATTRIBUTION"
        : source.role === "collaborator" ? "COLLABORATOR" : "CREATOR";
  return `${role} · ${source.use.toUpperCase()}${source.visibility === "private" ? " · PRIVATE CONTEXT" : ""}`;
};

/** Build the portable production brief another agent can act on without the raw archive. */
export function buildCreationBrief(project: CreationProject, revisionNumber?: number) {
  const parsed = creationProject.parse(project);
  const revision = parsed.revisions.find((item) => item.revision === (revisionNumber ?? parsed.revisions.at(-1)!.revision));
  if (!revision) throw new Error("Choose a retained revision.");
  const selected = parsed.sources.filter((source) => revision.sourceIds.includes(source.id));
  const ledger: SourceLedgerEntry[] = selected.map((source) => {
    const canCarryExact = source.visibility === "public" && source.use !== "context";
    const exactText = canCarryExact ? source.text : undefined;
    const distillation = source.distillation ?? (source.visibility === "public" ? undefined : undefined);
    return {
      id: source.id, title: source.title, author: source.author, role: source.role,
      origin: source.origin, use: source.use, visibility: source.visibility,
      ...(source.url && { href: source.url }),
      ...(exactText && { exactText }),
      ...(distillation && { distillation }),
      withheld: !exactText && !distillation,
    };
  });
  const sourceLines = ledger.flatMap((entry) => {
    const source = selected.find((item) => item.id === entry.id)!;
    const lines = [
      `### ${label(source)} · ${entry.title} · ${entry.author}`,
      source.context,
    ];
    if (entry.exactText) lines.push(`Exact source text: “${entry.exactText}”`);
    if (entry.distillation) lines.push(`Permission-safe distillation: ${entry.distillation}`);
    if (entry.withheld) lines.push("Source withheld from this brief. Treat it as unavailable context.");
    if (entry.href) lines.push(`Source: ${entry.href}`);
    return lines;
  });
  const prompt = [
    `Create ${parsed.format} for ${parsed.audience}.`,
    `Destination: ${parsed.destination}.`,
    `Request: ${parsed.request}`,
    "",
    "## Source ledger",
    "Keep the labels. Exact creator words, another person's words, assistant text and new treatment are different evidence.",
    ...sourceLines,
    "",
    "## Treatment",
    revision.treatment,
    "",
    `## Edit contract`,
    `Reveal/cue time: ${revision.revealAt ?? "not timed"}${revision.cueAt !== undefined ? ` / ${revision.cueAt}s` : ""}.`,
    `Change from the previous revision: ${revision.changeNote}`,
    `Recorded judgement: ${revision.judgement}. Do not invent owner or viewer approval.`,
  ].join("\n");
  return { prompt, ledger, revision, selected, withheld: ledger.filter((item) => item.withheld).map((item) => item.id) };
}

/** Add a revision without mutating the retained record. */
export function appendCreationRevision(project: CreationProject, input: Omit<CreationRevision, "revision" | "parent">) {
  const parsed = creationProject.parse(project);
  const revision = parsed.revisions.at(-1)!.revision + 1;
  const next = creationRevision.parse({ ...input, revision, parent: revision - 1 });
  return creationProject.parse({
    ...parsed,
    revisions: [...parsed.revisions, next],
    updatedAt: input.createdAt,
  });
}

/** A public-safe recipe keeps exact text only where its source says it may travel. */
export function portableCreationRecipe(project: CreationProject, revisionNumber?: number) {
  const parsed = creationProject.parse(project);
  const revision = parsed.revisions.find((item) => item.revision === (revisionNumber ?? parsed.revisions.at(-1)!.revision));
  if (!revision) throw new Error("Choose a retained revision.");
  const safeSources = parsed.sources
    .filter((source) => revision.sourceIds.includes(source.id))
    .map((source) => ({
      id: source.id, title: source.title, author: source.author, role: source.role,
      origin: source.origin, capturedAt: source.capturedAt, ...(source.url && { url: source.url }),
      use: source.use, visibility: source.visibility, context: source.context,
      ...(source.visibility === "public" && source.text ? { text: source.text } : {}),
      ...(source.distillation ? { distillation: source.distillation } : {}),
      ...(source.correctionOf ? { correctionOf: source.correctionOf } : {}),
    }));
  return {
    schema: "composer.creation-recipe/1",
    project: {
      id: parsed.id, workspace: parsed.workspace, title: parsed.title, request: parsed.request,
      audience: parsed.audience, destination: parsed.destination, format: parsed.format,
    },
    sources: safeSources,
    revision,
  };
}

/** This is the check the receiving product uses before it can read another workspace. */
export function creationProjectsFor(workspace: string, projects: readonly CreationProject[]) {
  return projects.filter((project) => project.workspace === workspace).map((project) => creationProject.parse(project));
}

/** The edit affordance is a named field, not a re-prompt. */
export function retimeReveal(project: CreationProject, revision: number, revealAt: number, createdAt: string) {
  const parsed = creationProject.parse(project);
  const current = parsed.revisions.find((item) => item.revision === revision);
  if (!current) throw new Error("Choose a retained revision.");
  return appendCreationRevision(parsed, {
    createdAt,
    treatment: current.treatment,
    format: current.format,
    sourceIds: current.sourceIds,
    revealAt,
    ...(current.cueAt !== undefined && { cueAt: current.cueAt }),
    changeNote: `Retimed the reveal from ${current.revealAt ?? "untimed"}s to ${revealAt}s; other treatment fields unchanged.`,
    judgement: "none",
    outputs: current.outputs,
  });
}
