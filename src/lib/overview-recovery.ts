import type { PublicStack } from "./stacks.mjs";
import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { inventoryResource } from "./resource-inventory-contract.ts";
const id = z.string().regex(/^[a-z0-9-]{6,64}$/);
export const savedBook = inventoryResource
  .pick({
    id: true,
    status: true,
    recordedAt: true,
    state: true,
    version: true,
    published: true,
    lastConfirmedOperation: true,
    unfinishedOperation: true,
    bindings: true,
  })
  .extend({
    pages: z
      .array(
        z
          .object({
            slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
            publication: z.number().int().positive(),
            configuration: z.number().int().positive(),
          })
          .strict(),
      )
      .max(600)
      .nullable(),
    revision: z.number().int().positive().nullable(),
    source: z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .nullable(),
    digest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
  })
  .strict();
export type SavedBook = z.infer<typeof savedBook>;
export function publicFacts(
  book: z.infer<typeof inventoryResource>,
  publications: PublicStack[] | null,
): SavedBook {
  const {
    id,
    status,
    recordedAt,
    state,
    version,
    published,
    lastConfirmedOperation,
    unfinishedOperation,
    bindings,
    configuration,
  } = book;
  return {
    id,
    status,
    recordedAt,
    state,
    version,
    published,
    lastConfirmedOperation,
    unfinishedOperation,
    bindings,
    pages: publicationLinks(id, publications),
    revision: configuration?.revision ?? null,
    source: configuration?.source ?? null,
    digest: configuration?.digest ?? null,
  };
}
const received = z
  .object({ resource: id, item: id.nullable(), at: z.iso.datetime() })
  .strict();
export const recentEnquiries = z.array(received).max(5);
export async function readEnquiryReceipts(
  db: D1Database,
  workspace: string,
  account: string,
  environment: string,
) {
  // The app owns review and deletion. Only receipt facts belong in the overview.
  const rows = await db
    .prepare(
      `SELECT e.resource_id AS resource,e.item_id AS item,e.created_at AS at
    FROM creator_enquiry_workflow_runs e JOIN creator_app_resources r
    ON e.workspace_id=r.workspace_id AND e.resource_id=r.id AND e.account_id=r.account_id
    AND e.environment=r.environment AND e.target=r.target
    WHERE e.workspace_id=? AND e.account_id=? AND e.environment=?
    AND r.app='guestbook' AND r.state='ready'
    ORDER BY e.created_at DESC, e.id LIMIT 5`,
    )
    .bind(workspace, account, environment)
    .all();
  return recentEnquiries.parse(rows.results);
}
export function maintenanceAddress(
  book: SavedBook,
  binding: SavedBook["bindings"][number],
  workspace: string,
  environment: string,
) {
  const params = new URLSearchParams({
    workspace,
    environment,
    app: "guestbook",
    stack: binding.stackId,
    instance: binding.instanceId,
    resource: book.id,
  });
  return "/_emdash/admin/plugins/composer-stacks/maintenance?" + params;
}

export function publicationLinks(
  book: string,
  publications: PublicStack[] | null,
) {
  return (
    publications?.flatMap((page) =>
      page.document.instances.flatMap((item) =>
        item.visible && item.app === "guestbook" && item.resource?.id === book
          ? [
              {
                slug: page.slug,
                publication: page.revision,
                configuration: item.resource.configurationRevision,
              },
            ]
          : [],
      ),
    ) ?? null
  );
}
