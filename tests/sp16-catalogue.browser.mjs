// Run with an isolated server at /sp16/ or pass the production origin.
// SP16_RENDER stores only original built-in SP-16 audio. No project imports.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const api = await loadPlaywright();
const browser = await api[process.env.SP_BROWSER || "chromium"].launch();
const dir = process.env.SP16_RENDER;
try {
  if (dir) await mkdir(dir, { recursive: true });
  const page = await browser.newPage();
  await page.goto(
    new URL("/sp16/", process.argv[2] || "http://127.0.0.1:4416").href,
  );
  const { bands, grooves } = await page.evaluate(async () => {
    const { backing } = await import("/sp16/backing.js");
    const { presets } = await import("/sp16/library.js");
    const { fresh, validate } = await import("/sp16/project.js");
    const { Engine } = await import("/sp16/audio.js");
    window.render = async ({ index, kind, rate, save, section }) => {
      const project = fresh(kind === "groove" ? index : 0);
      let name = presets[project.preset].name,
        steps = project.patterns[0].length;
      if (kind !== "groove") {
        const song = backing[index];
        name = song.title;
        project.backing = index;
        project.bpm = song.bpm;
        if (section) [project.bandStart, project.bandBars] = section;
        steps = (project.bandBars || song.bars.length - project.bandStart) * 16;
      }
      validate(project);
      const engine = new Engine(() => project);
      const wav = await engine.exportWav(kind, rate);
      const samples = new Int16Array(await wav.arrayBuffer(), 44);
      let peak = 0,
        power = 0,
        h = 0,
        delta = 0,
        clip = 0;
      let beat = 0;
      const beats = [];
      for (let i = 0; i < samples.length; i++) {
        const v = samples[i] / 32768;
        peak = Math.max(Math.abs(v), peak);
        power += v * v;
        beat += v * v;
        if ((i + 1) % Math.round((rate * 120) / project.bpm) === 0) {
          beats.push(
            +Math.sqrt(beat / ((rate * 120) / project.bpm)).toFixed(5),
          );
          beat = 0;
        }
        if (i >= 2)
          delta = Math.max(
            delta,
            Math.abs(samples[i] - samples[i - 2]) / 32768,
          );
        if (Math.abs(v) > 0.999) clip++;
        h = (Math.imul(h, 31) + samples[i]) | 0;
      }
      const encoded = save
        ? await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.readAsDataURL(wav);
          })
        : null;
      const seam = Math.max(
        ...[0, 1].map(
          (c) => Math.abs(samples[c] - samples[samples.length - 2 + c]) / 32768,
        ),
      );
      return {
        name,
        kind,
        index,
        rate,
        section,
        frames: samples.length / 2,
        expected: Math.round((rate * steps * 15) / project.bpm),
        peak,
        rms: Math.sqrt(power / samples.length),
        hash: h,
        delta,
        clip,
        seam,
        beats,
        encoded,
      };
    };
    return { bands: backing.length, grooves: presets.length };
  });
  assert.ok(bands >= 24 && grooves >= 100);
  for (const rate of [44100, 48000]) {
    const results = [];
    async function check(kind, index, example, section) {
      const save = !!(example && dir && rate === 44100);
      const { encoded, ...row } = await page.evaluate((x) => window.render(x), {
        kind,
        index,
        rate,
        section,
        save,
      });
      if (save)
        await writeFile(
          dir + "/" + example + ".wav",
          Buffer.from(encoded, "base64"),
        );
      results.push(row);
      assert.equal(row.frames, row.expected, row.name);
      assert.ok(
        row.rms > 0.003 && row.peak < 0.99 && !row.clip && row.seam < 0.035,
        JSON.stringify(row),
      );
      if (kind === "band")
        assert.ok(
          !row.beats.some((v, i) => v < 0.0005 && row.beats[i - 1] < 0.0005),
          row.name + " lost the pulse for two beats",
        );
      return row;
    }
    for (let i = 0; i < grooves; i++)
      await check(
        "groove",
        i,
        [0, 28, 100, 110].includes(i) ? "beat-" + i : null,
      );
    for (let i = 0; i < bands; i++)
      await check("band", i, [3, 7, 16].includes(i) ? "band-" + i : null);
    const mix = await check("mix", 3, "mix-93");
    const drums = await check("drums", 3, "drums-93");
    assert.equal(mix.frames, drums.frames);
    const band = results.find((r) => r.kind === "band" && r.index === 3);
    assert.equal(new Set([mix.hash, drums.hash, band.hash]).size, 3);
    assert.equal(new Set(results.map((r) => r.hash)).size, results.length);
    const verse = await check("band", 3, null, [0, 4]),
      breakdown = await check("band", 3, null, [8, 4]);
    assert.notEqual(verse.hash, breakdown.hash);
    if (dir)
      await writeFile(
        dir + "/catalogue-" + rate + ".json",
        JSON.stringify(results, null, 2),
      );
    console.log(browser.browserType().name(), rate, {
      grooves,
      bands,
      peak: Math.max(...results.map((x) => x.peak)),
      maxSeam: Math.max(...results.map((x) => x.seam)),
      minRms: Math.min(...results.map((x) => x.rms)),
      maxRms: Math.max(...results.map((x) => x.rms)),
    });
  }
} finally {
  await browser.close();
}
