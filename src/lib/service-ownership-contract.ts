import { z } from "zod";

const note = (max = 180) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f]*$/);
const member = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const serviceId = z
  .string()
  .regex(/^(resource|grant|stack|workflow):[A-Za-z0-9_-]{1,128}$/);
const optional = note().default("");
const version = z.number().int().nonnegative();
export const serviceAssignment = z
  .object({
    primary: member,
    deputy: member.nullable(),
    team: note(80).min(1),
    escalation: note().min(1),
    runbook: note(300)
      .refine((value) => {
        if (!value) return true;
        const url = URL.parse(value);
        return (
          !!url &&
          url.protocol === "https:" &&
          !url.username &&
          !url.password &&
          !/[?#]/.test(value)
        );
      })
      .default(""),
    purpose: optional,
    criticality: optional,
    costCentre: optional,
    sensitivity: optional,
    dependencies: z
      .array(serviceId)
      .max(8)
      .refine((ids) => new Set(ids).size === ids.length),
    uncertainty: optional,
    handover: z
      .object({
        id: serviceId,
        version: version.positive(),
        evidence: z.string().min(1).max(4096),
      })
      .strict()
      .optional(),
    lifecycle: z.enum(["active", "conflict", "retired", "disconnected"]),
  })
  .strict();

export const ownershipChange = z
  .object({
    action: z.literal("assign"),
    workspace: z.string().regex(/^[a-z0-9-]{6,64}$/),
    id: serviceId,
    accessRevision: version.positive(),
    version,
    evidence: z.string().min(1).max(4096),
    reason: note(240).min(1),
    assignment: serviceAssignment,
  })
  .strict();

const role = z.enum(["owner", "editor", "viewer"]);
const history = z.object({
  version,
  actor: z.string(),
  at: z.string(),
  assignment: serviceAssignment,
  reason: z.string(),
  evidence: z.string().optional(),
});
const serviceRecord = z.object({
  id: serviceId,
  source: z.enum(["grant", "resource", "stack", "workflow"]),
  bound: z.array(serviceId).optional(),
  observedRevision: version.nullable().optional(),
  observedAt: z.string().nullable().optional(),
  app: z.string(),
  account: z.string(),
  environment: z.string(),
  kind: z.string(),
  target: z.string(),
  state: z.string(),
  evidence: z.string(),
  version,
  bindings: z.array(z.string()),
  rolePack: z.string().nullable(),
  grantRoles: z.object({ primary: z.string(), deputy: z.string() }).nullable(),
  status: z.enum([
    "current",
    "individual",
    "orphan",
    "conflict",
    "retired",
    "disconnected",
  ]),
  reason: z.string(),
  assignment: serviceAssignment.nullable(),
  history: z.array(history),
});
export const serviceCatalogue = z.object({
  ok: z.literal(true),
  viewerId: z.string().min(1),
  workspace: z.string(),
  role,
  accessRevision: version,
  members: z.array(z.object({ id: z.string(), name: z.string(), role })),
  services: z.array(serviceRecord),
});
export type ServiceAssignment = z.infer<typeof serviceAssignment>;
export type ServiceRecord = z.infer<typeof serviceRecord>;
export type ServiceCatalogue = z.infer<typeof serviceCatalogue>;

// Recorded bindings are maintained by the stack editor. An assignment cannot
// silently detach one by removing the same service from its manual links.
export function serviceDependencies(service: ServiceRecord) {
  return [
    ...new Set([
      ...(service.assignment?.dependencies ?? []),
      ...(service.bound ?? []),
    ]),
  ];
}
