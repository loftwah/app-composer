import { launchLayoutBrowser } from '../../scripts/lib/playwright.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const origin = process.argv[2] ?? 'http://127.0.0.1:4321';
const flow = readFileSync(new URL('../suites/flow-01.json', import.meta.url));
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    page.setDefaultTimeout(10000);
    await page.goto(origin + '/benchmarks/suites', { waitUntil: 'domcontentloaded' });
    const input = page.locator('#suite-definition-file:enabled');
    for (const [buffer, expected, actions] of [
      [flow, 'Valid definition. 6 of 6', 1],
      [Buffer.from('null'), 'Suite definition has 1 issue.', 0],
      [Buffer.from('{}'), 'Suite definition has ', 0],
      [flow, 'Valid definition. 6 of 6', 1],
    ]) {
      await input.setInputFiles({ name: 'trial.json', mimeType: 'application/json', buffer });
      await page.waitForFunction(value => document.querySelector('#suite-definition-status').textContent.startsWith(value), expected);
      if (buffer.toString() === '{}') await page.waitForSelector('#suite-definition-view li:nth-child(2)', { state: 'attached' });
      assert.equal(await page.locator('#suite-definition-view button').count(), actions);
      console.log(width, await page.textContent('#suite-definition-status'));
    }
    await page.close();
  }
} finally {
  await browser.close();
}
