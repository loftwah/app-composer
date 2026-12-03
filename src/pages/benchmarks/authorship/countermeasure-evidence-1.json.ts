import type { APIRoute } from "astro";
import corpus from "../../../../benchmarks/authorship/countermeasure-1-corpus.json";
import results from "../../../../benchmarks/authorship/countermeasure-1.json";
import review from "../../../../benchmarks/authorship/countermeasure-1-review.json";

export const prerender = true;

export const GET: APIRoute = () => new Response(
  JSON.stringify({ corpus, results, review }, null, 2) + "\n",
  { headers: { "content-type": "application/json; charset=utf-8" } },
);
