import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const screens = [
  { origin:'https://composer.loftwah.com', page:'/ready?agent=cursor#agent-start', selector:'#agent-start', file:'ready.png', build:'commit' },
  { origin:'https://ready.loftwah.com', page:'/', selector:'main', file:'hello.png', build:'commit' },
];
const browser = await chromium.launch({channel:'chrome', headless:true});
const receipts = [];
try {
  for (const screen of screens) {
    const page = await browser.newPage({viewport:{width:1080,height:860}, deviceScaleFactor:1});
    try {
      await page.goto(screen.origin+screen.page, {waitUntil:'domcontentloaded'});
      const target = page.locator(screen.selector).first();
      await target.waitFor();
      await page.evaluate(() => document.fonts.ready);
      await target.screenshot({path:screen.file, animations:'disabled'});
      const receipt = await page.request.get(screen.origin+'/build.json');
      if (!receipt.ok()) throw Error(receipt.status());
      const build = await receipt.json();
      receipts.push({url:page.url(),title:await page.title(),sha:build[screen.build],asset:screen.file});
    } finally { await page.close(); }
  }
  await writeFile('captures.json',JSON.stringify(receipts,null,2)+'\n');
} finally { await browser.close(); }
