import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStudioOutcomeReport, studioOutcomeSource } from '../src/lib/studio-outcome-report.ts';

function fixture() {
  return {
    format: 'media-studio.creator-outcomes/v1',
    schemaVersion: 1,
    projectId: 'private-project',
    generatedAt: '2026-12-21T14:00:00.000Z',
    window: { fromInclusive: '2026-12-14', toExclusive: '2026-12-21', timezone: 'UTC' },
    source: {
      producer: 'https://studio.example',
      revision: 'a'.repeat(40),
      watermark: '2026-12-14T00:00:00.000Z',
    },
    metrics: [
      ['saved_provider_outputs', 'saved_outputs'],
      ['saved_local_exports', 'saved_exports'],
      ['publication_published', 'publication_transitions'],
      ['publication_unlisted', 'publication_transitions'],
      ['publication_withdrawn', 'publication_transitions'],
    ].map(([key, unit]) => ({
      key, unit, value: 1, status: 'partial', definitionVersion: 1,
      label: key, coverage: 'Recorded paths', evidenceLevel: 'Server records',
    })),
  };
}

test('private Studio preview keeps source fields through JSON and omits project and extra data', () => {
  const data = fixture();
  data.source.extra = 'private-extra';
  const report = parseStudioOutcomeReport(JSON.parse(JSON.stringify(data)));
  assert.equal(report.producer, data.source.producer);
  assert.equal(report.revision, data.source.revision);
  assert.equal(report.watermark, data.source.watermark);
  assert.doesNotMatch(JSON.stringify(report), /private-/);
  const text = studioOutcomeSource(report);
  for (const field of [report.producer, report.revision, report.watermark]) assert.ok(text.includes(field));
});

test('empty windows and restored projects retain a null watermark', () => {
  for (const value of [0, null]) {
    const data = fixture();
    data.source.watermark = null;
    for (const metric of data.metrics) {
      metric.value = value;
      if (value === null) metric.status = 'unavailable';
    }
    const report = parseStudioOutcomeReport(data);
    assert.equal(report.watermark, null);
    assert.match(studioOutcomeSource(report), /No event time reported/);
  }
});

test('rejects missing or malformed origins, credentials, paths and non-web schemes', () => {
  for (const producer of [undefined, null, '', 'https://u:p@studio.example', 'https://studio.example/report',
    'https://studio.example?token=x', 'file:///tmp', 'null', 'javascript:alert(1)', 'https://' + 'a'.repeat(113)]) {
    const data = fixture();
    data.source.producer = producer;
    assert.equal(parseStudioOutcomeReport(data), null, String(producer));
  }
});

test('requires a canonical watermark in the completed UTC window for counted events', () => {
  for (const watermark of [undefined, null, 0, 'bad', '2026-12-14', '2026-12-13T23:59:59.999Z', '2026-12-21T00:00:00.000Z']) {
    const data = fixture();
    data.source.watermark = watermark;
    assert.equal(parseStudioOutcomeReport(data), null, String(watermark));
  }
});
