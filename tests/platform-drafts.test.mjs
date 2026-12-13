import test from 'node:test';
import assert from 'node:assert/strict';
import { platforms, gameDrafts, artworkDrafts } from '../src/lib/platform-drafts.ts';
import { costOfLiving } from '../src/lib/cost-of-living.ts';

test('only the X draft tags the public Spawn play link', () => {
  const drafts = gameDrafts();
  platforms.forEach((platform, index) => {
    assert.equal(drafts[index].split('\n').at(-1), costOfLiving.url + (platform === 'X' ? '?via=x' : ''));
  });
});

test('artwork keeps credit, source and one project link, with canonical fallback', () => {
  const projectUrl = 'https://example.org/game';
  const art = { caption: 'Play ' + projectUrl, projectUrl, credit: 'Artist', sourceUrl: 'https://example.org/source' };
  const drafts = artworkDrafts(art, 'fallback');
  drafts[0] = 'edited';
  assert.equal(drafts[1], 'Play https://example.org/game\n\nArtist\n\nhttps://example.org/source');
  assert.ok(artworkDrafts({ ...art, projectUrl: null }, 'fallback')[0].endsWith('fallback'));
});
