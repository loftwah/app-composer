// These are the deliberately indexable Composer pages. Mounted apps and private
// routes keep their own routing and publication policies.
export const publicPagePaths = Object.freeze([
  '/', '/tour', '/learn', '/articles', '/articles/first-build-brief', '/share/first-build-brief', '/share/tide-pool', '/articles/agent-and-app', '/articles/paperwork-offline', '/articles/one-postcard-two-apps', '/articles/port-fleet', '/articles/mycelium', '/articles/drum-machines', '/articles/protektahz-live', '/articles/loftwah-pro-bodyboarding', '/articles/raz', '/articles/developer-advocate-2027', '/articles/maestro-tour', '/articles/depot-agent-feedback-loop', '/articles/depot-field-guide', '/articles/why-we-built-spin', '/articles/cloudflare-search-for-agents', '/articles/one-call-many-reads', '/benchmarks/tool-call-race', '/benchmarks/tool-call-race/six-packs', '/articles/rebuild-a-tiny-film', '/articles/why-databases-rewrite-data', '/articles/nanochat-pufferfish', '/articles/picking-release-art', '/articles/workers-ai-to-original', '/ready', '/ready/guide', '/setup', '/prompts', '/agent', '/agent.md', '/resources', '/resources/change', '/resources/incident', '/resources/pipeline', '/resources/hook', '/resources/operating-kit', '/init', '/init/content', '/init/launch-kit',
  '/roles', '/roles/service-owner', '/roles/programmer', '/roles/architect', '/roles/devops', '/roles/security', '/roles/qa',
  '/diagrams', '/discover', '/media-player', '/ecosystem', '/ecosystem/interview', '/for/creator', '/for/small-business', '/for/developer', '/for/designer', '/for/wordpress', '/for/shopify', '/for/platform-team', '/for/media-producer', '/for/marketer', '/for/app-operator',
  '/jobs/profile', '/jobs/enquiries', '/jobs/first-app', '/jobs/branding', '/jobs/diagram', '/jobs/pdf', '/jobs/inspect', '/jobs/produce', '/jobs/publish', '/jobs/operate',
  '/explore', '/demo', '/demo/screening-room', '/demo/connected-apps', '/benchmarks', '/blueprints', '/projects', '/play', '/games', '/games/rapper-tycoon', '/docs', '/docs/how-it-works', '/architecture', '/guide',
  '/tinnitus-lab/', '/tinnitus-lab/care/', '/tinnitus-lab/demo/', '/tinnitus-lab/clinic/', '/tinnitus-lab/night/', '/tinnitus-lab/hearing-replay/',
  '/tinnitus-lab/answers/', '/tinnitus-lab/practice/', '/tinnitus-lab/studio/', '/tinnitus-lab/watch/', '/articles/tinnitus-lab',
  '/doom-edge', '/catalogue', '/apps', '/activity', '/activity/portfolio/room', '/review', '/privacy', '/release', '/capabilities',
  '/extension', '/state', '/php2shell', '/studio', '/studio/published', '/share', '/share/authorship-research', '/share/maestro-tour', '/share/workflow-replay', '/share/noticeboard-release', '/share/storage-pages-and-runs', '/share/project-map', '/share/spin', '/share/who-keeps-the-map', '/share/broadcast-kit', '/share/who-keeps-the-map/replay',
  '/share/sites', '/share/sites/ruth-vale', '/share/sites/ruth-vale/the-thursday-edit', '/share/experiences/pick-a-door', '/top-nine', '/share/experiences/tech-bingo', '/share/experiences/computer-club', '/demo/examples', '/demo/examples/animate-01', '/demo/examples/tool-call-race', '/demo/examples/signal-and-type', '/demo/examples/print-shop', '/manage', '/building', '/effect',
  '/cloudflare', '/pitch', '/pitch/vision', '/pitch/briefing', '/pitch/briefing/film',
  '/launch-kit', '/paperwork', '/init/paperwork', '/platform', '/platform/demo', '/plugin-trust', '/incident-replay', '/migration-example', '/wordpress-plugins',
  '/media-studio', '/media-studio/films', '/media-studio/tutorial', '/media-studio/direct', '/launcher',
  '/articles/cloudflare-cost-audit',
  '/talk-to-loftwah', '/articles/i-gave-my-ai-voice-a-job',
  '/widgets', '/opportunities', '/maestro-academy/',
]);

// The named-edition return handoff is deliberately narrower than the indexable
// page list. Both inventories live together so adding a public page forces one
// review, and the builder allowlist cannot silently drift into a dead or private
// route. `/launch-kit/example/` is a static example, not a public site page.
export const builderPagePaths = Object.freeze([
  '/', '/apps', '/docs', '/architecture', '/guide', '/explore', '/review',
  '/catalogue', '/release', '/privacy', '/extension', '/php2shell',
  '/ready/guide', '/demo', '/demo/connected-apps', '/manage', '/studio', '/activity', '/init',
  '/init/content', '/init/launch-kit', '/ready', '/learn', '/building',
  '/launch-kit', '/paperwork', '/init/paperwork',
]);
export const builderStaticPaths = Object.freeze(['/launch-kit/example/']);

export const composerOrigin = 'https://composer.loftwah.com';
export const maestroPublicOrigin = 'https://maestro.loftwah.com';
const maestroFrontDoor = new Set(['/', '/tour', '/discover', '/media-player', '/projects', '/docs', '/docs/how-it-works', '/maestro-academy/', '/articles/mycelium', '/articles/drum-machines']);
const paths = new Set([...publicPagePaths, "/share/experiences/top-nine"]);

const renamedPages = new Map([
  ['/share/app-composer-tour', '/share/maestro-tour'],
  ['/articles/app-composer-tour', '/articles/maestro-tour'],
]);

/** @param {string} pathname */
function preferredPath(pathname) {
  const withoutSlash = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const renamed = renamedPages.get(withoutSlash);
  if (renamed) return renamed;
  if (paths.has(withoutSlash)) return withoutSlash;
  // Prerendered directory pages can opt into the URL served by the asset layer.
  const withSlash = withoutSlash + '/';
  return paths.has(withSlash) ? withSlash : pathname;
}

/** @param {string} pathname */
export function publicPageCanonical(pathname) {
  const path = preferredPath(pathname);
  const url = new URL(maestroFrontDoor.has(path) ? maestroPublicOrigin : composerOrigin);
  url.pathname = path;
  return url;
}

/**
 * @param {Request} request
 * @param {boolean} signedIn
 * @param {unknown} productionOrigin
 */
export function maestroFrontDoorRedirect(request, signedIn, productionOrigin) {
  const url = new URL(request.url);
  if (signedIn || productionOrigin !== composerOrigin || url.origin !== composerOrigin ||
      !['GET', 'HEAD'].includes(request.method) || !maestroFrontDoor.has(url.pathname)) return null;
  url.hostname = new URL(maestroPublicOrigin).hostname;
  return new Response(null, {status: 302, headers: {Location: url.href, 'Cache-Control': 'no-store'}});
}

const archivedAcademyPath = /^\/(?:depot-academy|loftwah-academy)(?:\/(?:index|paths|library|workshops|resilience-lab|linkarooie|workbench)(?:\.html)?)?\/?$/;

/** @param {Request} request */
export function academyRedirect(request) {
  const url = new URL(request.url);
  if (![composerOrigin, maestroPublicOrigin].includes(url.origin) ||
      !['GET', 'HEAD'].includes(request.method) || !archivedAcademyPath.test(url.pathname)) return null;
  return new Response(null, {
    status: 308,
    headers: { Location: maestroPublicOrigin + '/maestro-academy/#', 'Cache-Control': 'no-store' },
  });
}

// Older Discover pages linked to the directory as if it were a standalone page.
/** @param {URL} url */
export function taskDirectoryRedirect(url) {
  if (url.pathname !== '/jobs' && url.pathname !== '/jobs/') return null;
  return new Response(null, {
    status: 308,
    headers: { Location: maestroPublicOrigin + '/discover#jobs', 'Cache-Control': 'no-store' },
  });
}

/** @param {Request} request */
export function publicPageRedirect(request) {
  const url = new URL(request.url);
  if (url.origin !== composerOrigin && url.origin !== 'http://composer.loftwah.com') return null;
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const directory = taskDirectoryRedirect(url);
  if (directory) return directory;
  const path = preferredPath(url.pathname);
  if (!paths.has(path)) return null;
  // Normalize old paths here. The public-origin redirect runs after Astro has
  // resolved the existing Composer session.
  const target = new URL(composerOrigin);
  target.pathname = path;
  target.search = url.search;
  if (target.href === url.href) return null;
  return new Response(null, {
    status: 308,
    headers: { Location: target.href, 'Cache-Control': 'no-store' },
  });
}

