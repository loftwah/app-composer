// Run against the local preview of a newly generated Astro site, before editing it.
import assert from 'node:assert/strict';
import { loadPlaywright } from './lib/playwright.mjs';

const site = new URL(process.argv[2]);
assert(site.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname));
const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(6000);
  await page.route('**/*', route => new URL(route.request().url()).origin === site.origin ? route.continue() : route.abort());
  for (const [width, height, text] of [[320,640,1],[390,844,1],[768,1024,1],[1024,768,1],[1280,800,1],[1440,900,1],[1512,982,1],[1728,1117,1],[720,450,1],[320,640,2],[390,844,2]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: text === 2 ? 'dark' : 'light' });
    await page.goto(site.origin);
    const check = async (selector) => {
      const result = await page.evaluate(async ({ selector, text }) => {
        document.documentElement.style.fontSize = 100 * text + '%';
        const container = document.querySelector(selector);
        const sample = document.createElement('p');
        sample.textContent = 'SundayMorningFieldRecording'.repeat(5) + '.wav';
        container.append(sample);
        await document.fonts.ready;
        const root = document.documentElement;
        return root.scrollWidth - root.clientWidth;
      }, { selector, text });
      assert.equal(result, 0, page.url() + ' at ' + width + 'px and ' + text * 100 + '% text');
    };
    await check('main');
    const first = page.locator('.post-list a').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/posts/first-post/');
    await check('.post-body');
    await page.goBack();
    await page.locator('.post-list a').first().waitFor();
    console.log(width, height, text, 'Home, post and Back passed');
  }
} finally {
  await browser.close();
}
