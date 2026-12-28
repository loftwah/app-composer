import assert from 'node:assert/strict';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4361/spin';
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(9000);
  const errors = [];
  const clips = new Set();
  p.on('response', (response) => {
    if (response.ok() && response.url().includes('/spin-brand/sounds/')) clips.add(response.url());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.played = [];
    window.loops = [];
    for (const proto of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const original = proto.start;
      proto.start = function (...args) {
        const result = original.apply(this, args);
        if (this.loop) window.loops.push(this.buffer.duration);
        window.played.push(this.buffer?.duration ?? 0);
        return result;
      };
    }
  });
  let allowLogo;
  const logoReady = new Promise(resolve => { allowLogo = resolve; });
  await p.route('**/spin-brand/loftwahfm.webp', async route => {
    await logoReady;
    await route.continue();
  }, { times: 1 });
  await p.goto(host, { waitUntil: 'domcontentloaded' });
  await p.locator('[data-pad]:visible').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const [width, columns] of [
    [1280, 4],
    [844, 4],
    [390, 4],
    [320, 4],
  ]) {
    await p.setViewportSize({ width, height: 844 });
    const pads = await p
      .locator('[data-pad]:visible')
      .evaluateAll((nodes) =>
        nodes.map((el) => [el.offsetLeft, el.offsetTop, el.scrollWidth - el.clientWidth]),
      );
    assert.equal(pads.length, 16);
    assert.equal(new Set(pads.map(([x]) => x)).size, columns, 'columns at ' + width);
    assert.equal(new Set(pads.map(([, y]) => y)).size, 16 / columns);
    assert.ok(pads.every(([, , overflow]) => overflow <= 1));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const board = p.locator('[data-console]');
  const choose = async (root, name) => {
    await root.locator('[data-bank-picker]').selectOption(name);
    await root.locator('[data-mode=layer]').focus();
  };
  const quickPad = p.locator('[data-pad="0"]');
  await board.locator('[data-bank-step="1"]').click();
  assert.equal(await quickPad.getAttribute('aria-label'), 'Play Crowd roar');
  const height = await p.locator('[data-console]').evaluate((el) => el.offsetHeight);
  const position = await quickPad.evaluate(n => n.offsetTop);
  allowLogo();
  await board.locator('[data-drum-logo]').evaluate(img => img.decode());
  assert.equal(await quickPad.evaluate(n => n.offsetTop),position,'Logo loading moved the pads');
  await quickPad.hover();
  await p.mouse.down();
  await p.waitForFunction(() => window.played.length === 1);
  await p.mouse.up();
  await p.locator('[data-quick-cut]').click();
  assert.equal(await p.evaluate(() => window.played.length), 1);
  assert.equal(await p.locator('[data-playing]').count(), 0);
  assert.equal(await p.locator('[data-console]').evaluate((el) => el.offsetHeight), height);
  await p.locator('[data-quick-volume]').fill('45');
  assert.equal(await p.locator('[data-pad-volume]').inputValue(), '45');
  await p.locator('[data-quick-mute]').click();
  await quickPad.click();
  assert.equal(await p.evaluate(() => window.played.length), 1);
  await p.locator('[data-quick-mute]').click();
  await p.locator('[data-quick-random]').click();
  await p.waitForFunction(() => window.played.filter((duration) => duration > 0).length === 2);
  const mode = (name) => board.locator('[data-mode="' + name + '"]');
  await board.locator('[data-quick-cut]').click();
  await board.locator('[data-bank-step="-1"]').click();
  await quickPad.click();
  await board.locator('[data-pad="1"]').click();
  await p.waitForFunction(() => document.querySelectorAll('[data-pad][data-playing]').length === 2);
  await mode('cut').click();
  await quickPad.click();
  await board.locator('[data-pad="1"]').click();
  await board.locator('[data-pad="1"][data-playing]').waitFor();
  assert.equal(await board.locator('[data-playing]').count(), 1);
  const shortcuts = 'asdfjkl;qweruiop';
  for (const bank of await board.locator('[data-bank-picker] option').allTextContents()) {
    await choose(board, bank);
    assert.equal(await board.evaluate((el) => el.offsetHeight), height, bank);
    for (const [index, shortcut] of [...shortcuts.slice(0, 8)].entries()) {
      const pad = board.locator('[data-pad="' + index + '"]');
      assert.equal(await pad.locator('kbd').textContent(), shortcut.toUpperCase());
      const count = await p.evaluate(() => window.played.length);
      await p.keyboard.press(shortcut);
      await p.waitForFunction((before) => window.played.length > before, count);
      assert.equal(
        await board.locator('[data-pad-status]').textContent(),
        await pad.locator('strong').textContent(),
      );
    }
  }
  await p.keyboard.press('0');
  await board.locator('[data-quick-volume]').focus();
  await p.keyboard.press('a');
  assert.equal(await board.locator('[data-playing]').count(), 0);
  await p.goto(host + '?sound=horn');
  const item = (id) => p.locator('[data-' + id + ']');
  const click = (id) => item(id).click();
  await item('deck').waitFor();
  assert.equal(await item('deck-status').textContent(), 'Air horn');
  assert.equal(await p.evaluate(() => window.played.length), 0);
  const dialog = item('deck');
  assert.equal(await dialog.locator('[data-mode="cut"]').getAttribute('aria-pressed'), 'true');
  await dialog.locator('[data-mode="layer"]').click();
  assert.equal(await mode('layer').getAttribute('aria-pressed'), 'true');
  await p.setViewportSize({ width: 320, height: 640 });
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  assert.equal(
    await dialog
      .locator('[data-key]:visible')
      .evaluateAll((keys) => new Set(keys.map((k) => k.offsetTop)).size),
    4,
  );
  await p.setViewportSize({ width: 390, height: 844 });
  const bounds = await p.locator('.deck .keys').boundingBox();
  const geometry = () =>
    dialog.evaluate((d) =>
      [...d.querySelectorAll('[data-key],[data-bank-picker],[data-record]')].map((el) => [
        el.offsetLeft,
        el.offsetTop,
        el.offsetWidth,
        el.offsetHeight,
      ]),
    );
  const initial = await geometry();
  const names = new Set();
  for (const name of await dialog.locator('[data-bank-picker] option').allTextContents()) {
    await choose(dialog, name);
    assert.equal(await dialog.locator('[data-key]:visible').count(), 16);
    assert.equal(await dialog.locator('[data-recorder]:visible').count(), 1);
    const box = await p.locator('.deck .keys').boundingBox();
    assert.equal(box.width, bounds.width);
    assert.equal(box.height, bounds.height);
    assert.deepEqual(await geometry(), initial, name);
    for (const key of await dialog.locator('[data-key]:visible').all()) {
      const index = Number(await key.getAttribute('data-key'));
      const shortcut = shortcuts[index];
      assert.equal(
        await key.getAttribute('aria-keyshortcuts'),
        (index < 8 ? index + 1 + ' ' : '') + shortcut.toUpperCase(),
      );
      const label = await key.getAttribute('aria-label');
      names.add(label);
      const count = await p.evaluate(() => window.played.length);
      await key.click();
      await p.waitForFunction((before) => window.played.length > before, count, { timeout: 5000 });
      const beforeKey = await p.evaluate(() => window.played.length);
      await p.keyboard.press(shortcut);
      await p.waitForFunction((before) => window.played.length > before, beforeKey);
      assert.equal(await item('deck-status').textContent(), await key.locator('strong').textContent());
      const active = await p.locator('[data-key][data-playing]').count();
      assert.ok(active <= ((await dialog.locator('[data-kit], [data-recorder]:visible').count()) ? 16 : 4));
      assert.ok(
        await p.evaluate(() => {
          const inline = [...document.querySelectorAll('[data-pad]')];
          return [...document.querySelectorAll('[data-key]')].every(
            (key, i) => key.hasAttribute('data-playing') === inline[i].hasAttribute('data-playing'),
          );
        }),
      );
    }
  }
  assert.equal(names.size, 392);
  assert.ok(clips.size >= 273 && clips.size <= 409, 'clip files: ' + clips.size);
  await p.keyboard.press('0');
  assert.equal(await item('playing').count(), 0);
  for (const kit of ['Boom Bap', 'Trap', 'Arcade', 'Reacts']) {
    await choose(dialog, kit);
    await dialog.locator('[data-beat]').click();
    await dialog.locator('[data-beat][aria-pressed=true]').waitFor();
    const duration = 480 / (kit === 'Trap' ? 140 : 92);
    await p.waitForFunction((expected) => Math.abs(window.loops.at(-1) - expected) < 0.001, duration);
    await p.keyboard.press('a');
    await dialog.locator('[data-key="0"][data-playing]').waitFor();
    assert.equal(await dialog.locator('[data-beat]').getAttribute('aria-pressed'), 'true');
    await click('cut');
    assert.equal(await dialog.locator('[data-beat]').getAttribute('aria-pressed'), 'false');
  }
  // FX clips record as played. Only pads 9–16 light for the stock beat.
  await choose(dialog, 'Reacts');
  await dialog.locator('[data-beat]').click();
  await dialog.locator('[data-key="8"][data-strike]').waitFor();
  assert.equal(await dialog.locator('[data-key="0"][data-strike]').count(), 0);
  await click('cut');
  await dialog.locator('[data-record]').click();
  await p.keyboard.press('a');
  await dialog.locator('[data-key="0"][data-playing]').waitFor();
  await dialog.locator('[data-record]').click();
  await click('cut');
  await choose(dialog, 'Hype');
  assert.equal(await dialog.locator('[data-loop]').isDisabled(), true);
  await choose(dialog, 'Reacts');
  const previous = await p.evaluate(() => window.played.length);
  await dialog.locator('[data-loop]').click();
  await p.waitForFunction((n) => window.played.length > n, previous);
  await click('cut');
  await click('deck-mute');
  await click('key="2"');
  assert.equal(await item('playing').count(), 0);
  await click('deck-mute');
  await choose(dialog, 'Reacts');
  await p.keyboard.press('2');
  await item('playing').first().waitFor();
  await click('win-pad');
  await p.getByRole('button', { name: 'Close quick pads' }).click();
  await p.goto(host + '?preset=trip-japan');
  await board.locator('[data-open-deck]').click();
  assert.equal(await dialog.locator('[data-win-choice]').inputValue(), 'horn');
  await p.keyboard.press('Escape');
  if (['127.0.0.1', 'localhost'].includes(new URL(host).hostname)) {
    await click('spin-now');
    await p.waitForFunction(() => window.played.some((d) => Math.abs(d - 1.986) < 0.12));
  }
  await item('change-question').click();
  const submit = p.locator('[data-write-question] button');
  assert.equal(await submit.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(91, 255, 241)');
  await p.locator('#new-question').fill('Who goes first?');
  await submit.click();
  await item('spin-heading').filter({ hasText: 'Who goes first?' }).waitFor();
  await board.locator('[data-win-choice]').focus();
  await board.locator('[data-win-choice]').selectOption('boo');
  assert.equal(await p.evaluate(() => localStorage.getItem('spin-deck-win')), 'boo');
  await p.reload();
  await board.locator('[data-open-deck]').click();
  assert.equal(await dialog.locator('[data-win-choice]').inputValue(), 'boo');
  await dialog.locator('[data-win-choice]').selectOption('fx-ding');
  assert.equal(await board.locator('[data-win-choice]').inputValue(), 'fx-ding');
  await dialog.locator('[data-reset-pad]').click();
  await p.keyboard.press('Escape');
  await p.reload();
  assert.equal(await board.locator('[data-win-choice]').inputValue(), '');
  assert.equal(await board.locator('[data-reset-pad]').isDisabled(), true);
  await p.setViewportSize({ width: 1280, height: 844 });
  await choose(board, 'Trap');
  assert.equal(await board.locator('[data-bank-picker]').inputValue(), 'Trap');
  assert.equal(await quickPad.getAttribute('aria-label'), 'Play Trap Kick');
  const map = 'ZXCV;,./QWER1230';
  await p.evaluate((value) => {
    localStorage.setItem('spin-deck-pad-map', value);
    window.dispatchEvent(new CustomEvent('sp16-keys', { detail: value }));
  }, map);
  assert.equal(await board.locator('[data-layout]').textContent(), 'Keys · SP-16');
  assert.equal(await quickPad.getAttribute('aria-keyshortcuts'), 'Z');
  for (const i of [0, 4, 5, 6, 7, 15]) {
    const before = await p.evaluate(() => window.played.length);
    await p.keyboard.press(map[i]);
    await p.waitForFunction((n) => window.played.length > n, before);
    const title = await board.locator('[data-pad="' + i + '"] strong').textContent();
    assert.equal(await board.locator('[data-pad-status]').textContent(), title);
  }
  const before = await p.evaluate(() => window.played.length);
  await p.keyboard.press('8');
  assert.equal(await p.evaluate(() => window.played.length), before);
  for (const label of ['Home', '4×4', 'SP-16']) {
    await board.locator('[data-layout]').click();
    assert.equal(await board.locator('[data-layout]').textContent(), 'Keys · ' + label);
  }
  await p.reload();
  await board.locator('[data-open-deck]').click();
  assert.equal(await dialog.locator('[data-layout]').textContent(), 'Keys · SP-16');
  await dialog.locator('[data-layout]').click();
  await p.reload();
  await board.locator('[data-open-deck]').click();
  assert.equal(await dialog.locator('[data-layout]').textContent(), 'Keys · Home');
  await dialog.locator('[data-layout]').click();
  assert.equal(
    await dialog
      .locator('[data-key] kbd')
      .allTextContents()
      .then((keys) => keys.join('')),
    'ZXCVASDFQWER1234',
  );
  await p.keyboard.press('Escape');
  await p.locator('.stage-nav [data-open-deck]').click();
  await p.locator('#sp16[open]').waitFor();
  assert.deepEqual(errors, []);
  console.log('392 pads, bank dimensions, mute, shortcuts, stop, deep link and win preference passed');
} finally {
  await browser.close();
}
