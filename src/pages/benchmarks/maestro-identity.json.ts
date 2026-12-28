import type { APIRoute } from "astro";
import { identityResults } from "../../lib/maestro-identity.ts";

export const prerender = true;
export const GET: APIRoute = () => Response.json(identityResults);
