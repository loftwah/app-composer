import type { APIRoute } from "astro";
import { designReviewCapture } from "../lib/design-review-captures";
import press from "../data/decision-art/press.jpg?inline";
import signal from "../data/decision-art/signal.jpg?inline";
import parts from "../data/decision-art/parts.jpg?inline";

export const prerender = false;

const posters = new Map(Object.entries({ press, signal, parts }));
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export const GET: APIRoute = async ({ locals, params }) => {
  if (locals.user?.role !== 50)
    return new Response(null, { status: 404, headers });
  const id = params.id ?? "";
  const capture = id.startsWith("capture-")
    ? designReviewCapture(id.slice("capture-".length))
    : undefined;
  const source = capture ?? posters.get(id);
  if (!source) return new Response(null, { status: 404, headers });
  const data = await fetch(source);
  return new Response(data.body, {
    headers: {
      ...headers,
      "Content-Type": capture ? "image/webp" : "image/jpeg",
    },
  });
};
