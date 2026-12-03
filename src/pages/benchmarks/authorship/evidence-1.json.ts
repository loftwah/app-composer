import type { APIRoute } from "astro";
import protocol from "../../../../benchmarks/authorship/pilot.json";
import corpus from "../../../../benchmarks/authorship/corpus.json";
import results from "../../../../benchmarks/authorship/results.json";
import repeat from "../../../../benchmarks/authorship/repeat.json";
import qualityReview from "../../../../benchmarks/authorship/quality-review.json";

export const prerender = true;

export const GET: APIRoute = () => new Response(
  JSON.stringify({ protocol, corpus, results, repeat, qualityReview }, null, 2) + "\n",
  { headers: { "content-type": "application/json; charset=utf-8" } },
);
