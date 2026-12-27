import assert from 'node:assert/strict';
import snapshot from '../fixtures/github-portfolio-01.json' with { type: 'json' };
import { check } from './_checks.mjs';

export const id = 'github-portfolio-01';
export const name = 'Can a GitHub visitor reach the product?';

export function review(sample) {
  return Object.entries(sample).filter(([, repo]) => !repo.archived && !repo.fork)
    .map(([project, repo]) => ({
      project,
      listed: repo.homepage === undefined ? null : URL.canParse(repo.homepage) && new URL(repo.homepage).protocol === 'https:',
      adoption: null,
    }));
}

export function run() {
  return [
    check('public-sample', 'Separate repository signals from adoption', () => {
      const rows = review(snapshot.sample);
      assert.equal(rows.length, 12);
      assert.deepEqual(rows, review(snapshot.sample));
      assert.ok(rows.every(row => row.adoption === null));
      const mixed = review({ fork: { fork: true }, archived: { archived: true }, unknown: {}, insecure: { homepage: 'http://example.org' } });
      assert.deepEqual(mixed.map(row => row.listed), [null, false]);
      return '12 public repositories. No usage estimate from stars, forks or the external rating.';
    }),
    check('published-weights', 'Separate the weighted subtotal from the final rating', () => {
      const pairs = Object.values(snapshot.dimensions);
      assert.equal(pairs.reduce((sum, [,weight]) => sum + weight, 0), 100);
      const subtotal = pairs.reduce((sum, [score,weight]) => sum + score * weight, 0) / 100;
      assert.equal(subtotal, 74.65);
      assert.equal(snapshot.overall, 80.4);
      return 'The displayed weights give 74.65. The provider reports 80.4 after its own adjustments.';
    }),
    check('entry-points', 'Compare product links on the same sample', () => {
      const after = structuredClone(snapshot.sample);
      for (const [key, url] of Object.entries(snapshot.verifiedHomepages)) {
        assert.ok(!after[key].homepage);
        after[key].homepage = url;
      }
      const count = sample => review(sample).filter(row => row.listed).length;
      assert.deepEqual([count(snapshot.sample), count(after)], [6, 8]);
      return 'HTTPS homepage fields rose from 6 to 8 of 12. Paperwork and Launch Kit opened signed out.';
    }),
    check('studio-path', 'Catch a product link pointing back to GitHub', () => {
      const urls = snapshot.studio.map(row => new URL(row.imageLink, 'https://github.com/loftwah/composer-media-studio').href);
      assert.equal(new URL(urls[0]).hostname, 'github.com');
      assert.deepEqual(urls.slice(1), Array(2).fill('https://media.loftwah.com/tools/images'));
      return 'Two later Studio revisions keep the corrected image link. The separate browser check exported a 1400 × 900 PNG.';
    }),
  ];
}
