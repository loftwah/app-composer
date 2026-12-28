#!/usr/bin/env node
// Render the current synthesised pads to MP3s for the local audition page.
// The live instrument still synthesises these in the browser; these files are
// only review copies so every pad can be auditioned beside the sample pads.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { banks } from '../../src/lib/spin-sounds.mjs';
import { kits } from '../../src/lib/spin-kits.mjs';
import { synthDrum } from '../../src/browser/spin-drums.mjs';

const outDir = 'tools/spin-audition/after';
mkdirSync(outDir, { recursive: true });
const rate = 44100;
const context = {
  sampleRate: rate,
  createBuffer(_, length, sampleRate = rate) {
    const data = new Float32Array(length);
    return { sampleRate, length, getChannelData: () => data };
  },
};
let count = 0;
for (const [name, group] of Object.entries(banks)) {
  if (!(name in kits)) continue;
  for (const pad of group) {
    if (!pad.kit || 'index' in pad) continue;
    const data = synthDrum(context, pad).getChannelData(0);
    const input = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const r = spawnSync('ffmpeg', [
      '-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0',
      '-codec:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1',
      outDir + '/' + pad.id + '.mp3',
    ], { input });
    if (r.status !== 0) throw new Error(r.stderr?.toString() || 'ffmpeg render failed');
    count++;
  }
}
console.log('Rendered', count, 'synth audition files to', outDir);
