import {getEmDashCollection} from 'emdash';
import {fetchCatalogueEntries, sitemapXml} from '../lib/sitemap.mjs';
import {composerOrigin, maestroPublicOrigin} from '../lib/public-pages.mjs';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({url}) => {
  try {
    const origin = url.origin === maestroPublicOrigin ? maestroPublicOrigin : composerOrigin;
    const entries = origin === composerOrigin
      ? await fetchCatalogueEntries((filter: Parameters<typeof getEmDashCollection>[1]) => getEmDashCollection('catalogue', filter))
      : [];
    return new Response(sitemapXml(entries, origin), {
      headers: {'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=300'},
    });
  } catch {
    // A partial result must not masquerade as a complete sitemap.
    return new Response('Sitemap temporarily unavailable', {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
};
