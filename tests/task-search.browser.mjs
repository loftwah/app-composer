import assert from 'node:assert/strict';
import { loadPlaywright } from '../scripts/lib/playwright.mjs';
import { taskSearchEntries } from '../src/lib/task-search.mjs';

const { chromium, webkit } = await loadPlaywright();
const base = new URL(process.argv[2]).origin;
for (const [engine, width] of [[chromium, 1440], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 }, isMobile: width < 600, hasTouch: width < 600,
    });
    page.setDefaultTimeout(12000);
    await page.goto(base + '/discover', { waitUntil: 'domcontentloaded' });
    await page.locator('.discovery-lane-all[href="#jobs"]').click();
    await page.waitForURL('**/discover#jobs', { waitUntil: 'domcontentloaded' });
    assert(await page.locator('#jobs').isVisible());
    await page.locator('[data-open-apps]').click();
    const box = page.locator('#app-navigation input[type=search]');
    const links = page.locator('#app-navigation li[data-destination]:visible a');
    for (const [query, path] of [
      ...taskSearchEntries,
      ['five minute startup', '/play/five-minute-startup'],
      ['million dollar question', '/play/million-question'],
      ['media library', '/share/library'],
      ['wrong answers only', '/share/experiences/wrong-answers'],
      ['moss wrong answers', '/share/experiences/wrong-answers'],
    ]) {
      await box.fill(query);
      const matches = await links.evaluateAll(rows => rows.map(a => a.pathname + a.search));
      assert.equal(matches[0], path, query);
      assert.equal(matches.filter(match => match === path).length, 1, query);
    }
    await box.fill('Guess the Year');
    await box.press('Enter');
    await page.waitForURL('**/play/guess-year', { waitUntil: 'domcontentloaded' });
    console.log(width, 'task directory, search ranking, aliases and keyboard navigation passed');
  } finally {
    await browser.close();
  }
}
