#!/usr/bin/env node
// Build the deterministic microphone still, original eight-bar cue and two
// matched vertical edits. The model attempt is retained as a separate input;
// this script never pretends to be that model run.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const out = join(root, 'public/creation/forbidden-lollipop');
const work = join(root, 'output/creation-pilot');
mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });

const speakerPath = join(work, 'speaker-timeline.json');
writeFileSync(speakerPath, JSON.stringify({ fps: 30, duration: 8.5 }, null, 2) + '\n');

const pngPath = join(out, 'mic-still-local-v1.png');
// draw_mic.py is the editable deterministic source for the still and captions.

execFileSync('python3', [join(root, 'scripts/creation/draw_mic.py'), out], { stdio: 'inherit' });

// One original cue. All layers are synthesised here; there are no samples.
const sampleRate = 48_000;
const duration = 8.5;
const samples = Math.round(sampleRate * duration);
const left = new Float64Array(samples);
const right = new Float64Array(samples);
let noiseSeed = 0x2268;
const noise = () => {
  noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
  return (noiseSeed / 0xffffffff) * 2 - 1;
};
const add = (at, length, gain, voice, pan = 0) => {
  const start = Math.max(0, Math.round(at * sampleRate));
  const end = Math.min(samples, start + Math.round(length * sampleRate));
  for (let i = start; i < end; i++) {
    const t = (i - start) / sampleRate;
    const value = voice(t) * gain;
    left[i] += value * Math.sqrt((1 - pan) / 2);
    right[i] += value * Math.sqrt((1 + pan) / 2);
  }
};
const kick = (at, gain = 0.8) => add(at, 0.42, gain, t => Math.sin(2 * Math.PI * (58 - 30 * Math.min(1, t / 0.35)) * t) * Math.exp(-t * 10));
const snare = (at, gain = 0.42) => add(at, 0.24, gain, t => (noise() * 0.8 + Math.sin(2 * Math.PI * 185 * t) * 0.22) * Math.exp(-t * 18));
const hat = (at, gain = 0.12, pan = 0.18) => add(at, 0.07, gain, t => (noise() - noise() * 0.5) * Math.exp(-t * 58), pan);
const bass = (at, length, frequency, gain = 0.28) => add(at, length, gain, t =>
  (Math.sin(2 * Math.PI * frequency * t) * 0.72 + Math.sin(2 * Math.PI * frequency * 2 * t) * 0.2) * Math.exp(-t * 3.2));
const chord = (at, length, frequencies, gain = 0.09) => {
  for (const [index, frequency] of frequencies.entries()) {
    add(at, length, gain, t =>
      (Math.sin(2 * Math.PI * frequency * t) + Math.sin(2 * Math.PI * frequency * 2.001 * t) * 0.18)
      * Math.exp(-t * 2.1), index % 2 ? 0.4 : -0.4);
  }
};
const tick = (at, gain = 0.08) => add(at, 0.018, gain, t => noise() * Math.exp(-t * 180), 0.2);

const beat = 0.5;
const bar = beat * 4;
const roots = [87.31, 73.42, 116.54, 65.41];
const chords = [
  [174.61, 220.0, 261.63, 329.63],
  [146.83, 174.61, 220.0, 261.63],
  [233.08, 293.66, 349.23, 440.0],
  [130.81, 164.81, 196.0, 246.94],
];
for (let barIndex = 0; barIndex < 4; barIndex++) {
  const start = barIndex * bar;
  chord(start, bar * 0.96, chords[barIndex], 0.055);
  bass(start, beat * 1.4, roots[barIndex], 0.22);
  bass(start + beat * 2, beat * 1.5, roots[barIndex] * 1.5, 0.16);
}
// Full groove for the first two seconds, then the drums leave with the hand.
for (const at of [0, 0.75, 1.5, 2.0]) kick(at, 0.72);
for (const at of [0.5, 1.5]) snare(at, 0.36);
for (let at = 0; at < 2.05; at += 0.25) hat(at, at % 0.5 === 0 ? 0.13 : 0.08);
// The held breath: vinyl/room, no drum kit, a low pulse under the hesitation.
for (let at = 2.0; at < 4.2; at += 0.04) tick(at, 0.011 + 0.008 * noise());
bass(2.0, 2.2, 87.31, 0.12);
chord(2.0, 2.2, [174.61, 261.63, 349.23], 0.032);
// The reveal. One clean hit, then space for the exact line.
add(3.55, 0.65, 0.16, t => noise() * Math.exp(-t * 5.2), 0);
add(4.15, 0.8, 0.7, t => Math.sin(2 * Math.PI * 82.41 * t) * Math.exp(-t * 3.5));
add(4.15, 0.18, 0.35, t => (noise() * 0.7 + Math.sin(2 * Math.PI * 146.83 * t) * 0.2) * Math.exp(-t * 24));
chord(4.15, 1.5, [174.61, 220.0, 261.63, 329.63], 0.085);
bass(4.15, 1.4, 87.31, 0.3);
snare(5.5, 0.24);
kick(5.5, 0.36);
chord(5.5, 2.3, [146.83, 174.61, 220.0, 261.63], 0.08);
bass(5.5, 2.1, 73.42, 0.25);
snare(7.0, 0.2);
kick(7.0, 0.3);
chord(7.0, 1.4, [130.81, 164.81, 196.0, 246.94], 0.07);

function int16Wav(leftChannel, rightChannel) {
  const frames = leftChannel.length;
  const buffer = Buffer.alloc(44 + frames * 4);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + frames * 4, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    const l = Math.max(-1, Math.min(1, leftChannel[i]));
    const r = Math.max(-1, Math.min(1, rightChannel[i]));
    buffer.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  return buffer;
}

const jingleWav = join(out, 'forbidden-lollipop-jingle-v1.wav');
writeFileSync(jingleWav, int16Wav(left, right));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', jingleWav, '-codec:a', 'libmp3lame', '-b:a', '192k', join(out, 'forbidden-lollipop-jingle-v1.mp3')], { stdio: 'inherit' });

// A 1.75s sting cut from the same cue: the candy hit, no drums before it.
const stingRate = sampleRate;
const stingSeconds = 1.75;
const stingLeft = new Float64Array(Math.round(stingRate * stingSeconds));
const stingRight = new Float64Array(Math.round(stingRate * stingSeconds));
for (let i = 0; i < stingLeft.length; i++) {
  const source = i + Math.round(4.1 * sampleRate);
  stingLeft[i] = left[source] ?? 0;
  stingRight[i] = right[source] ?? 0;
  const fade = Math.min(1, i / (stingRate * 0.02), (stingLeft.length - i) / (stingRate * 0.25));
  stingLeft[i] *= fade;
  stingRight[i] *= fade;
}
const stingWav = join(out, 'forbidden-lollipop-sting-v1.wav');
writeFileSync(stingWav, int16Wav(stingLeft, stingRight));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', stingWav, '-codec:a', 'libmp3lame', '-b:a', '192k', join(out, 'forbidden-lollipop-sting-v1.mp3')], { stdio: 'inherit' });

function ass(text, start, end) {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Helvetica Neue,66,&H00F8F0DF,&H00F8F0DF,&H00121212,&H80000000,-1,0,0,0,100,100,1,0,3,10,0,2,84,84,185,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,${start},${end},Caption,,0,0,0,,${text}
`;
}
const strongAss = join(out, 'forbidden-lollipop-strong-v1.ass');
const weakAss = join(out, 'forbidden-lollipop-weak-v1.ass');
writeFileSync(strongAss, ass('mmmmm forbidden lollipop', '0:00:04.20', '0:00:08.30'));
writeFileSync(weakAss, ass('mmmmm forbidden lollipop', '0:00:01.15', '0:00:08.30'));

// draw_mic.py writes the transparent exact-caption layers. The installed
// FFmpeg has no libass/drawtext, so the two enable windows remain the edit.
const strongCaption = join(out, 'forbidden-lollipop-strong-v1.png');
const weakCaption = join(out, 'forbidden-lollipop-weak-v1.png');

const makeVideo = (output, caption, from, audio) => {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-i', pngPath,
    '-i', audio,
    '-loop', '1', '-i', caption,
    '-filter_complex', [
      'scale=1260:2240',
      'zoompan=z=\'min(zoom+0.00045,1.12)\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)+30\':d=255:s=1080x1920:fps=30',
      'eq=contrast=1.04:saturation=1.04',
      'vignette=PI/5',
      'format=rgba[base]',
      `[base][2:v]overlay=0:0:enable='between(t,${from},8.5)'[v]`,
    ].join(','),
    '-map', '[v]', '-map', '1:a',
    '-t', '8.5', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', output,
  ], { stdio: 'inherit' });
};

makeVideo(join(out, 'forbidden-lollipop-strong-v1.mp4'), strongCaption, '4.2', join(out, 'forbidden-lollipop-jingle-v1.wav'));
makeVideo(join(out, 'forbidden-lollipop-weak-v1.mp4'), weakCaption, '1.15', join(out, 'forbidden-lollipop-jingle-v1.wav'));
// Caption-free base used by the browser retiming bench.
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-loop', '1', '-i', pngPath,
  '-i', join(out, 'forbidden-lollipop-jingle-v1.wav'),
  '-vf', [
    'scale=1260:2240',
    'zoompan=z=\'min(zoom+0.00045,1.12)\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)+30\':d=255:s=1080x1920:fps=30',
    'eq=contrast=1.04:saturation=1.04',
    'vignette=PI/5',
    'format=yuv420p',
  ].join(','),
  '-t', '8.5', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest',
  join(out, 'forbidden-lollipop-base-v1.mp4'),
], { stdio: 'inherit' });

// Web-ready poster and social still from the same source.
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', 'scale=1080:-1', '-q:v', '3', join(out, 'mic-still-local-v1.jpg')], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', 'crop=1080:1080:0:360,scale=1080:1080', '-q:v', '3', join(out, 'mic-social-square-v1.jpg')], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(out, 'forbidden-lollipop-strong-v1.mp4'), '-ss', '4.35', '-frames:v', '1', '-q:v', '2', join(out, 'forbidden-lollipop-poster-v1.jpg')], { stdio: 'inherit' });

writeFileSync(join(out, 'README.md'), `# Forbidden lollipop production files

Built by \`scripts/creation/build-mic-assets.mjs\`. The illustrated microphone,
boom-bap cue, weak cut and strong cut are original deterministic outputs. The
Flux attempt is retained separately in the tutorial evidence because it did not
meet the first recognition test.

- \`mic-still-local-v1.png\` — deterministic 1080 × 1920 still
- \`forbidden-lollipop-jingle-v1.mp3\` — 8.5s cue
- \`forbidden-lollipop-sting-v1.mp3\` — 1.75s reusable sting
- \`forbidden-lollipop-weak-v1.mp4\` — caption at 1.15s, full drums
- \`forbidden-lollipop-strong-v1.mp4\` — caption at 4.20s, drums leave at 2.00s
- \`forbidden-lollipop-strong-v1.ass\` — editable reveal timing
`);

console.log(JSON.stringify({
  still: 'public/creation/forbidden-lollipop/mic-still-local-v1.png',
  strong: 'public/creation/forbidden-lollipop/forbidden-lollipop-strong-v1.mp4',
  weak: 'public/creation/forbidden-lollipop/forbidden-lollipop-weak-v1.mp4',
  jingle: 'public/creation/forbidden-lollipop/forbidden-lollipop-jingle-v1.mp3',
  sting: 'public/creation/forbidden-lollipop/forbidden-lollipop-sting-v1.mp3',
}, null, 2));
