import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSeed} from 'emdash/seed';
import {validateModelValues, emdashSeed, contentModelHandoff} from '../lib/content-model/index.mjs';
import {contentPattern, contentPatternSample} from '../lib/content-model/patterns.mjs';

test('Programme entries keep the chosen order and older entries need no access notes', () => {
  const model = contentPattern('programmes');
  const sample = contentPatternSample('programmes');
  assert.equal(validateSeed(emdashSeed(model)).valid, true);
  assert.match(contentModelHandoff(model), /access_notes/);
  assert.doesNotMatch(contentModelHandoff(model), /Lantern Tape|Pier Hall/);
  assert.ok(sample.access_notes);
  delete sample.access_notes;
  sample.sets.reverse();
  const values = validateModelValues(model, sample);
  assert.deepEqual(values.sets.map(row => row.act), ['Low Tide Club','Lantern Tape']);
  assert.equal(values.access_notes, null);
  assert.equal(contentPatternSample('programmes').sets[0].act, 'Lantern Tape');
  assert.equal(validateModelValues(model,{...sample, ticketed:false}).tickets, undefined);
  assert.ok(sample.tickets);
});

test('Programme checks reject invalid dates, ticket links and incomplete or oversized running orders', () => {
  const model = contentPattern('programmes');
  const sample = contentPatternSample('programmes');
  for (const patch of [
    {gig_date:'2028-02-30'}, {tickets:'http://example.com'}, {sets:[]},
    {sets:[{act:'Opener'}]}, {sets:[{starts:'7 pm'}]}, {sets:Array(13).fill(sample.sets[0])},
  ]) assert.throws(() => validateModelValues(model,{...sample,...patch}), JSON.stringify(patch));
});
