import type { APIRoute } from 'astro';
import { composerOrigin, maestroPublicOrigin } from '../lib/public-pages.mjs';

export const GET: APIRoute = ({url}) => {
  const origin = url.origin === maestroPublicOrigin ? maestroPublicOrigin : composerOrigin;
  return new Response(
    `User-agent: *\nAllow: /\nDisallow: /_emdash/\nDisallow: /guestbook/owner\nDisallow: /showcase/owner\nSitemap: ${origin}/sitemap.xml\n`,
    {headers: {'Content-Type': 'text/plain'}},
  );
};
