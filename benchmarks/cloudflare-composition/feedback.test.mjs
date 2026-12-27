import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import registry from './feedback.json' with {type:'json'};

test('public feedback records have stable IDs and cannot imply a submission', () => {
  const ids = new Set();
  for (const item of registry.entries) {
    assert.match(item.id, /^CF-GAP-\d{3}$/);
    assert.ok(!ids.has(item.id));
    ids.add(item.id);
    assert.ok(['Candidate','Supported','Not a Cloudflare gap','Requested'].includes(item.status));
    if (item.status === 'Requested') {
      assert.ok(item.approvedOn && URL.canParse(item.upstream));
      assert.equal(new URL(item.upstream).protocol, 'https:');
    }
    assert.ok(item.history.length && item.observed && item.decision);
    assert.equal(new URL(item.source).hostname,'developers.cloudflare.com');
    assert.equal(new URL(item.evidence).hostname,'github.com');
    if (item.request) assert.ok(Buffer.byteLength(item.request) < 16384);
  }
});

test('cf previews a fictional report locally only after both required flags', () => {
  const message = 'Preview a fictional feedback report.';
  const flags = ['feedback','send','--dry-run','--message',message,'--type','docs','--impact','none'];
  const preview = () => spawnSync('node_modules/.bin/cf',flags,{
    encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH, CI:'1', CLOUDFLARE_TELEMETRY_DISABLED:'1'}
  });
  const first = preview();
  assert.notEqual(first.status,0);
  assert.match(first.stderr+first.stdout,/--schema-version is required/);
  flags.push('--schema-version','1');
  const second = preview();
  assert.notEqual(second.status,0);
  assert.match(second.stderr+second.stdout,/--submission-id is required/);
  const uuid = '11111111-1111-4111-8111-111111111111';
  flags.push('--submission-id',uuid);
  for (let i=0;i<2;i++) {
    const result = preview();
    assert.equal(result.status,0);
    const data = JSON.parse(result.stdout);
    assert.equal(data.method,'POST');
    assert.deepEqual(data.body,{schema_version:1,submission_id:uuid,type:'docs',impact:'none',message});
  }
});
