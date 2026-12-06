import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { experienceArt, experienceOg, experiencePath, experiences } from '../src/lib/share-experiences.ts';
import {
  hotTakeAltText, hotTakeBlankPath, hotTakeCard, hotTakeCount, hotTakeFromQuery,
  hotTakeInvitePath, hotTakeLimit, hotTakePrintTitle, hotTakePrompt, hotTakePrompts, hotTakeStart,
} from '../src/lib/hot-take-factory.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// #1074 Hot Take Factory: one complete, private-by-default workshop sheet.
// Browser journeys exercise the rendered UI and decoded PNGs; these tests hold
// the authored prompt, challenge, privacy and export wiring steady.

test('the playable registry entry reuses the owned factory artwork', () => {
  const experience = experiences['hot-take-factory'];
  assert.equal(experience.title, 'Hot Take Factory');
  assert.equal(experience.slug, 'hot-takes');
  assert.equal(experience.theme, 'factory');
  assert.match(experience.description, /choose a prompt/i);
  assert.match(experience.description, /stay in this tab/i);
  assert.equal(experiencePath('hot-take-factory'), '/share/experiences/hot-take-factory');
  assert.equal(hotTakeBlankPath, experiencePath('hot-take-factory'));
  for (const path of [experienceArt('hot-take-factory'), experienceOg('hot-take-factory')]) {
    assert.ok(existsSync(new URL(`../public${path}`, import.meta.url)), `${path} exists`);
  }
  assert.equal(experienceOg('hot-take-factory'), experienceArt('hot-take-factory'));
  assert.ok(existsSync(new URL(`../public${experienceArt('hot-take-factory').replace('.jpg', '-480.webp')}`, import.meta.url)));
});

test('concise original work orders open with the poster prompt', () => {
  assert.equal(hotTakeCount, 11);
  assert.equal(hotTakePrompts.length, hotTakeCount);
  assert.equal(hotTakePrompts[0].prompt, 'Some meetings should be README files.');
  assert.equal(hotTakePrompt(0), hotTakePrompts[0]);
  assert.equal(hotTakePrompt(9), hotTakePrompts[9]);
  for (const invalid of [-1, 11, 1.5, '1', null, true]) assert.equal(hotTakePrompt(invalid), null);
  assert.equal(new Set(hotTakePrompts.map((entry) => entry.prompt)).size, hotTakeCount);
  assert.equal(new Set(hotTakePrompts.map((entry) => entry.tab)).size, hotTakeCount);
  for (const entry of hotTakePrompts) {
    assert.ok(entry.prompt.length > 20 && entry.prompt.length <= 100);
    assert.ok(entry.tab.length > 1 && entry.tab.length <= 20);
    assert.match(entry.prompt, /[.!?]$/);
  }
  assert.deepEqual(hotTakeStart(), Array.from({ length: hotTakeCount }, () => ''));
  const source = read('src/lib/hot-take-factory.ts');
  for (const forbidden of ['localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest', 'sendBeacon']) {
    assert.equal(source.includes(forbidden), false, `the sheet never uses ${forbidden}`);
  }
});

test('challenge links carry only a canonical authored prompt', () => {
  assert.equal(hotTakeInvitePath(0), '/share/experiences/hot-take-factory');
  assert.equal(hotTakeInvitePath(1), '/share/experiences/hot-take-factory?prompt=2');
  assert.equal(hotTakeInvitePath(9), '/share/experiences/hot-take-factory?prompt=10');
  for (const invalid of [-1, 11, 1.5, '2', null]) {
    assert.equal(hotTakeInvitePath(invalid), hotTakeBlankPath);
  }
  for (const [query, expected] of [
    ['', 0], ['?prompt=1', 0], ['?prompt=2', 1], ['prompt=10', 9],
    ['?prompt=0', 0], ['?prompt=11', 10], ['?prompt=12', 0], ['?prompt=02', 0], ['?prompt=2&prompt=3', 0],
    ['?prompt=2&answer=stolen', 0], ['?answer=stolen&prompt=2', 0], ['?prompt=two', 0],
    ['?prompt=%32', 0], ['?prompt=2#result=private', 0],
  ]) {
    assert.equal(hotTakeFromQuery(query), expected, `${query} opens the safe prompt`);
    assert.ok(expected >= 0 && expected < hotTakeCount);
  }
  for (const path of [hotTakeInvitePath(0), hotTakeInvitePath(4), hotTakeInvitePath(9)]) {
    assert.doesNotMatch(path, /answer|opinion|result|byline|#/i);
  }
});

test('a card contains only the selected authored prompt and bounded opinion', () => {
  assert.equal(hotTakePrintTitle, 'Hot take factory');
  assert.deepEqual(hotTakeCard(0, '  Ship the decision,\nnot the meeting.  '), {
    number: 1,
    tab: 'Meetings',
    prompt: 'Some meetings should be README files.',
    answer: 'Ship the decision, not the meeting.',
  });
  assert.equal(hotTakeCard(0, ' \n\t '), null);
  assert.equal(hotTakeCard(11, 'A take'), null);
  assert.equal(hotTakeCard('0', 'A take'), null);
  assert.equal(hotTakeCard(1, 'x'.repeat(hotTakeLimit + 20)).answer.length, hotTakeLimit);
  const other = hotTakeCard(4, 'An agent should show its work.');
  assert.equal(other.number, 5);
  assert.equal(other.tab, 'Agents');
  assert.doesNotMatch(hotTakeCard(0, 'One take').prompt, /framework|backup/i);
});

test('the image description names only the printed take and optional byline', () => {
  const input = { hotTakePrompt: 0, answer: 'Ship the decision, not the meeting.' };
  assert.equal(
    hotTakeAltText(input),
    'Hot take factory. Some meetings should be README files. Your take reads Ship the decision, not the meeting.',
  );
  assert.equal(
    hotTakeAltText({ ...input, byline: ' Mara ' }),
    'Hot take factory. By Mara. Some meetings should be README files. Your take reads Ship the decision, not the meeting.',
  );
  assert.equal(hotTakeAltText({ ...input, answer: ' ' }), '');
  assert.equal(hotTakeAltText({ ...input, hotTakePrompt: 99 }), '');
  assert.doesNotMatch(hotTakeAltText(input), /Forty-seven|backup|https?:|#result/);
});

test('the controller keeps opinions in memory and only makes prompt challenges', () => {
  const controller = read('src/browser/share-experiences.ts');
  assert.match(controller, /game === "hot-take-factory" \? mountHotTakeFactory\(root, update, hotTakeFromQuery\(location\.search\)\)/);
  assert.match(controller, /game === "hot-take-factory" \? hotTakeAltText\(snapshot\)/);
  assert.match(controller, /Write a hot take to download your card\./);
  assert.match(controller, /game !== "hot-take-factory"/);
  const start = controller.indexOf('function mountHotTakeFactory');
  const end = controller.indexOf('function mountCursedChoices', start);
  assert.ok(start > 0 && end > start);
  const block = controller.slice(start, end);
  assert.match(block, /let ready = false;/);
  assert.match(block, /const refresh = \(\) => \{ if \(ready\) update\(\); \};/);
  assert.match(block, /ready = true;/);
  assert.match(block, /linksAllowed: \(\) => false/);
  assert.match(block, /new URL\(hotTakeInvitePath\(current\), location\.origin\)/);
  assert.match(block, /answers\.splice\(0, answers\.length, \.\.\.hotTakeStart\(\)\)/);
  assert.match(block, /window\.confirm\(/);
  const withoutRefresh = block.replace('const refresh = () => { if (ready) update(); };', '');
  assert.doesNotMatch(withoutRefresh, /^\s*update\(\)/m, 'no generic update runs before the controller returns');
  for (const forbidden of ['localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'resultLink', 'draftKey']) {
    assert.equal(block.includes(forbidden), false, `the controller never uses ${forbidden}`);
  }
});

test('the stage starts disabled, preselects only the challenge prompt and offers both required PNG sizes', () => {
  const markup = read('src/components/share-experiences/ShareExperience.astro');
  const start = markup.indexOf('class="ht-stage"');
  const end = markup.indexOf('{isCourt &&', start);
  assert.ok(start > 0 && end > start);
  const block = markup.slice(start, end);
  assert.match(block, /aria-pressed=\{index === activeHotTakeIndex \? "true" : "false"\} disabled>/);
  assert.match(block, /data-ht-answer disabled/);
  assert.match(block, /maxlength=\{hotTakeLimit\}/);
  for (const action of ['prev', 'next', 'clear', 'reset', 'copy']) {
    assert.match(block, new RegExp(`data-ht-${action} disabled`));
  }
  assert.match(block, /Opinions stay in this tab/);
  assert.doesNotMatch(block, /localStorage|sessionStorage|result link/);
  assert.match(markup, /isHotTake \? \["Night shift", "Paper ticket", "Blue print"\]/);
  assert.match(markup, /isHotTake \|\| isCourt \|\| isTournament \|\| isCurse/);
  assert.match(markup, /Portrait · 1080 × 1350/);
  assert.match(markup, /Landscape · 1200 × 630/);
  const route = read('src/pages/share/experiences/[game].astro');
  assert.match(route, /game === "hot-take-factory" \? hotTakeFromQuery\(Astro\.url\.search\) : 0/);
  assert.match(route, /\{hotTakeIndex\}/);
});

test('the PNG renderer and catalogue use the exact selected work order', () => {
  const image = read('src/browser/share-experience-image.ts');
  assert.match(image, /"hot-take-factory": \[\["#171310", "#fbeee2", "#f07022"\]/);
  assert.match(image, /result\.game === "hot-take-factory"\) return renderHotTakeFactory/);
  assert.match(image, /hotTakeCard\(result\.hotTakePrompt, result\.answer\)/);
  assert.match(image, /drawPlateCentred\(ctx, card\.prompt/);
  assert.match(image, /drawPlateText\(ctx, card\.answer/);
  assert.match(image, /HOT TAKE FACTORY/);
  assert.match(image, /signCard\(ctx, mark, width, margin, footer, ink, result\.byline\)/);
  const catalogue = JSON.parse(read('src/lib/internet-workshop-20261122.json'));
  const entry = catalogue.find((item) => item.id === 'composer-internet-30-hot-takes');
  assert.equal(entry.projectUrl, 'https://composer.loftwah.com/share/experiences/hot-take-factory');
  assert.match(entry.description, /^Playable\./);
  assert.ok(entry.tags.includes('playable'));
  assert.equal(entry.tags.includes('concept'), false);
  const queue = JSON.parse(read('public/campaign/internet-workshop-20261122/queue-drafts.json'));
  const draft = queue.placements.find((item) => item.assetId === 'composer-internet-30-hot-takes');
  assert.equal(draft.link, entry.projectUrl);
  assert.equal(draft.status, 'Playable');
});
