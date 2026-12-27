import type { APIRoute } from "astro";
import { initWasm } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm?module";
import fontBuffer from "../../../assets/fonts/SpaceGrotesk.ttf.bin";
import { opportunityRoundup } from "../../../lib/opportunity-roundup";
import { opportunities } from "../../../lib/opportunities";
import {
  opportunityCard,
  opportunityCardSvg,
} from "../../../lib/opportunity-card";
import { portfolioCardFormat } from "../../../lib/portfolio-card-formats";
import { shareImageReady } from "../../../lib/share-image-ready";
import {
  insightTextMeasure,
  renderInsightCard,
} from "../../../lib/insight-card-render";

const font = new Uint8Array(fontBuffer);
export const GET: APIRoute = async ({ params, url, request }) => {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const item = opportunities().find((entry) => entry.id === params.id);
  const now = Date.now();
  const card =
    params.id === "roundup"
      ? opportunityRoundup(url.searchParams, now)?.card
      : item && opportunityCard(item, now);
  if (!card) return new Response(null, { status: 404, headers });
  const format = portfolioCardFormat(url.searchParams.get("format"));
  if (!format || url.searchParams.getAll("format").length > 1)
    return new Response(null, { status: 400, headers });
  if (request.method === "HEAD")
    return new Response(null, {
      headers: { ...Object.fromEntries(headers), "Content-Type": "image/png" },
    });
  try {
    await shareImageReady(() => initWasm(wasm));
    const svg = opportunityCardSvg(card, format, insightTextMeasure(font));
    const bytes = renderInsightCard(svg, font);
    headers.set("Content-Type", "image/png");
    return new Response(bytes, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
};
export const HEAD = GET;
