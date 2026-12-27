import assert from 'node:assert/strict';
import test from 'node:test';
import { setSkin } from '../src/browser/spin-skins.mjs';
import { paintSpinWheel } from '../src/browser/spin-wheel.mjs';

test('only moving dense wheels reuse sectors, with live labels and a fresh result', (t) => {
  t.after(() => setSkin('arcade'));
  const layers = [];
  const labels = [];
  const noop = () => {};
  function context(canvas) {
    return new Proxy({
      canvas,
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: () => ({ width: 40 }),
      fillText: (text) => labels.push(text),
      drawImage: (image) => layers.push(image),
    }, { get: (target, key) => target[key] ?? noop });
  }
  const ownerDocument = {
    createElement: () => ({ addEventListener(event, callback) {
      assert.equal(event, 'contextlost');
      this.lost = callback;
    }, getContext() { return context(this); } }),
  };
  const canvas = { ownerDocument, width: 1120, height: 1120 };
  const ctx = context(canvas);
  const choices = Array.from({ length: 24 }, (_, i) => String(i));
  const frame = (options = {}) => paintSpinWheel(ctx, choices, 0.4, { moving: true, ...options });
  frame();
  assert.equal(layers[0].width, 912);
  choices[0] = 'Changed';
  frame();
  assert.equal(layers[1], layers[0]);
  assert.ok(labels.includes('Changed'));
  setSkin('reef');
  frame();
  choices.push('Extra');
  frame();
  canvas.width = canvas.height = 560;
  frame();
  assert.equal(layers[4].width, 456);
  assert.equal(new Set(layers).size, 4);
  frame({ winner: 2 });
  frame({ moving: false });
  assert.equal(layers.length, 5);
  assert.ok(layers.every(layer => layer.width === 0));
  frame();
  assert.notEqual(layers[5], layers[4]);
  layers[5].lost();
  assert.equal(layers[5].width, 0);
  frame();
  assert.equal(layers[6].width, 456);
  choices.length = 23;
  frame();
  choices.push('Extra');
  ownerDocument.createElement = () => ({ getContext: () => null });
  frame();
  assert.equal(layers.length, 7);
  assert.equal(layers[6].width, 0);
});
