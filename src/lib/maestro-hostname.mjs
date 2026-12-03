import { publicAgentSearch, publicAgentSearchPath } from './public-agent-search.mjs';
import { composerOrigin, maestroPublicOrigin, publicPageCanonical } from './public-pages.mjs';

const maestroHostname = new URL(maestroPublicOrigin).hostname;
const operationalPath = /^\/(?:_emdash[^/]*|api|cdn-cgi|mcp[^/]*|auth|oauth|id_rsa|service-account\.json)(?:\/|$)/i;
const unsafeEncoding = /%|\\|\/\//;

// During the cutover this hostname accepts public reads only. Return a clean
// request for the two public Astro routes served directly on the new origin.
export async function maestroHostnameRequest(request, productionOrigin) {
  const url = new URL(request.url);
  if (url.hostname !== maestroHostname) return null;

  if (productionOrigin !== composerOrigin) return closed(404);
  if (url.origin === maestroPublicOrigin && url.pathname === publicAgentSearchPath) {
    return publicAgentSearch(request);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return closed(405);
  if (url.pathname === '/agent.md' || url.pathname === '/build.json' || url.pathname === publicAgentSearchPath) {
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
  const target = publicPageCanonical(url.pathname);
  target.search = url.search;
  return redirect(target);
}

function closed(status) {
  return new Response(null, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...(status === 405 && { Allow: 'GET, HEAD' }),
    },
  });
}

function redirect(target) {
  return new Response(null, {
    status: 302,
    headers: { Location: target.href, 'Cache-Control': 'no-store' },
  });
}
