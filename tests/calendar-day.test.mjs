import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFormatter, melbournePublication } from '../src/lib/calendar-day.ts';

test('RSS dates use Melbourne midnight on both sides of the clock changes', () => {
  for (const runtime of [null, globalThis.Temporal]) {
    for (const [day, expected] of [
      ['2027-01-01','2026-12-31T13:00Z'],
      ['2027-04-04','2027-04-03T13:00Z'],
      ['2027-04-05','2027-04-04T14:00Z'],
      ['2027-06-01','2027-05-31T14:00Z'],
      ['2027-10-03','2027-10-02T14:00Z'],
      ['2027-10-04','2027-10-03T13:00Z'],
      ['2028-02-29','2028-02-28T13:00Z'],
    ]) assert.equal(melbournePublication(day, runtime), new Date(expected).toUTCString());
    for (const day of ['2027-02-29','2027-01-01T00:00Z','']) {
      assert.throws(() => melbournePublication(day, runtime), RangeError);
    }
  }
});

test('only Melbourne and UTC reuse formatters within each calendar format', () => {
  const formatter = calendarFormatter('en-CA', { hour: '2-digit' });
  for (const zone of ['UTC', 'Australia/Melbourne']) {
    assert.equal(formatter(zone), formatter(zone));
    assert.equal(formatter(zone).resolvedOptions().timeZone, zone);
  }
  assert.notEqual(formatter('Asia/Kathmandu'), formatter('Asia/Kathmandu'));
  assert.throws(() => formatter('invalid/zone'), RangeError);
});
