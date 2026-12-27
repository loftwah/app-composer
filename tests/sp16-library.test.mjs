import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { kits, presets, synth } from "../public/sp16/library.js";

test("all original scores have playable, non-overlapping events", () => {
  assert.ok(presets.length >= 100);
  assert.equal(new Set(presets.map((p) => p.name)).size, presets.length);
  assert.equal(
    new Set(
      presets.map((p) => JSON.stringify(p.hits.map((h) => h.slice(0, 2)))),
    ).size,
    presets.length,
  );
  for (const p of presets) {
    assert.ok(
      kits[p.kit] &&
        p.bpm >= 40 &&
        p.bpm <= 240 &&
        p.swing >= 0 &&
        p.swing <= 50,
    );
    assert.ok([16, 32, 64].includes(p.steps));
    assert.equal(
      p.hits.length,
      new Set(p.hits.map(([i, t]) => i + ":" + t)).size,
      p.name,
    );
    for (const [i, t, v] of p.hits)
      assert.ok(
        kits[p.kit].pads[i] &&
          Number.isInteger(t) &&
          t >= 0 &&
          t < p.steps &&
          v > 0 &&
          v <= 1,
        p.name,
      );
  }
});

test("all 800 one-shots render distinct finite PCM at safe peaks with quiet boundaries", () => {
  const ctx = {
    sampleRate: 44100,
    createBuffer(channels, length) {
      const a = new Float32Array(length);
      return { getChannelData: () => a };
    },
  };
  assert.ok(kits.length >= 50);
  const hashes = new Set();
  for (const kit of kits) {
    assert.equal(kit.pads.length, 16);
    for (const pad of kit.pads) {
      const pcm = synth(ctx, pad.id).getChannelData(0);
      const hash = createHash("sha256").update(pcm).digest("hex");
      assert.ok(!hashes.has(hash), pad.id);
      hashes.add(hash);
      const peak = pcm.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
      assert.ok(
        peak > 0.2 &&
          peak < 0.9 &&
          pcm[0] === 0 &&
          Math.abs(pcm.at(-1)) < 0.005,
        pad.id,
      );
    }
  }
});
