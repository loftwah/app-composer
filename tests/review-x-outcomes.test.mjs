import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const date = '"Sun, Dec 20, 2026"';
function analyse(posts) {
  const dir = mkdtempSync(join(tmpdir(), 'x-outcomes-'));
  try {
    const content = join(dir, 'content.csv');
    const overview = join(dir, 'overview.csv');
    writeFileSync(content, 'Post id,Date,Post text,Post Link,Impressions,URL Clicks,Profile visits,New follows,Bookmarks,Likes\n' + posts.join('\n'));
    writeFileSync(overview, 'Date,Impressions,Profile visits,New follows,Unfollows,Create Post\n' + date + ',200,3,1,1,2\n');
    return spawnSync('python3', ['scripts/review-x-outcomes.py', content, overview], {encoding:'utf8'});
  } finally { rmSync(dir, {recursive:true, force:true}); }
}
const first = `1,${date},"Private, spin.loftwah.com",https://x.com/example/status/1,200,8,2,0,1,2`;
const second = `2,${date},composer.loftwah.com/articles/a… Try it,https://x.com/example/status/2,300,2,1,1,0,1`;

test('X review groups displayed links and never prints the text or counts impersonating domains', () => {
  const r = analyse([first,second,`3,${date},spin.loftwah.com.invalid,https://x.com/example/status/3,100,5,0,0,0,0`]);
  assert.equal(r.status,0,r.stderr);
  assert.ok(r.stdout.includes('| Maestro family | 2 | 500 | 10 | 20.00 | 5 |'));
  assert.ok(r.stdout.includes('| Address last | 1 | 200 | 8 |'));
  assert.ok(r.stdout.includes('| Articles | 1 | 300 | 2 |'));
  assert.doesNotMatch(r.stdout,/Private|Try it|status\/3/);
});

test('X review rejects duplicate, mixed, stale or incomplete data', () => {
  for (const other of [first, second.replace('example','another'),second.replace('20,','19,'),second.replace('status/2','status/3'),second.replace(',300,',',,')]) {
    assert.notEqual(analyse([first,other]).status,0);
  }
});

test('X coverage checks disjoint periods, changed counts and missing IDs without exposing posts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'x-coverage-'));
  try {
    function save(from, to, rows) {
      const file = join(dir, `account_analytics_content_2026-12-${from}_2026-12-${to}.csv`);
      writeFileSync(file, 'Post id,Date,Post text,Post Link,Impressions,URL Clicks,Profile visits,New follows,Bookmarks,Likes\n' + rows.join('\n'));
      return file;
    }
    const wide = save(19,20,[first]);
    const earlier = save(19,19,[second.replace('Sun, Dec 20','Sat, Dec 19')]);
    const later = save(20,20,[first.replace(',200,',',201,')]);
    const run = (...parts) => spawnSync('python3',['scripts/review-x-outcomes.py','--coverage',wide,...parts],{encoding:'utf8'});
    const report = run(earlier,later);
    assert.equal(report.status,0,report.stderr);
    assert.match(report.stdout,/1 shared, 0 only in the full window and 1 only in the segments/);
    assert.match(report.stdout,/differ for 1 shared/);
    assert.doesNotMatch(report.stdout,/Private|status\/|Try it/);
    assert.notEqual(run(later,earlier).status,0);
    assert.notEqual(run(earlier,earlier).status,0);
    assert.notEqual(run(earlier,save(20,20,[first,first])).status,0);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});
