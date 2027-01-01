import { packArtwork } from '../src/lib/spin-dining.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { lookupPack, packLink, readPack } from '../src/lib/spin-pack-links.mjs';
import { findWheels, spinPresetById } from '../src/lib/spin-presets.mjs';
import { featured } from '../src/lib/spin-packs.mjs';
import { spinChoiceIconUrl } from '../src/browser/spin-art.mjs';

test('pack artwork falls back to the ordinary path for inherited object keys', () => {
  for (const id of ['constructor', 'toString', '__proto__']) {
    assert.equal(packArtwork(id), '/spin-brand/packs/' + id + '.jpg');
    assert.equal(packArtwork(id, true), '/spin-brand/packs/' + id + '.webp');
  }
});

test('exact matches outrank crossover mentions and every pack has artwork and stable links', () => {
  assert.equal(findWheels('project sekai')[0].id, 'project-sekai');
  assert.equal(findWheels('chainsaw man')[0].id, 'chainsaw-man');
  assert.equal(findWheels().length, new Set(findWheels().map((w) => w.id)).size);
  for (const id of featured) assert.ok(lookupPack(id));
  for (const { id, entries, question } of findWheels()) {
    for (const ext of ['jpg', 'webp']) assert.ok(existsSync('public' + packArtwork(id, ext === 'webp')), id);
    for (const entry of entries)
      if (spinChoiceIconUrl(entry)) assert.ok(existsSync('public' + spinChoiceIconUrl(entry)), entry);
    for (const bestOf of [0, 1, 3, 21]) {
      const config = { question, entries, bestOf };
      const url = new URL(packLink(config, id, true));
      assert.equal(url.hash, '');
      assert.deepEqual(readPack(url), config);
    }
  }
});
test('large pack edits round trip with order, Unicode and the exact enabled lineup', () => {
  const id = 'chainsaw-man';
  const names = spinPresetById[id].entries;
  assert.equal(names.length, 152);
  const config = {
    question: 'Cosplay & sketch?',
    entries: [names[1], names[0], ...names.slice(3), '🔥 + ?'],
    bestOf: 5,
  };
  const url = new URL(packLink(config, id, true));
  assert.ok(url.href.length < 250);
  assert.equal(url.searchParams.get('preset'), id);
  assert.equal(url.searchParams.get('display'), 'slots');
  assert.deepEqual(readPack(url), config);
});
test('bad edits never silently change a lineup', () => {
  for (const e of [
    [[0, 152]],
    [[2, 1]],
    [
      [0, 151],
      [0, 151],
    ],
    [-1, 2],
    [0, 0],
    [0, null],
  ]) {
    assert.equal(
      readPack(
        new URL('https://spin.loftwah.com/?preset=chainsaw-man#mix=' + encodeURIComponent(JSON.stringify({ e }))),
      ),
      null,
    );
  }
  assert.equal(lookupPack('__proto__'), undefined);
});

test('every pack offers at least four shareable questions and keeps its own lineup', async () => {
  const { questionsFor } = await import('../src/lib/spin-pack-links.mjs');
  for (const { id, entries } of findWheels()) {
    const questions = questionsFor(id);
    assert.ok(questions.length >= 4, id);
    for (const question of questions) {
      const config = { question, entries, bestOf: 3 };
      const url = new URL(packLink(config, id, true));
      assert.equal(url.hash, '', id);
      assert.deepEqual(readPack(url), config, id);
    }
  }
});

test('cast, duo and devil searches keep their questions separate and old links still play', async () => {
  const { matchingQuestion } = await import('../src/lib/spin-presets.mjs');
  const cast = lookupPack('chainsaw-man');
  assert.equal(matchingQuestion(cast, 'Chainsaw Man eighth floor'), 'Who finds a way off the eighth floor?');
  assert.equal(findWheels('Chainsaw Man', 'Anime & manga')[0].id, cast.id);
  const open = (id, key) =>
    readPack(new URL('https://spin.loftwah.com/?preset=' + id + '&variant=' + key)).question;
  assert.equal(open(cast.id, 'meowy'), 'Who would Power trust to look after Meowy?');
  assert.equal(open(cast.id, 'cosplay'), 'Who should I cosplay?');
  assert.equal(open(cast.id, 'karaoke'), 'Who gets the first song at karaoke?');
  assert.equal(open('chainsaw-man-duos', 'meowy'), lookupPack('chainsaw-man-duos').question);
  assert.match(open('chainsaw-man-devils', 'fear'), /exam week/);
});

test('takeaway choices have art and only exact brand aliases get a mark', async () => {
  const { isSpinBrand } = await import('../src/browser/spin-art.mjs');
  const menu = spinPresetById.takeaway.entries;
  assert.ok(menu.every(spinChoiceIconUrl));
  assert.equal(menu.filter(isSpinBrand).length, 8);
  for (const [alias, brand] of [["McDonald's", 'Maccas'], ['GYG', 'Guzman y Gomez'], ['  carls   jr ', 'Carl’s Jr.']]) {
    assert.ok(isSpinBrand(alias));
    assert.equal(spinChoiceIconUrl(alias), spinChoiceIconUrl(brand));
  }
  assert.equal(isSpinBrand('Subway station'), false);
  assert.equal(isSpinBrand('Burgers'), false);
});

test('a broken rounds parameter cannot silently switch the draw mode', () => {
  for (const value of ['', '0x3', '3e0', ' ', '1&rounds=3', '2', '23']) {
    assert.equal(readPack(new URL('https://spin.loftwah.com/?preset=takeaway&rounds=' + value)), null, value);
  }
});

test('two wheels share one icon request and a failed decode can retry', async (t) => {
  const { loadSpinChoiceIcons, spinChoiceIcon } = await import('../src/browser/spin-art.mjs');
  let attempts = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Image', original);
    else delete globalThis.Image;
  });
  globalThis.Image = class {
    async decode() {
      if (++attempts === 1) throw new Error('offline');
    }
  };
  await Promise.all([loadSpinChoiceIcons(['Yes', 'Yes']), loadSpinChoiceIcons(['Yes'])]);
  assert.equal(attempts, 1);
  assert.equal(spinChoiceIcon('Yes'), undefined);
  await loadSpinChoiceIcons(['Yes']);
  assert.equal(attempts, 2);
  assert.equal(spinChoiceIcon('Yes').src, '/spin-brand/choices/check.svg');
  assert.equal(loadSpinChoiceIcons(['Yes']), null);
});
