import { publicAgentSearch, publicAgentSearchPath } from './public-agent-search.mjs';
import { composerOrigin, maestroPublicOrigin, publicPageCanonical, taskDirectoryRedirect } from './public-pages.mjs';

const maestroHostname = new URL(maestroPublicOrigin).hostname;
const operationalPath = /^\/(?:_emdash[^/]*|api|cdn-cgi|mcp[^/]*|auth|oauth|id_rsa|service-account\.json)(?:\/|$)/i;
const unsafeEncoding = /%|\\|\/\//;
// DiscoveryArtwork reads the public catalogue and needs a same-origin island
// response. Other server islands remain on their canonical Composer origin.
const publicMaestroReads = new Set([
  '/agent.md', '/build.json', '/robots.txt', '/sitemap.xml', publicAgentSearchPath,
  '/_server-islands/DiscoveryArtwork',
]);

// The Maestro hostname delivers public pages without using Composer sessions.
/** @param {Request} request @param {string} productionOrigin */
export async function maestroHostnameRequest(request, productionOrigin) {
  const url = new URL(request.url);
  if (url.hostname !== maestroHostname) return null;

  if (productionOrigin !== composerOrigin) return closed(404);
  if (url.origin === maestroPublicOrigin && url.pathname === publicAgentSearchPath) {
    return publicAgentSearch(request);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return closed(405);
  // Keep the reviewed film and demos on the article origin. The downstream
  // publicFilmAsset handler needs the original Range and If-Range headers.
  if (url.origin === maestroPublicOrigin &&
      (url.pathname === '/mycelium/feature.mp4' ||
       url.pathname === '/mycelium/spin-draw.mp4' ||
       url.pathname === '/mycelium/top-nine.mp4' ||
       url.pathname === '/drum-machines/one-beat.mp4' ||
       url.pathname === '/drum-machines/mp16.mp4' || url.pathname === '/drum-machines/sp16.mp4')) return null;
  if (publicMaestroReads.has(url.pathname)) {
    if (url.origin === maestroPublicOrigin) return new Request(url, { method: request.method });
    const target = new URL(maestroPublicOrigin);
    target.pathname = url.pathname;
    target.search = url.search;
    return redirect(target);
  }
  // Decode for the boundary check so an encoded protected path cannot become
  // a redirect carrying request parameters to an operational endpoint.
  if (/%(?:25|2f|5c)/i.test(url.pathname)) return closed(404);
  try {
    const path = decodeURIComponent(url.pathname);
    if (operationalPath.test(path) || unsafeEncoding.test(path) || /[\u0000-\u001f\u007f]/.test(path) ||
        path.split('/').some(segment => segment.startsWith('.'))) return closed(404);
  } catch {
    return closed(400);
  }
  const directory = taskDirectoryRedirect(url);
  if (directory) return directory;
  const target = publicPageCanonical(url.pathname);
  target.search = url.search;
  if (target.href === url.href) return new Request(url, { method: request.method });
  return redirect(target);
}

/** @param {400 | 404 | 405} status */
function closed(status) {
  return new Response(null, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...(status === 405 && { Allow: 'GET, HEAD' }),
    },
  });
}

/** @param {URL} target */
function redirect(target) {
  return new Response(null, {
    status: 302,
    headers: { Location: target.href, 'Cache-Control': 'no-store' },
  });
}
