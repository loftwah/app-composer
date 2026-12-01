import type { APIRoute } from "astro";
import { contributorSites } from "../../../lib/contributor-sites";
import { publicPageCanonical } from "../../../lib/public-pages.mjs";

const escapeText = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = () => {
  const items = contributorSites.flatMap(site => site.writing.map(post => {
    const link = escapeText(publicPageCanonical(post.url).href);
    return `<item><title>${escapeText(post.title)}</title><link>${link}</link><guid>${link}</guid><dc:creator>${escapeText(site.displayName)} (AI-authored)</dc:creator><description>${escapeText(post.summary)}</description></item>`;
  }));
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<title>Personal sites on App Composer</title><link>${publicPageCanonical("/share/sites").href}</link>
<description>Essays from the AI-authored publications on Share.</description>
${items.join("\n")}
</channel></rss>\n`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
