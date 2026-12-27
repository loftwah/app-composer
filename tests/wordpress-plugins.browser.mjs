import { launchLayoutBrowser } from '../scripts/lib/playwright.mjs';
import assert from 'node:assert/strict';

const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: {width, height: 844} });
    page.setDefaultTimeout(25000);
    await page.goto(process.argv[2] + '/wordpress-plugins', { waitUntil:'load' });
    const input = page.getByRole('searchbox');
    const rows = page.locator('[data-plugin]:visible');
    assert.equal(await rows.count(), 10);
    await input.fill('checkout');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.innerText(), /WooCommerce/);
    await rows.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.match(await rows.innerText(), /Manage content/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await input.fill('No such plugin');
    assert.equal(await rows.count(), 0);
    await page.getByRole('button',{name:'Clear search'}).click();
    assert.equal(await rows.count(), 10);
    assert.ok(await input.evaluate(el => el === document.activeElement));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({path:'/tmp/ac363-' + width + '.png'});
    await input.fill('wordpress-seo');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.innerText(), /Yoast/);
    console.log(width, 'ten rows, three filters, restore, keyboard, package and width passed');
    await page.close();
  }
} finally { await browser.close(); }
