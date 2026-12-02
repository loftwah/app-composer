import type { APIRoute } from "astro";
import essay from "../../../../components/second-impression/thursday.md?raw";

export const GET: APIRoute = () =>
  new Response(essay, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
