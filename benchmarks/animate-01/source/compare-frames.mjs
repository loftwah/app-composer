import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const pages = [];
try {
  for (const title of ['', '&title=use']) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(process.cwd() + '/index.html').href + '?format=ticket' + title);
    await page.waitForFunction(() => typeof window.renderFrame === 'function');
    pages.push(page);
  }
  let firstBeat = 0, later = 0;
  for (let frame = 0; frame < 450; frame++) {
    const images = await Promise.all(pages.map(page => page.evaluate(i => {
      window.renderFrame(i / 30);
      return document.querySelector('canvas').toDataURL();
    },frame)));
    const [left, right] = images.map(data => createHash('sha256').update(data).digest('hex'));
    if (left !== right) {
      if (frame < 150) firstBeat++;
      else later++;
    }
  }
  if (firstBeat !== 150 || later !== 0) throw Error(JSON.stringify({firstBeat,later}));
  console.log(JSON.stringify({renderedFramesPerVariant:450,changedFirstBeat:firstBeat,changedLater:later}));
} finally { await browser.close(); }
