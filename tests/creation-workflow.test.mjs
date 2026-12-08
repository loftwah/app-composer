import test from 'node:test';
import { deepEqual, equal, match, throws } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  appendCreationRevision, buildCreationBrief, creationProject, creationProjectsFor,
  portableCreationRecipe, retimeReveal,
} from '../src/lib/creation-workflow.ts';

const projects = JSON.parse(readFileSync(new URL('../src/data/creation-projects.json', import.meta.url), 'utf8'));

test('the retained pilot, second piece and synthetic workspace are valid creation records', () => {
  for (const project of projects) creationProject.parse(project);
  deepEqual(projects.map((project) => project.workspace), ['loftwah', 'loftwah', 'mara-quinn']);
  equal(projects[0].revisions.length, 2);
  equal(projects[1].sources[1].correctionOf, 'chatgpt-perfect-uptime');
});

test('the production brief keeps exact creator words, another author and new treatment separate', () => {
  const brief = buildCreationBrief(projects[0]);
  match(brief.prompt, /### CREATOR · EXACT · The reply · Dean Lofts/);
  match(brief.prompt, /Exact source text: “mmmmm forbidden lollipop”/);
  match(brief.prompt, /OTHER AUTHOR — not the creator · EXACT/);
  match(brief.prompt, /ThePrimeagen/);
  match(brief.prompt, /ASSISTANT TEXT — context, not authored source/);
  match(brief.prompt, /Reveal\/cue time: 4.2/);
  equal(brief.withheld.length, 0);
  equal(brief.ledger.find((source) => source.id === 'dean-lollipop-reply').author, 'Dean Lofts');
});

test('a private exact span is withheld while its reviewed distillation can travel', () => {
  const project = structuredClone(projects[1]);
  project.sources[0].text = 'PRIVATE_CANARY not for a public brief';
  const brief = buildCreationBrief(project);
  equal(brief.prompt.includes('PRIVATE_CANARY'), false, 'raw private text never enters the portable brief');
  match(brief.prompt, /MIXED \/ UNVERIFIED ATTRIBUTION · CONTEXT · PRIVATE CONTEXT/);
  match(brief.prompt, /Permission-safe distillation:/);
  const recipe = JSON.stringify(portableCreationRecipe(project));
  equal(recipe.includes('PRIVATE_CANARY'), false, 'the public recipe cannot export private text');
});

test('another workspace is invisible and cannot be attached to the first workspace', () => {
  deepEqual(creationProjectsFor('mara-quinn', projects).map((project) => project.id), ['mara-boundary']);
  deepEqual(creationProjectsFor('loftwah', projects).map((project) => project.id), ['forbidden-lollipop', 'perfect-uptime']);
  const foreign = structuredClone(projects[0]);
  foreign.sources.push(structuredClone(projects[2].sources[0]));
  throws(() => creationProject.parse(foreign), /belongs to another workspace/);
});

test('retiming one reveal creates a child revision and leaves the source record intact', () => {
  const before = structuredClone(projects[0]);
  const next = retimeReveal(projects[0], 2, 3.8, '2026-12-08T05:00:00Z');
  equal(next.revisions.at(-1).revision, 3);
  equal(next.revisions.at(-1).parent, 2);
  equal(next.revisions.at(-1).revealAt, 3.8);
  match(next.revisions.at(-1).changeNote, /from 4.2s to 3.8s/);
  deepEqual(projects[0], before, 'the retained project is not mutated');
  const appended = appendCreationRevision(projects[0], {
    createdAt: '2026-12-08T05:10:00Z', treatment: 'Swap the caption order.', format: '9:16 video',
    sourceIds: ['dean-lollipop-reply'], cueAt: 1.5, changeNote: 'Only the caption order changed.',
    judgement: 'none', outputs: [],
  });
  equal(appended.revisions.at(-1).revision, 3);
  equal(appended.revisions.at(-1).cueAt, 1.5);
});

test('another author cannot be quoted exactly from a private source without an adaptation', () => {
  const project = structuredClone(projects[0]);
  project.sources[0].visibility = 'private';
  throws(() => creationProject.parse(project), /Another person's exact words/);
});
