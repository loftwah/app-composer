// Compare layout choices on working local Astro routes. No remote judge or private session.
import { launchLayoutBrowser } from '../../../scripts/lib/playwright.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const out = process.argv[2];
assert(out, 'Select a new directory for the screenshots and record');
await mkdir(out);
const port = Number(process.argv[3] ?? 4321);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const browser = await launchLayoutBrowser();
const trials = [];
const ink = 'border:2px solid currentColor;box-shadow:4px 4px 0 #ff48b3;font-family:monospace;padding:16px';
const soft = 'background:radial-gradient(circle at 10% 10%,#508fa522,transparent 75%);border:1px solid #7a879855;padding:18px;border-radius:12px;box-shadow:0 3px 18px #2487a224';
const variants = {
  selected: "/* existing layout and exposed shortcut */",
  current: '/* baseline */',
  A: '.family-actions,.agent-request{border-left:4px solid var(--color-accent);padding-left:14px}',
  B: '.family-intro,.workspace-heading{display:block!important}.project-reel,.agent-entry{margin-top:18px;max-width:620px}',
  C: '.family-actions,.agent-entry{display:grid!important;gap:12px!important}.family-actions>a,.agent-entry>a{width:100%;justify-content:space-between}',
  D: '.family-intro,.workspace-heading{gap:14px!important}.family-copy h1,.workspace-heading h1{font-size:2rem!important}.agent-request>p{font-size:1rem}',
  E: `.family-copy,.workspace-heading{${ink}}h1{text-transform:uppercase;font-weight:900!important;letter-spacing:-.04em;text-shadow:2px 2px #ff48b3}`,
  F: `.family-actions,.agent-entry{${ink};transform:rotate(-1deg);margin-inline:5px}.family-actions a,.agent-entry a{text-transform:uppercase}`,
  G: `.family-intro,.workspace-heading{${soft}}.agent-entry,.family-actions{border-top:1px solid var(--color-border);padding-top:16px}`,
  H: `.family-actions,.agent-entry{${soft};display:grid!important;gap:10px!important}.agent-entry>a,.family-actions>a{justify-content:center}`,
};
try {
  for (const route of ['projects', 'ready']) {
    const page = await browser.newPage({ reducedMotion: 'reduce', colorScheme: 'dark' });
    page.setDefaultTimeout(10000);
    const response = await page.goto(`http://127.0.0.1:${port}/${route}`, {waitUntil:'networkidle'});
    assert(response.ok());
    const projects = route === 'projects';
    const target = projects ? 'https://media.loftwah.com/tools/images' : '#agent-start';
    const original = projects ? '.flagship-receipt a[href="' + target + '"]' : '.agent-entry a[href="#agent-start"]';
    const anchor = page.locator(original).first();
    const selected = page.locator('[data-image-tools]');
    if (projects) assert.equal(await selected.count(),1);
    await anchor.waitFor({state:'attached'});
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({width,height:width === 390 ? 844 : 950});
      for (const [id, content] of Object.entries(variants)) {
        const start = performance.now();
        await page.evaluate(() => {
          document.querySelector('[data-study]')?.remove();
          document.querySelector('.flagship-receipt')?.removeAttribute('open');
          window.scrollTo(0,0);
        });
        const style = await page.addStyleTag({content});
        if (projects) await selected.evaluate((link, id) => {
          link.style.display = id === 'selected' ? '' : 'none';
        }, id);
        if (projects && id !== 'current' && id !== 'selected') await anchor.evaluate(a => {
          const link = a.cloneNode(false);
          link.textContent = 'Try Image Tools';
          link.dataset.study = 'true';
          document.querySelector('.family-copy .family-actions').append(link);
        });
        const destination = !projects || id === 'current' ? anchor : id === 'selected' ? selected : page.locator('[data-study]');
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const initial = projects && id === 'current' ? null : await destination.boundingBox();
        const row = {route,width,id,y:initial ? Math.round(initial.y) : null,
          height:initial ? Math.round(initial.height) : null,
          overflow:await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          layoutMs:Math.round(performance.now()-start)};
        await page.screenshot({path:`${out}/${route}-${width}-${id}.jpg`,quality:76,animations:'disabled'});
        if (projects && id === 'current') await page.locator('.flagship-receipt summary').press('Enter');
        assert.equal(await destination.getAttribute('href'),target);
        await destination.focus();
        assert(await destination.evaluate(a => a === document.activeElement));
        if (projects) {
          await page.locator('label[for="preview-1"]').click();
          assert(await page.locator('#preview-1').isChecked());
          await page.locator('label[for="preview-0"]').click();
        } else {
          await destination.press('Enter');
          await page.waitForURL('**/ready#agent-start');
          await page.locator('[data-ready-task]').selectOption('browser');
          const [download] = await Promise.all([page.waitForEvent('download'),page.locator('[data-download-ready]').click()]);
          assert(download.suggestedFilename().endsWith('.md'));
          await page.locator('[data-ready-task]').selectOption('setup');
          await page.evaluate(() => history.replaceState(null,'','/ready'));
        }
        trials.push(row);
        await style.evaluate(el => el.remove());
      }
    }
    await page.close();
  }
  await writeFile(out+'/observations.json',JSON.stringify({browser:browser.version(),trials},null,2)+'\n');
} finally {
  await browser.close();
}
