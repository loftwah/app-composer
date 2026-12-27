import { configHash, seedCommitment, spinOpenRound, spinProgress, spinVersion } from '../src/lib/spin-protocol.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.argv[2] ?? 'http://127.0.0.1:4487/spin';

async function openTally() {
  const config = { question: 'Which lighthouse?', entries: ['Bay', 'Pier', 'Point'], bestOf: 0 };
  const id = 'fb1ee916-495d-4839-b168-62d418853b6c';
  const seed = 'ab'.repeat(32);
  const hash = await configHash(id, config);
  const rounds = [];
  for (let i = 0; i < 201; i++) rounds.push(await spinOpenRound(seed, hash, config.entries, i));
  const { totals, winner, tieBreak } = spinProgress(config, rounds, true);
  return { version: spinVersion, config, id, seed, configHash: hash, commitment: await seedCommitment(hash, seed),
    rounds, totals, winner, tieBreak, status: 'completed', revision: rounds.length + 1 };
}
const long = await openTally();

for (const [engine, width] of [[chromium, 1366], [webkit, 390]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 600 });
    page.setDefaultTimeout(12000);
    let writes = 0;
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/spin') writes++;
    });
    const press = selector => width < 600 ? page.tap(selector) : page.click(selector);
    await page.goto(origin + '?example=game-night', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-verification]').textContent.includes('match the draw code'));
    const winner = await page.textContent('[data-result]');
    const code = await page.textContent('[data-commitment]');
    await page.evaluate(() => {
      const frame = window.requestAnimationFrame;
      window.requestAnimationFrame = callback => {
        window.requestAnimationFrame = frame;
        window.stalled = true;
        return 0;
      };
      document.querySelector('[data-stage-replay]').click();
    });
    await page.waitForFunction(() => window.stalled && document.querySelector('[data-wheel-panel]').dataset.state === 'completed');
    assert.equal(await page.textContent('[data-result]'), winner);
    await press('[data-share]');
    await press('[data-share-more] summary');
    const [download] = await Promise.all([page.waitForEvent('download'), press('[data-receipt]')]);
    const data = await readFile(await download.path());
    const record = JSON.parse(data);
    assert.equal(record.commitment, code);
    assert.equal(record.config.entries[record.winner], winner);
    assert.equal(record.owner, undefined);
    await press('.close-share');
    await press('[data-check-record] summary');
    await page.context().setOffline(true);
    const choose = buffer => page.setInputFiles('[data-record-file]', { name: 'draw.json', mimeType: 'application/json', buffer });
    const check = async text => {
      await press('[data-check-file]');
      await page.waitForFunction(value => document.querySelector('[data-record-status]').textContent.includes(value), text);
    };
    await choose(data);
    await check('No earlier code');
    await page.fill('[data-record-code]', '0'.repeat(64));
    assert.equal(await page.isVisible('[data-record-result]'), false);
    await check('different draw code');
    await page.fill('[data-record-code]', code);
    await check('match your draw code');
    assert.equal(await page.locator('[data-record-rounds] li').count(), record.rounds.length);
    assert.ok((await page.textContent('[data-record-score]')).includes(winner));
    await press('[data-record-result] summary');
    for (const size of [width, 320]) {
      await page.setViewportSize({ width: size, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (process.env.SPIN_PROOF) await page.locator('[data-check-record]').screenshot({path: process.env.SPIN_PROOF + '-' + size + '.png'});
    }
    record.rounds[0].winner++;
    await choose(Buffer.from(JSON.stringify(record)));
    await check('failed');
    assert.equal(await page.isVisible('[data-record-result]'), false);
    await press('[data-clear-file]');
    assert.equal(await page.inputValue('[data-record-code]'), '');
    assert.equal(await page.textContent('[data-record-score]'), '');
    assert.equal(await page.textContent('[data-result]'), winner);
    await choose(Buffer.from(JSON.stringify(long)));
    await check('No earlier code');
    const list = page.locator('[data-record-rounds]');
    const range = page.locator('[data-record-page]');
    for (const start of [0, 100, 200, 0]) {
      await range.selectOption(String(start));
      assert.equal(await list.evaluate(e => e.start), start + 1);
      assert.deepEqual(await list.locator('li').allTextContents(),
        long.rounds.slice(start, start + 100).map(r => long.config.entries[r.winner]));
    }
    await choose(data);
    await check('No earlier code');
    assert.equal(await range.isVisible(), false);
    assert.equal(await range.locator('option').count(), 0);
    assert.equal(await list.evaluate(e => e.start), 1);
    await press('[data-clear-file]');
    assert.equal(await list.locator('li').count(), 0);
    assert.equal(writes, 0);
    console.log(engine.name(), width, winner, record.rounds.length, 'rounds, offline checks passed');
  } finally {
    await browser.close();
  }
}
