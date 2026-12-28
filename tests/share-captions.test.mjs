import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { captionCues, captionMatch } from '../src/lib/share-captions.ts';
import { mediaPage, publishedMedia } from '../src/lib/share-library.ts';

test('search the released Spin demo by caption and respect filters and withdrawal', () => {
  const all = publishedMedia([], []);
  const film = all.find(m => m.project === 'spin' && m.captions?.includes('wheel-demo'));
  const index = new Map([[film.captions, captionCues(readFileSync('public'+film.captions,'utf8'))]]);
  const search = (library, extra = '') => mediaPage(library, new URLSearchParams('q=game+night+or+dinner'+extra), index);
  assert.equal(search(all).total, 1);
  assert.equal(search(all).items[0].cue.start, 0.682);
  assert.equal(search(all,'&kind=image').total, 0);
  assert.equal(search(all,'&project=other').total, 0);
  assert.equal(search(all.filter(m=>m!==film)).total, 0);
  assert.equal(film.cue, undefined);
});
test('phrases can cross cues but timestamps, notes and formatting stay out', () => {
  const cues = captionCues('WEBVTT\r\n\r\nNOTE hidden\n00:00.000 --> 00:01.000\nsecret\n\nfirst\n00:01.500 --> 00:03.000 align:start\n<v Sam>Hello,\nworld!\n\n00:00:03.000 --> 00:00:04.000\nIt’s time.');
  assert.deepEqual(captionMatch(cues,'world ITS'),{start:1.5,text:'Hello, world! It’s time.'});
  assert.equal(captionMatch(cues,'time').start,3);
  for (const q of ['worlds','hidden','secret','sam','align','1.500','...']) assert.equal(captionMatch(cues,q),undefined);
});

test('spoken searches bridge sound descriptions without losing caption evidence', () => {
  const cues = captionCues(readFileSync('public/campaign/spin/wheel-demo-20261127e.en.vtt','utf8'));
  assert.deepEqual(captionMatch(cues,'wheel spins hungry jacks'), {
    start:5.073, text:'[Wheel ticks] The wheel spins. [Chime] Hungry Jack’s wins!',
  });
  assert.equal(captionMatch(cues,'chime hungry').start,6.52);
  assert.equal(captionMatch(cues,'wheel spins wins'),undefined);
  const gap = [{start:1,text:'Look'}, {start:2,text:'[Applause]'}, {start:3,text:'over here'}];
  assert.deepEqual(captionMatch(gap,'look over'),{start:1,text:'Look [Applause] over here'});
  assert.equal(captionMatch(gap,'over here').start,3);
});
