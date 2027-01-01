// Finished, single-render editorial artwork for public Composer entry points.
// Explicit page artwork (real captures, user assets and data cards) takes priority.
/**
 * @param {string} name
 * @param {string} alt
 */
const campaignCard = (name, alt, revision = "20261117") => ({
  path: `/brand/campaign/${name}-og-${revision}.jpg`,
  alt,
});

export const composerShareArtwork = {
  path: '/brand/campaign/maestro-make-an-app-20261203.png',
  alt: 'Maestro. Make an app you own. Large black type on signature orange.',
};
const ready = campaignCard('ready', 'Even your grandma should be able to get started. With AI agents on Cloudflare. An older woman wearing orange glasses works at her laptop.', '20261203');
const init = campaignCard('init', 'Describe your app in plain English. An orange sketch on a laptop turns into a simple list.', '20261203');
const firstApp = campaignCard('first-app', 'What would make your Saturday easier? A smartphone shows a warmly lit market stall.', '20261203');
export const shareGalleryArtwork = {
  path: '/brand/campaign/share-find-artwork-20261203.png',
  alt: 'Maestro Share. Find artwork you can use. Search, open the source and download.',
};
const diagrams = campaignCard('diagrams', 'LDraw. Draw the plan. Keep it editable. A brass pen traces an Excalidraw-style diagram on a dark drawing board.', '20261117-v2');
export const rapperTycoonShareArtwork = {
  path: '/brand/campaign/rapper-tycoon-first-release-20261207.png',
  alt: 'Rapper Tycoon. First release. White lettering beside a vinyl record with an orange label.',
};
const carryForward = {
  path: 'https://ai.loftwah.com/brand/carryforward-share-20261018.jpg',
  alt: 'Carry / forward: try portable assistant memory with fictional profiles. A courier carries a glowing capsule between a mainframe and a handheld.',
};

export const mediaStudioShareArtwork = {
  path: '/brand/campaign/media-studio-next-cut-20261128.png',
  alt: 'Media Studio. Make the next cut. Edit images, clip video and trim audio.',
};

export const buildingShareArtwork = campaignCard('building',
  'App Composer. Build it. Keep it running. A paper sketch feeds into a warm-lit row of workshop modules.');

export const briefingShareArtwork = campaignCard('briefing',
  'App Composer. From idea to operation. Film, audio and slides. A projector lights up layers of workshop diagrams.', '20261120');

export const visionShareArtwork = campaignCard('vision',
  'App Composer. Build it. Keep it running. The completed product vision. An open workshop case holds plans, a storage module and a key.', '20261120');

const cards = new Map([
  ['/pitch', buildingShareArtwork],
  ['/pitch/vision', visionShareArtwork],
  ['/pitch/briefing', briefingShareArtwork],
  ['/pitch/briefing/film', briefingShareArtwork],
  ['/ready', ready],
  ['/ready/guide', ready],
  ['/init', init],
  ['/learn', firstApp],
  ['/share', shareGalleryArtwork],
  ['/diagrams', diagrams],
  ['/games/rapper-tycoon', rapperTycoonShareArtwork],
  ['/state', carryForward],
  ['/media-studio', mediaStudioShareArtwork],
  ['/media-studio/films', mediaStudioShareArtwork],
  ['/media-studio/direct', mediaStudioShareArtwork],
]);

/** @param {string} pathname */
export function siteShareArtwork(pathname) {
  return cards.get(pathname.replace(/\/$/, '')) ?? composerShareArtwork;
}

/** @param {string} pathname */
export function siteShareImageType(pathname) {
  if (/\.png$/i.test(pathname)) return 'image/png';
  if (/\.webp$/i.test(pathname)) return 'image/webp';
  return 'image/jpeg';
}

/** @param {string} title */
export function composerPageTitle(title) {
  const name = title.replace(/\b(?:App )?Composer\b/g, "Maestro");
  return /\bMaestro\b/.test(name) ? name : `${name} · Maestro`;
}
