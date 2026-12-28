import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { questionsApi } from "../../../lib/questions-store.ts";
export const ALL: APIRoute = ({ request, params }) =>
  questionsApi(
    request,
    env as unknown as Parameters<typeof questionsApi>[1],
    params.key ?? "",
  );
