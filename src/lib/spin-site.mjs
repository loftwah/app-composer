import { spinPresetById } from './spin-presets.mjs';
import { spinOrigin } from './spin-origin.mjs';
export { spinOrigin };

export const spinImageFormats = [
  { id: 'portrait', name: 'Feed portrait', width: 1080, height: 1350 },
  { id: 'square', name: 'Square post', width: 1080, height: 1080 },
  { id: 'story', name: 'Story', width: 1080, height: 1920 },
  { id: 'landscape', name: 'Wide post', width: 1200, height: 630 },
];
export const spinArtwork = '/campaign/spin/arcade/fast-food.jpg';
export const spinArtworkAlt = 'What’s for dinner? Let the wheel pick. Moss wants a carrot. Pippa wants a bone. Spin by Maestro.';
export const spinLinkArtwork = spinArtwork;
export const spinLinkArtworkAlt = spinArtworkAlt;
const brand = '/spin-brand/live/';
export const spinIcon = brand + 'spin-192.png';
export const spinBrandFiles = {
  mark: spinIcon,
  manifest: brand + 'site-20261214.webmanifest',
  dark: brand + 'lockup-dark-20261214.png',
  light: brand + 'lockup-light-20261214.png',
  icon: brand + 'spin-512.png',
  favicon: brand + 'spin-32.png',
  faviconSmall: brand + 'spin-16.png',
  touch: brand + 'spin-180.png',
};
export const spinDiscovery = Object.freeze({
  id: 'spin',
  name: 'Spin by Maestro',
  category: 'Creative',
  description: 'Pick dinner or choose a game on a wheel or three reels. Play one round, a best-of series or an open tally.',
  href: spinOrigin + '/',
  keywords: 'slots reels slot machine decision wheel spin the wheel random picker wheel of names roulette choose dinner game night takeaway best of',
});

const originalOrigin = 'https://composer.loftwah.com';
const allowRead = ['GET', 'HEAD'];
// Only stable, public presets belong here. Never enumerate edits, sessions or filters.
function spinSitemap() {
  const paths = ['', '?display=slots', ...Object.values(spinPresetById)
    .filter(p => p.entries.length)
    .map(p => '?preset=' + encodeURIComponent(p.id))];
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    paths.map(path => '<url><loc>' + spinOrigin + '/' + path + '</loc></url>').join('') + '</urlset>';
}
const robots = `User-agent: *\nAllow: /\nSitemap: ${spinOrigin}/sitemap.xml\n`;

export function spinDomainRequest(request) {
  const url = new URL(request.url);
  const reading = allowRead.includes(request.method);
  const oldPage = url.pathname === '/spin' || url.pathname === '/spin/';

  // Creator keys are stored on the origin where the session was created.
  // Keep historical session URLs on Composer so creators can still finish them.
  if (url.hostname === new URL(originalOrigin).hostname && oldPage && reading) {
    if (!url.searchParams.has('session')) return Response.redirect(spinOrigin + '/' + url.search, 308);
    if (url.pathname === '/spin' && url.origin === originalOrigin) return null;
    return Response.redirect(originalOrigin + '/spin' + url.search, 308);
  }

  if (url.hostname !== new URL(spinOrigin).hostname) return null;
  if (url.pathname === '/api/spin') return request;
  if (!reading) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (oldPage || (url.pathname === '/' && url.origin !== spinOrigin)) {
    return Response.redirect(spinOrigin + '/' + url.search, 308);
  }
  if (url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml') {
    const isSitemap = url.pathname === '/sitemap.xml';
    return new Response(request.method === 'HEAD' ? null : isSitemap ? spinSitemap() : robots, {
      headers: {
        'Content-Type': isSitemap ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }
  if (url.pathname === '/') {
    url.pathname = '/spin';
    const headers = new Headers(request.headers);
    for (const name of ['Authorization', 'Cookie', 'Cf-Access-Jwt-Assertion', 'Cf-Access-Authenticated-User-Email']) {
      headers.delete(name);
    }
    return new Request(url, { method: request.method, headers });
  }
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
