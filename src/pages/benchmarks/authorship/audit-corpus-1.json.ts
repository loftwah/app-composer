import type { APIRoute } from "astro";
import corpus from "../../../../benchmarks/authorship/audit-1-corpus.json?raw";

export const prerender = true;

export const GET: APIRoute = () => new Response(
  corpus,
  { headers: { "content-type": "application/json; charset=utf-8" } },
);
