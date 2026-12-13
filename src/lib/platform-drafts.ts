import type { CatalogueArtwork } from './share-catalogue-asset.ts';
import { costOfLiving as game } from './cost-of-living.ts';

export const platforms = ['X', 'Discord', 'YouTube', 'TikTok', 'Reddit', 'Bluesky'] as const;
const gameCaptions: Partial<Record<typeof platforms[number], string>> = {
  X: 'Bank the rent money or risk it all for the jackpot?\n\nFree in the browser, solo or with a friend.',
  Discord: game.description + '\n\nFree in the browser, solo or with a friend.',
  TikTok: 'Sponsor ads mid-fight, and a crowd that has money on your death.',
  Reddit: 'The cash-out screen never said banking ends your run. The one choice the whole game is about was invisible.\n\n' + game.description,
};

export function gameDrafts() {
  return platforms.map(platform => [
    gameCaptions[platform] ?? game.description,
    platform === 'X' ? game.url + '?via=x' : game.url,
  ].join('\n\n'));
}

export function artworkDrafts(art: Pick<CatalogueArtwork, 'caption' | 'description' | 'title' | 'credit' | 'sourceUrl' | 'projectUrl'>, canonical: string) {
  const text = art.caption || art.description || art.title;
  const link = art.projectUrl || canonical;
  const lines = [text, art.credit, art.sourceUrl, text.includes(link) ? null : link];
  const draft = [...new Set(lines.filter(Boolean))].join('\n\n');
  return platforms.map(() => draft);
}
