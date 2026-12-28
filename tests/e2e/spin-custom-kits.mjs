import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4321/spin';
const engine = process.argv[3] ?? 'chromium';
const soundFile = (name, source) => ({ name, mimeType: 'audio/mpeg', buffer: readFileSync('public/spin-brand/sounds/' + source) });

async function openDeck(page) {
  const deck = page.locator('[data-deck]');
  if (!(await deck.evaluate((el) => el.open))) await page.locator('[data-console] [data-open-deck]').click();
  await deck.locator('[data-kit-tools]').waitFor();
  return deck;
}

const folder = mkdtempSync(join(tmpdir(), 'spin-custom-kit-'));
mkdirSync(join(folder, 'loft kit'));
const folderDir = join(folder, 'loft kit');
copyFileSync('public/spin-brand/sounds/bap-kick.mp3', join(folderDir, 'Kick Deep.mp3'));
copyFileSync('public/spin-brand/sounds/bap-snare.mp3', join(folderDir, 'Snare Punch.mp3'));
copyFileSync('public/spin-brand/sounds/bap-clap.mp3', join(folderDir, 'clap.mp3'));
copyFileSync('public/spin-brand/sounds/bap-kick.mp3', join(folderDir, '._Kick Deep.mp3'));
copyFileSync('public/spin-brand/sounds/bap-kick.mp3', join(folderDir, 'readme.txt'));

const browser = await engines[engine].launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__starts = [];
    const proto = AudioBufferSourceNode.prototype;
    const original = proto.start;
    proto.start = function (...args) {
      window.__starts.push({ duration: this.buffer?.duration ?? 0 });
      return original.apply(this, args);
    };
  });
  await page.goto(host, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-pad]:visible').first().waitFor();
  const deck = await openDeck(page);
  const picker = deck.locator('[data-bank-picker]');
  const keys = deck.locator('[data-key]');
  const status = deck.locator('[data-deck-status]');
  assert.equal(await picker.locator('optgroup[label="My kits"] option').count(), 0);

  await picker.selectOption('Jazz Club');
  await deck.locator('[data-kit-name]').fill('Jazz Copy');
  await deck.locator('[data-kit-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('Saved “Jazz Copy”'));
  assert.equal(await picker.inputValue(), 'Jazz Copy');
  assert.equal(await picker.locator('optgroup[label="My kits"] option').count(), 1);
  assert.equal(await keys.nth(0).locator('strong').textContent(), 'Kick');
  await deck.locator('[data-kit-name]').fill('Jazz Two');
  await deck.locator('[data-kit-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('Saved “Jazz Two”'));
  assert.equal(await picker.inputValue(), 'Jazz Two');
  assert.equal(await picker.locator('optgroup[label="My kits"] option').first().getAttribute('value'), 'Jazz Two');
  await deck.locator('[data-kit-delete]').click();
  await deck.locator('[data-kit-delete]').click();
  await page.waitForFunction(() => document.querySelector('[data-deck] [data-bank-picker]').value === 'Reacts');
  assert.equal(await picker.locator('optgroup[label="My kits"] option').count(), 0);

  const filesInput = deck.locator('[data-kit-files]');
  await filesInput.setInputFiles([
    soundFile('kick-01.mp3', 'bap-kick.mp3'),
    soundFile('snare-01.mp3', 'bap-snare.mp3'),
    soundFile('hi hat closed.mp3', 'bap-hat.mp3'),
    soundFile('open hat.mp3', 'bap-open.mp3'),
    soundFile('clap.mp3', 'bap-clap.mp3'),
    soundFile('rim.mp3', 'bap-rim.mp3'),
  ]);
  await page.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('Added 6 sounds'));
  assert.equal(await picker.inputValue(), 'My kit');
  assert.equal(await picker.locator('optgroup[label="My kits"] option').count(), 1);
  assert.equal(await keys.nth(0).locator('strong').textContent(), 'Kick');
  assert.equal(await keys.nth(1).locator('strong').textContent(), 'Snare');
  assert.equal(await keys.nth(2).locator('strong').textContent(), 'Hi-hat');
  assert.equal(await keys.nth(3).locator('strong').textContent(), 'Open hat');
  assert.equal(await keys.nth(4).locator('strong').textContent(), 'Clap');
  assert.equal(await keys.nth(5).locator('strong').textContent(), 'Rim');
  assert.equal(await keys.nth(0).getAttribute('data-local'), '');
  assert.equal(await deck.locator('[data-win-pad]').isDisabled(), true);
  await keys.nth(0).click();
  await page.waitForFunction(() => window.__starts.length === 1);
  const kickDuration = await page.evaluate(() => window.__starts[0].duration);
  assert.ok(kickDuration > 0.3 && kickDuration < 1, 'local kick duration ' + kickDuration);
  await deck.locator('[data-copy-pad]').click();
  assert.match(await status.textContent(), /Local sounds stay/);

  await deck.locator('[data-kit-dir]').setInputFiles(folderDir);
  await page.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('loft kit'));
  assert.equal(await picker.inputValue(), 'loft kit');
  assert.match(await status.textContent(), /Added 3 sounds/);
  assert.equal(await keys.nth(0).locator('strong').textContent(), 'Kick');
  assert.equal(await keys.nth(1).locator('strong').textContent(), 'Snare');
  assert.equal(await keys.nth(4).locator('strong').textContent(), 'Clap');
  assert.equal(await keys.nth(0).getAttribute('data-local'), '');
  assert.equal(await keys.nth(2).getAttribute('data-local'), null);

  const beforeDrop = await page.evaluate(() => window.__starts.length);
  await page.evaluate(async () => {
    const bytes = await (await fetch('/spin-brand/sounds/bap-tom.mp3')).arrayBuffer();
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'my tom.mp3', { type: 'audio/mpeg' }));
    const pad = document.querySelector('[data-deck] [data-key="0"]');
    pad.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    pad.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });
  await page.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('my tom.mp3'));
  assert.match(await status.textContent(), /Replaced Kick with my tom\.mp3 in “loft kit”/);
  await keys.nth(0).click();
  await page.waitForFunction((count) => window.__starts.length > count, beforeDrop);
  const tomDuration = await page.evaluate((i) => window.__starts[i].duration, beforeDrop);
  assert.ok(Math.abs(tomDuration - kickDuration) > 0.05 || tomDuration > 0.3, 'dropped tom duration ' + tomDuration);

  const downloadPromise = page.waitForEvent('download');
  await deck.locator('[data-kit-export]').click();
  const download = await downloadPromise;
  const kitFile = readFileSync(await download.path(), 'utf8');
  const parsed = JSON.parse(kitFile);
  assert.equal(parsed.format, 'spin-kit');
  assert.equal(parsed.name, 'loft kit');
  assert.equal(parsed.pads.length, 16);
  assert.equal(parsed.pads[0].type, 'local');
  assert.equal(parsed.pads[0].name, 'my tom.mp3');
  assert.ok(parsed.pads[0].audio.length > 1000);
  assert.equal(parsed.pads[2].type, 'factory');

  const secondContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const second = await secondContext.newPage();
  second.setDefaultTimeout(15000);
  const secondErrors = [];
  second.on('pageerror', (error) => secondErrors.push(error.message));
  await second.addInitScript(() => {
    window.__starts = [];
    const proto = AudioBufferSourceNode.prototype;
    const original = proto.start;
    proto.start = function (...args) {
      window.__starts.push({ duration: this.buffer?.duration ?? 0 });
      return original.apply(this, args);
    };
  });
  await second.goto(host, { waitUntil: 'domcontentloaded' });
  await second.locator('[data-pad]:visible').first().waitFor();
  const deck2 = await openDeck(second);
  await deck2.locator('[data-kit-project]').setInputFiles({
    name: 'loft-kit.spinkit.json',
    mimeType: 'application/json',
    buffer: Buffer.from(kitFile),
  });
  await second.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('Opened kit file'));
  assert.equal(await deck2.locator('[data-bank-picker]').inputValue(), 'loft kit');
  await deck2.locator('[data-key="0"]').click();
  await second.waitForFunction(() => window.__starts.length === 1);
  assert.ok((await second.evaluate(() => window.__starts[0].duration)) > 0.3);

  await second.reload({ waitUntil: 'domcontentloaded' });
  await second.locator('[data-pad]:visible').first().waitFor();
  await second.waitForFunction(async () => {
    const picker = document.querySelector('[data-deck] [data-bank-picker]');
    return picker && picker.querySelector('optgroup[label="My kits"] option[value="loft kit"]');
  });
  const deck3 = await openDeck(second);
  await deck3.locator('[data-bank-picker]').selectOption('loft kit');
  await deck3.locator('[data-key="0"]').click();
  await second.waitForFunction(() => window.__starts.some((entry) => entry.duration > 0.3));
  assert.match(await deck3.locator('[data-key="0"]').locator('strong').textContent(), /Kick/);

  await deck3.locator('[data-kit-project]').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"wrong"}'),
  });
  await second.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('not a Spin kit file'));
  await deck3.locator('[data-kit-delete]').click();
  await second.waitForFunction(() => document.querySelector('[data-deck-status]').textContent.includes('Tap Delete again'));
  await deck3.locator('[data-kit-delete]').click();
  await second.waitForFunction(() => document.querySelector('[data-bank-picker]').value === 'Reacts');
  assert.equal(await deck3.locator('[data-bank-picker] optgroup[label="My kits"] option').count(), 0);

  assert.deepEqual(errors, []);
  assert.deepEqual(secondErrors, []);
  await secondContext.close();
  console.log('custom files, folder import, pad drop, kit export/import, reload persistence, delete and validation passed');
} finally {
  await browser.close();
  rmSync(folder, { recursive: true, force: true });
}
