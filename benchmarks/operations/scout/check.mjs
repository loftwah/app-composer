// The older rejection must never replace a newer successful copy.
import assert from 'node:assert/strict';
const start = performance.now();
const {chromium} = await import(process.env.SCOUT_PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const route of ['control','preview']) {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.addInitScript(() => {
      const writes = [];
      Object.defineProperty(navigator, 'clipboard', {value:{
        writeText: text => new Promise((resolve,reject) => writes.push({resolve,reject,text})),
      }});
      window.finishCopies = async () => {
        if (writes.length !== 2 || !writes.every(w => w.text === document.querySelector('[data-guide-source]').textContent))
          throw Error('Wrong copy count or content');
        writes[1].resolve();
        await Promise.resolve();
        writes[0].reject();
      };
    });
    await page.goto('http://127.0.0.1:4589/' + route);
    const button = page.locator('[data-copy-guide]');
    const named = await page.getByRole('button',{name:'Copy Markdown'}).count() === 1;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await button.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.finishCopies());
    const latest = await page.locator('[data-copy-guide-status]').textContent() === 'Markdown copied.';
    const expected = route === 'control' || process.argv[2] === 'fixed';
    console.log(JSON.stringify({browser:browser.version(),route,named,overflow,latest,ms:Math.round(performance.now()-start)}));
    assert.equal(named,expected);
    assert.equal(overflow === 0,expected);
    assert.equal(latest,expected);
    await page.close();
  }
} finally { await browser.close(); }
