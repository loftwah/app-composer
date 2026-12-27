import { z } from "zod";

const id = z.string().regex(/^[a-z0-9-]{6,64}$/);
const revision = z.int().nonnegative();
export const invitationRequest = z
  .object({
    action: z.literal("diagnose"),
    workspace: id,
    resource: id,
  })
  .strict();

export const invitationCapture = z
  .object({
    contract: z.literal(1),
    operation: z.literal("invitation-capacity"),
    capture: z.uuid(),
    observedAt: z.iso.datetime(),
    scope: z
      .object({
        workspace: id,
        account: z.string().regex(/^[a-zA-Z0-9-]{1,80}$/),
        environment: z.string().regex(/^[a-z0-9-]{1,40}$/),
        source: z.string().regex(/^[a-f0-9]{40}$/),
        target: z.literal("https://composer.loftwah.com/guestbook"),
        resource: id,
      })
      .strict(),
    resourceVersion: revision,
    configuration: revision.nullable(),
    invitation: z.enum([
      "open",
      "private",
      "unavailable",
      "paused",
      "closed",
      "full",
    ]),
    pending: z.int().min(0).max(200),
    stored: z.int().min(0).max(200),
    limits: z
      .object({ pending: z.literal(16), stored: z.literal(200) })
      .strict(),
    media: z.enum(["binding-present", "disconnected"]),
  })
  .strict()
  .refine((row) => row.pending <= row.stored);
export type InvitationCapture = z.infer<typeof invitationCapture>;

export function currentCapture(row: InvitationCapture, now = Date.now()) {
  const age = now - Date.parse(row.observedAt);
  return age >= -30000 && age < 600000;
}

// Build all support text from the closed vocabulary. No free text from the
// invitation, incident, developer or attachment is sent to a second reader.
export function supportReport(row: InvitationCapture) {
  const advice = {
    open: "There is room for a contribution. If a visitor still cannot send one, check the invitation type and visitor limits.",
    private:
      "The collection is private or has no active revision. Check publication in Creator stacks.",
    unavailable:
      "A linked source or its configuration is unavailable. Check the original before restoring content.",
    closed:
      "Guest submissions are closed. Check who can contribute in the current settings.",
    paused:
      "Contributions are paused. Review the pause setting before inviting anyone to try again.",
    full:
      row.stored >= row.limits.stored
        ? "The collection is full. Hidden and rejected entries still count. Review storage before inviting anyone to try again."
        : "The pending queue is full. Review pending entries before asking the visitor to retry.",
  };
  return {
    ...row,
    finding: advice[row.invitation],
    reproduce:
      "Open this collection’s current invitation without signing in. Check whether the contribution form is offered. No submission is needed.",
    limitsOfCheck:
      row.media === "disconnected"
        ? "Media storage is disconnected. Individual visitor limits were not checked."
        : "The media binding is present. Individual files and visitor limits were not checked.",
  };
}
export type SupportReport = ReturnType<typeof supportReport>;
export async function reportDigest(report: SupportReport) {
  const bytes = new TextEncoder().encode(JSON.stringify(report));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
