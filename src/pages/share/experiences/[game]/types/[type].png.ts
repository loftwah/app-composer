import type { APIRoute } from "astro";
import { initWasm } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm?module";
import font from "../../../../../assets/fonts/SpaceGrotesk.ttf.bin";
import { shareImageReady } from "../../../../../lib/share-image-ready.ts";
import { renderInsightCard } from "../../../../../lib/insight-card-render.ts";
import { personaPlate, personaPlateSvg } from "../../../../../lib/persona-plate.ts";

export const GET: APIRoute = async ({ params }) => {
  const plate = personaPlate(params.game ?? "", params.type ?? "");
  if (!plate) return new Response("Unknown quiz type", {status: 404});
  await shareImageReady(() => initWasm(wasm));
  const bytes = renderInsightCard(personaPlateSvg(plate), new Uint8Array(font));
  return new Response(bytes, {headers: {
    "Content-Type": "image/png",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=3600",
  }});
};
