import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import type { R2Bucket } from "@cloudflare/workers-types";
import { shareDownload } from "../../../lib/share-download.ts";

export const GET: APIRoute = ({ params, request }) =>
  shareDownload(
    (env as unknown as { MEDIA: R2Bucket }).MEDIA,
    params.name ?? "",
    request,
  );
export const HEAD = GET;
