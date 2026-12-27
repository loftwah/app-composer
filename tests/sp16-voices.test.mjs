import { kits, synth } from "../public/sp16/library.js";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

// Energy through a single pole near either end of the spectrum. These are
// relative indicators, not brickwall bands, loudness or a model of hearing.
function measure(a, rate) {
  const alpha = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const bass = alpha(125),
    treble = alpha(6000);
  let lo = 0,
    mid = 0,
    power = 0,
    low = 0,
    high = 0,
    peak = 0,
    attack = 0,
    dc = 0;
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    dc += v;
    lo += bass * (v - lo);
    mid += treble * (v - mid);
    power += v * v;
    low += lo * lo;
    high += (v - mid) ** 2;
    peak = Math.max(peak, Math.abs(v));
    if (i < rate * 0.01) attack += v * v;
  }
  const n = (x) => +x.toFixed(5);
  return {
    peak: n(peak),
    rms: n(Math.sqrt(power / a.length)),
    dc: n(dc / a.length),
    bass: n(low / power),
    treble: n(high / power),
    attack: n(attack / power),
  };
}

for (const sampleRate of [44100, 48000])
  test("SP-16 transients and tone at " + sampleRate, () => {
    const ctx = {
      sampleRate,
      createBuffer(_, length) {
        const samples = new Float32Array(length);
        return { getChannelData: () => samples };
      },
    };
    const report = [];
    for (const kit of kits)
      for (const pad of kit.pads) {
        const m = measure(synth(ctx, pad.id).getChannelData(0), sampleRate);
        report.push({ kit: kit.name, pad: pad.name, ...m });
        assert.ok(
          m.peak < 0.9 && m.rms > 0.008 && m.rms < 0.5 && Math.abs(m.dc) < 0.04,
          pad.id,
        );
        if (pad.name === "Kick")
          assert.ok(m.bass > 0.29 && m.attack > 0.09, pad.id);
        if (["Closed hat", "Open hat", "Shaker"].includes(pad.name))
          assert.ok(m.bass < 0.02, pad.id);
      }
    if (process.env.SP16_RENDER)
      writeFileSync(
        process.env.SP16_RENDER + "/pads-" + sampleRate + ".json",
        JSON.stringify(report, null, 2),
      );
  });
