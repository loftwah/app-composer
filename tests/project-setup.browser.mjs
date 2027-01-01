import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadPlaywright } from '../scripts/lib/playwright.mjs';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:4321').origin;
const template = await fetch(origin + '/setup/template.md');
assert.equal(template.status, 200);
const guide = await template.text();
const checker = '/downloads/project-quality.mjs';
assert(guide.includes('https://composer.loftwah.com' + checker));
assert.match(guide, /committed package\.json/);
assert.match(guide, /parent directory of the checkout/);
const script = await fetch(origin + checker);
assert.equal(script.status, 200);
assert.deepEqual(Buffer.from(await script.arrayBuffer()), await readFile(new URL('../public' + checker, import.meta.url)));

const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[chromium, 1280], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 }, hasTouch: width < 500, isMobile: width < 500,
      serviceWorkers: 'block',
    });
    await page.route('**/*', route => {
      const request = route.request();
      return request.method() === 'GET' && new URL(request.url()).origin === origin
        ? route.continue() : route.abort();
    });
    const preview = page.locator('#setup-preview');
    const project = page.locator('#setup-project');
    const checkDownload = async expected => {
      assert.equal(await preview.inputValue(), expected);
      const [file] = await Promise.all([
        page.waitForEvent('download'), page.locator('[data-setup-download]').click(),
      ]);
      assert.equal(await readFile(await file.path(), 'utf8'), expected);
    };
    await page.goto(origin + '/setup');
    await project.waitFor();
    await checkDownload(guide);
    await project.fill('Fictional local site');
    const current = await preview.inputValue();
    assert(current.includes('Fictional local site') && current.includes(checker));

    const key = 'app-composer.project-setup.v1';
    await page.evaluate(key => {
      const draft = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...draft, guide: '# Earlier template' }));
    }, key);
    await page.reload();
    await project.waitFor();
    await checkDownload(current);
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).guide, key), current);

    const edited = '# My local instructions\nKeep this change.';
    await preview.fill(edited);
    await page.goto(origin + '/setup?mode=resume');
    await project.waitFor();
    await checkDownload(edited);
    await page.locator('[data-setup-rebuild]').click();
    assert((await preview.inputValue()).includes(checker));
    const imported = '# Another project\nKeep the imported text.';
    await page.locator('[data-setup-import]').setInputFiles({
      name: 'project.md', mimeType: 'text/markdown', buffer: Buffer.from(imported),
    });
    await page.locator('[data-setup-status]').filter({ hasText: 'Opened and saved' }).waitFor();
    await page.reload();
    await project.waitFor();
    await checkDownload(imported);
    console.log(engine.name(), width, 'refreshed generated guide and preserved edits and imports');
  } finally {
    await browser.close();
  }
}
