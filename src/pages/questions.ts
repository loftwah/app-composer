import type { APIRoute } from "astro";
import html from "../miniapps/questions/public/index.html?raw";
export const GET: APIRoute = () =>
  new Response(html.replaceAll('="./', '="/questions/'), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, noarchive",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://composer.loftwah.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
