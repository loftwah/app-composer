import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4321/spin';
const engine = process.argv[3] ?? 'chromium';
const liveKits = JSON.parse(readFileSync('src/lib/spin-live-kits.json', 'utf8'));
const bpm = {
  'Night Bus': 142, 'Block Party': 106, 'Jazz Club': 104, 'Tape Room': 86, Carnival: 122,
  Stomp: 98, 'Boom Bap': 92, Trap: 140, 'Acid House': 124, Warehouse: 135, Jungle: 168,
  'Dusty Vinyl': 82, 'Miami Bass': 128, 'UK Garage': 132, 'Bit Crush': 115, 'Dub Space': 74,
  'Neon Disco': 118, Hardcore: 178, 'Found Rhythm': 83,
};
const browser = await engines[engine].launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__starts = [];
    window.__stops = [];
    const proto = AudioBufferSourceNode.prototype;
    const { start, stop } = proto;
    proto.start = function (...args) {
      const buffer = this.buffer;
      const info = { duration: buffer?.duration ?? 0, when: args[0] ?? 0, at: performance.now() };
      if (buffer && buffer.duration > 2) {
        const data = buffer.getChannelData(0);
        let peak = 0, clipped = 0;
        for (let i = 0; i < data.length; i++) {
          const a = Math.abs(data[i]);
          if (a > peak) peak = a;
          if (a >= 0.999) clipped++;
        }
        info.peak = peak;
        info.clipped = clipped;
      }
      window.__starts.push(info);
      return start.apply(this, args);
    };
    proto.stop = function (...args) {
      window.__stops.push(this.buffer?.duration ?? 0);
      return stop.apply(this, args);
    };
  });
  await page.goto(host + '?sound=jazz-club-0', { waitUntil: 'domcontentloaded' });
  const deck = page.locator('[data-deck][open]');
  await deck.waitFor();
  await deck.locator('[data-mode="layer"]').click();

  const expected = [
    liveKits['Jazz Club'][2].layers[0].ms / 1000,
    liveKits['Jazz Club'][2].rr[0].ms / 1000,
    liveKits['Jazz Club'][2].rr[1].ms / 1000,
  ];
  for (const combo of ['Shift+d', 'd', 'd']) {
    const before = await page.evaluate(() => window.__starts.length);
    await page.keyboard.press(combo);
    await page.waitForFunction((n) => window.__starts.length > n, before);
  }
  const durations = await page.evaluate(() => window.__starts.slice(-3).map((s) => s.duration));
  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(durations[i] - expected[i]) < 0.04, `voice ${i}: ${durations[i]} vs ${expected[i]}`);
  }
  assert.ok(new Set(durations.map((d) => Math.round(d * 1000))).size >= 2, 'layers/round robin differ');

  await page.evaluate(() => { window.__stops = []; });
  await page.keyboard.press('f');
  await page.keyboard.press('d');
  await page.waitForFunction(() => window.__stops.length > 0);
  assert.ok((await page.evaluate(() => window.__stops.length)) >= 1, 'hat choke stops the open hat');

  const picker = deck.locator('[data-bank-picker]');
  const beat = deck.locator('[data-beat]');
  const measured = [];
  for (const name of Object.keys(bpm)) {
    await picker.selectOption(name);
    await page.evaluate(() => { window.__starts = []; });
    await beat.click();
    await page.waitForFunction(() => window.__starts.some((s) => s.duration > 2), null, { timeout: 20000 });
    const info = await page.evaluate(() => window.__starts.find((s) => s.duration > 2));
    assert.ok(info.peak !== undefined && info.peak <= 0.86, `${name} peak ${info.peak}`);
    assert.equal(info.clipped, 0, name + ' clipped groove');
    const expectedDuration = 480 / bpm[name];
    assert.ok(Math.abs(info.duration - expectedDuration) < 0.01, `${name}: ${info.duration} vs ${expectedDuration}`);
    measured.push([name, +info.peak.toFixed(3)]);
    await beat.click();
    await beat.locator('xpath=self::*[@aria-pressed="false"]').waitFor();
  }

  await picker.selectOption('Trap');
  const before = await page.evaluate(() => window.__starts.length);
  for (let i = 0; i < 24; i++) await page.keyboard.press('a');
  await page.waitForFunction((n) => window.__starts.length >= n + 24, before);
  assert.deepEqual(errors, []);
  console.log('voice layers/RR, live hat choke, 19 clean grooves and rapid triggers passed', measured.slice(0, 3));
} finally {
  await browser.close();
}
