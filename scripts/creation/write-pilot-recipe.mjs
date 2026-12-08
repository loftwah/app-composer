#!/usr/bin/env node
// Freeze the public-safe production recipe and compare the two actual still
// routes. It records observations, not an owner or viewer verdict.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const out = join(root, 'public/creation/forbidden-lollipop');
const project = JSON.parse(readFileSync(join(root, 'src/data/creation-projects.json'), 'utf8'))
  .find((item) => item.id === 'forbidden-lollipop');
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const file = (name) => {
  const path = join(out, name);
  return { path: `/creation/forbidden-lollipop/${name}`, bytes: statSync(path).size, sha256: hash(path) };
};
const probe = (name) => JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_name,sample_rate,channels',
  '-of', 'json', join(out, name),
], { encoding: 'utf8' }));

const comparison = {
  question: 'Can I recognise the microphone before the caption explains the joke?',
  matchedInputs: {
    visualBrief: project.sources.find((source) => source.id === 'model-brief').distillation,
    exactLine: project.sources.find((source) => source.id === 'dean-lollipop-reply').text,
    aspect: '9:16',
    editBudget: 'One still, one cue, two caption timings',
  },
  routes: [
    {
      id: 'route-a-model',
      label: 'fal-ai/flux/dev',
      status: 'failed-first-question',
      model: 'fal-ai/flux/dev',
      version: 'exposed by endpoint; deployment revision not exposed',
      settings: { seed: 2268, image_size: 'portrait_16_9', num_inference_steps: 28, guidance_scale: 3.5, output: '576x1024 JPEG' },
      actualPrompt: 'Vertical 9:16 cinematic product photograph, a vintage broadcast microphone styled like an expensive glossy lollipop: round chrome grille wrapped in a translucent amber sugar shell on a dark wooden stick, held by a hand that hesitates just before the mouth. Deep charcoal studio background, warm cream rim light, one hard orange key, visible grille texture, luxury confectionery advertising, shallow depth of field, subtle film grain, no text, no logos, no watermark. The microphone must be recognisable before any caption.',
      output: '/creation/forbidden-lollipop/mic-still-v1.jpg',
      observation: 'The candy and hand read clearly. The object reads as a lollipop; the microphone grille is not visible before a caption. This fails the stated first question.',
      attempts: 1,
      elapsedMs: null,
      elapsedNote: 'Provider call completed inside the 180s timeout; exact elapsed time was not captured.',
      cost: { currency: 'USD', amount: 0.025, state: 'list-price-not-reconciled', note: 'fal-ai/flux/dev list price at build time; verify the provider bill before making a spend claim.' },
      judgement: 'agent visual inspection',
    },
    {
      id: 'route-b-local',
      label: 'Deterministic local illustration',
      status: 'passed-first-question',
      tool: 'Pillow 11.3.0 + Python 3 standard library',
      version: 'scripts/creation/draw_mic.py at the repository revision',
      settings: { output: '1080x1920 PNG', seed: 2268, font: 'Arial Bold for the caption', camera: 'ffmpeg zoompan, 1.0 to 1.12 scale' },
      actualPrompt: 'Same visual brief as route A. The renderer turns the grille, metal mesh and chrome ring into explicit shapes rather than relying on model interpretation.',
      output: '/creation/forbidden-lollipop/mic-still-local-v1.jpg',
      observation: 'The metal grille, concentric ring and mesh are visible before the line. The stylised hand is less photographic than route A. That trade is acceptable for this joke because recognition comes first.',
      attempts: 2,
      failures: ['An SVG draft rendered almost black in the installed ImageMagick build and was discarded.', 'The OpenCode image tool failed with invalid API key before producing an image; no output was counted.'],
      elapsedMs: null,
      elapsedNote: 'The exact first build was not timed. Rebuild with the retained command to measure this host.',
      cost: { currency: 'AUD', amount: 0, state: 'local-compute-only', note: 'No provider charge. Local hardware and electricity are not priced.' },
      judgement: 'agent visual inspection',
    },
  ],
  decision: {
    winnerForThisTask: 'route-b-local',
    reason: 'Recognition before caption is the first constraint. Route B keeps the grille explicit; route A makes a better confectionery photograph but not a readable microphone joke.',
    notClaimed: ['owner preference', 'viewer comprehension', 'production visual approval', 'universal model ranking'],
  },
};

const recipe = {
  schema: 'composer.creation-recipe/1',
  generatedAt: '2026-12-08T04:30:00Z',
  project: {
    id: project.id, workspace: project.workspace, title: project.title, request: project.request,
    audience: project.audience, destination: project.destination, format: project.format,
  },
  sources: project.sources.map(({ id, title, author, role, origin, capturedAt, url, text, distillation, context, use, visibility }) => ({
    id, title, author, role, origin, capturedAt, ...(url && { url }), use, visibility, context,
    ...(text && { text }), ...(distillation && { distillation }),
  })),
  revisions: project.revisions,
  comparison,
  assets: {
    strongVideo: { ...file('forbidden-lollipop-strong-v1.mp4'), probe: probe('forbidden-lollipop-strong-v1.mp4') },
    weakVideo: { ...file('forbidden-lollipop-weak-v1.mp4'), probe: probe('forbidden-lollipop-weak-v1.mp4') },
    baseVideo: { ...file('forbidden-lollipop-base-v1.mp4'), probe: probe('forbidden-lollipop-base-v1.mp4') },
    still: { ...file('mic-still-local-v1.png'), probe: probe('mic-still-local-v1.png') },
    socialStill: file('mic-social-square-v1.jpg'),
    jingle: { ...file('forbidden-lollipop-jingle-v1.mp3'), probe: probe('forbidden-lollipop-jingle-v1.mp3') },
    sting: { ...file('forbidden-lollipop-sting-v1.mp3'), probe: probe('forbidden-lollipop-sting-v1.mp3') },
    captions: file('forbidden-lollipop-strong-v1.vtt'),
    weakCaptions: file('forbidden-lollipop-weak-v1.vtt'),
  },
  build: {
    command: 'node scripts/creation/build-mic-assets.mjs && node scripts/creation/write-pilot-recipe.mjs',
    editableSources: ['scripts/creation/draw_mic.py', 'scripts/creation/build-mic-assets.mjs'],
    disclosure: 'The visual treatment, edit and music are new work. The punchline is Dean’s public reply. The microphone anecdote belongs to ThePrimeagen. AI selected the treatment and built the assets; no owner or viewer sign-off is recorded.',
  },
};

writeFileSync(join(out, 'recipe.json'), JSON.stringify(recipe, null, 2) + '\n');
console.log(JSON.stringify({ recipe: '/creation/forbidden-lollipop/recipe.json', routes: comparison.routes.map((route) => [route.label, route.status]) }, null, 2));
