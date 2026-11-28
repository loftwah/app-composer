import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { hasDesignCapture, storedDesignCapture } from "../lib/design-review-captures";
import press from "../data/decision-art/press.jpg?inline";
import signal from "../data/decision-art/signal.jpg?inline";
import parts from "../data/decision-art/parts.jpg?inline";

export const prerender = false;

const posters = new Map(Object.entries({ press, signal, parts }));
const inlineCaptures = import.meta.glob("../data/decision-art/capture/*.webp", {
  eager: true,
  import: "default",
  query: "?inline",
}) as Record<string, string>;
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

type ReviewBucket = {
  get(key: string): Promise<{
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
  } | null>;
};

export const GET: APIRoute = async ({ locals, params }) => {
  if (locals.user?.role !== 50)
    return new Response(null, { status: 404, headers });
  const id = params.id ?? "";
  const digest = id.startsWith("capture-") ? id.slice("capture-".length) : "";
  const stored = storedDesignCapture(digest);
  if (stored) {
    const media = (env as unknown as { MEDIA?: ReviewBucket }).MEDIA;
    if (!media) return new Response(null, { status: 503, headers });
    const object = await media.get(stored);
    if (!object || object.httpMetadata?.contentType !== "image/webp")
      return new Response(null, { status: 404, headers });
    return new Response(object.body, {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  }
  const capture = hasDesignCapture(digest)
    ? inlineCaptures[`../data/decision-art/capture/${digest}.webp`]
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
