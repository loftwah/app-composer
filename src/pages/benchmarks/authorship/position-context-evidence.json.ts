import type { APIRoute } from "astro";
import evidence from "../../../../benchmarks/authorship/position-context-evidence.json?raw";

export const prerender = true;

export const GET: APIRoute = () => new Response(
  evidence,
  { headers: { "content-type": "application/json; charset=utf-8" } },
);
