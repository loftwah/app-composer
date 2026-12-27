import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchLayoutBrowser } from '../../scripts/lib/playwright.mjs';
const host = process.argv[2] ?? 'http://127.0.0.1:4581/spin';
const browser = await launchLayoutBrowser();
const errors = [];
async function open(width, slots) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: width < 500,
    hasTouch: width < 500,
    reducedMotion: 'reduce',
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/api/spin') || r.url().includes('Plum') || r.postData()?.includes('Plum'))
      errors.push(r.url());
  });
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(30000);
  await page.addInitScript(() => localStorage.setItem('composer-spin-sound', 'off'));
  const find = (name) => page.locator('[data-order-' + name + ']');
  const press = (name) => find(name)[width < 500 ? 'tap' : 'click']();
  await page.goto(host + (slots ? '?display=slots' : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-spin-now]:enabled');
  await press('open');
  const fit = async () =>
    assert(
      await find('files').evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  const load = async (buffer) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), press('import')]);
    await chooser.setFiles({ name: 'draw.json', mimeType: 'application/json', buffer });
  };
  return { page, find, press, fit, load };
}
try {
  const { page, find, press, fit } = await open(390, false);
  const list = ['Plum', '梨', 'Mango', 'Kiwi', 'Apple'];
  await find('list').fill(list.join('\n'));
  await press('split');
  await find('names').fill('Light\nDark');
  await press('start');
  await press('next');
  await find('groups').locator('li').first().waitFor();
  const first = await find('groups').locator('li').first().textContent();
  await press('manage');
  await fit();
  const download = async (name) => {
    const [d] = await Promise.all([page.waitForEvent('download'), press(name)]);
    return readFile(await d.path());
  };
  const full = await download('backup');
  const roster = await download('roster');
  assert.equal(JSON.parse(roster).draw.picks.length, 0);
  await page.close();
  for (const width of [320, 1440]) {
    const { page, find, press, fit, load } = await open(width, width === 320);
    await press('manage');
    assert(await find('export').isHidden());
    await load(full);
    await find('accept').waitFor();
    await fit();
    assert((await find('file-summary').textContent()).includes(first));
    await press('accept');
    assert.equal(await find('view').textContent(), width === 320 ? 'Show wheel' : 'Show slots');
    assert.equal(await find('groups').locator('li').first().textContent(), first);
    await press('all');
    await find('groups').locator('li').nth(4).waitFor();
    const final = await find('groups').locator('li').allTextContents();
    assert.equal(final[0], first);
    assert.deepEqual(final.slice().sort(), list.slice().sort());
    await press('manage');
    await load(roster);
    await find('accept').waitFor();
    assert.equal(await find('accept').textContent(), 'Replace current draw');
    await load(Buffer.from(full.toString().replace('Plum', 'Pear')));
    await find('file-message').filter({ hasText: 'damaged' }).waitFor();
    assert(await find('accept').isHidden());
    await press('file-close');
    assert.deepEqual(await find('groups').locator('li').allTextContents(), final);
    await press('manage');
    await load(roster);
    await find('accept').waitFor();
    await press('accept');
    assert.equal(await find('groups').locator('li').count(), 0);
    assert.equal(await find('groups').locator('strong').count(), 2);
    assert.deepEqual(await find('pool').locator('li').allTextContents(), list);
    await page.close();
    console.log('390 →', width, 'resume, roster, damaged file recovery and grouped results passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
