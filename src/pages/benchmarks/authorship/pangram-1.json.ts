import type { APIRoute } from "astro";
import receipt from "../../../../benchmarks/authorship/pangram-1.json";

export const prerender = true;

export const GET: APIRoute = () => new Response(
  JSON.stringify(receipt, null, 2) + "\n",
  { headers: { "content-type": "application/json; charset=utf-8" } },
);
