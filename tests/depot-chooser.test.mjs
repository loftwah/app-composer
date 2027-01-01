import test from 'node:test';
import assert from 'node:assert/strict';
import { depotChooser, depotDocs } from '../src/lib/depot-field-guide.mjs';

test('a shared query and the submitting form reproduce the same Depot recommendation', () => {
  const params = new URLSearchParams('symptom=container&owner=personal&scheduler=github&os=linux');
  const form = new FormData();
  for (const [key, value] of params) form.append(key, value);
  const submitted = depotChooser(form);
  assert.deepEqual(depotChooser(params), submitted);
  assert.equal(submitted.heading, 'Try Depot Container Builds');
  assert.equal(submitted.href, depotDocs.containers);

  params.set('symptom', 'runners');
  assert.equal(depotChooser(params).hint, 'Depot runners require a GitHub organisation');
  params.set('owner', 'organisation');
  assert.equal(depotChooser(params).href, depotDocs.runners);
});

test('invalid and ambiguous choice links start from measurement', () => {
  for (const query of [
    'symptom=container&os=unknown',
    'symptom=container&symptom=orchestration',
    'symptom=runners&owner=__proto__',
  ]) {
    const choice = depotChooser(new URLSearchParams(query));
    assert.equal(choice.heading, 'Time one run');
    assert.equal(choice.choices.symptom, 'none');
    assert.equal(choice.href, '/articles/ci-production-infrastructure#try-it');
  }
});

test('changing one rejected choice cannot change a later recommendation', () => {
  const invalid = depotChooser(new URLSearchParams('symptom=unknown'));
  invalid.choices.symptom = 'container';
  const next = depotChooser(new URLSearchParams());
  assert.equal(next.choices.symptom, 'none');
  assert.equal(next.heading, 'Time one run');
});
