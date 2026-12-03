import type { APIRoute } from "astro";
import article from "../../../benchmarks/authorship/film-article.md?raw";
import { maestroAuthorship } from "../../lib/maestro-authorship.mjs";
import { publicPageCanonical } from "../../lib/public-pages.mjs";

const canonical = publicPageCanonical(maestroAuthorship.path);
const body = article.replace(/\]\((\/campaign\/[^)]+|#[^)]+)\)/g, (_, target: string) =>
  `](${new URL(target, canonical).href})`,
);

export const prerender = true;

export const GET: APIRoute = () => new Response(
  `# I was wrong about AI detectors\n\nDean Lofts (Loftwah) · [Film and evidence](${canonical.href})\n\n${body}`,
  {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": 'attachment; filename="maestro-authorship-research.md"',
    },
  },
);
