import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../src/pages/agent.md.ts';
import { checkRelease, compareRelease } from '../scripts/check-project-release.mjs';
import { projectMapInventory } from '../src/lib/project-map-inventory.ts';

const sha = '1'.repeat(40);
const newer = '2'.repeat(40);
const composer = '3'.repeat(40);
const loadLock = revision => {
  assert.equal(revision, composer);
  return {apps: [{id: 'showcase', repository: 'https://github.com/loftwah/app-composer-showcase', commit: sha}]};
};
function response(standalone, installed) {
  return async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return Response.json(url === 'https://composer.loftwah.com/build.json'
      ? {app: 'app-composer', commit: composer}
      : {app: 'showcase', revision: url === 'https://composer.loftwah.com/showcase/build.json' ? installed : standalone});
  };
}

test('independent releases can differ while the mount matches the served Composer lock', async () => {
  const read = (standalone, mounted) => checkRelease('showcase', response(standalone, mounted), loadLock);
  assert.equal((await read(newer, sha)).status, 'separate-revisions');
  assert.equal((await read(sha, sha)).status, 'same-revision');
  assert.equal((await read(newer, newer)).status, 'mount-mismatch');
  assert.equal((await read(null, sha)).status, 'unknown');
  const missing = await checkRelease('showcase', response(sha, sha), () => {throw Error('shallow checkout')});
  assert.equal(missing.status, 'unknown');
  assert.equal(missing.expected, null);
});

test('only mini apps have these public checks, and Spin uses the platform build', async () => {
  assert.deepEqual(projectMapInventory.filter(p => p.verification), projectMapInventory.filter(p => p.role === 'mini-app'));
  await assert.rejects(checkRelease('fighter'), /Choose a mini app/);
  await assert.rejects(checkRelease('https://example.org'), /Choose a mini app/);
  const spin = await checkRelease('spin', response());
  assert.equal(spin.release.revision, composer);
  assert.equal(spin.status, "unknown");
  assert.equal(spin.release.package, undefined);
  assert.equal(spin.site, 'https://spin.loftwah.com/');
  assert.equal((await checkRelease('hello', response())).status, 'unknown');
  assert.equal((await checkRelease('ldraw', async () => Response.json({app:'ldraw', source:sha}))).release.field,'source');
});

test('a release in progress cannot be reported as an installation mismatch', async () => {
  let reads = 0;
  const fetcher = (url, options) => url === 'https://composer.loftwah.com/build.json' && ++reads === 2
    ? Response.json({app: 'app-composer', commit: newer}) : response(sha, newer)(url, options);
  const report = await checkRelease('showcase', fetcher, loadLock);
  assert.equal(report.status, 'unknown');
  assert.equal(report.confirmed.revision, newer);
});

test('public handoff points to each actual build and includes only reviewed pins', async () => {
  const body = await GET({url:new URL('https://maestro.loftwah.com/agent.md')}).text();
  for(const project of projectMapInventory.filter(p=>p.verification)) {
    const row = body.split('\n').find(line=>line.startsWith('[' + project.name + ']('));
    assert.ok(row?.includes(project.verification.identity));
    if (project.delivery === "composer") assert.ok(row.includes("/tree/main/src/miniapps/" + project.id + ")"));
    if(project.mount) {
      assert.ok(row.includes(project.verification.mountedIdentity));
      assert.ok(row.includes(project.mount.revision));
    }
  }
});

test('live trees follow the build owner even when the catalogue or installation is older', async () => {
  const drawing = await checkRelease('ldraw', async () => Response.json({app:'ldraw', source:newer}));
  assert.equal(drawing.source, 'https://github.com/loftwah/app-composer-ldraw');
  assert.equal(drawing.release.tree, drawing.source + '/tree/' + newer);
  const pair = await checkRelease('showcase', response(newer, sha), loadLock);
  assert.equal(pair.release.tree, pair.source + '/tree/' + newer);
  assert.equal(pair.mounted.tree, pair.source + '/tree/' + sha);
  assert.equal(pair.composer.tree, 'https://github.com/loftwah/app-composer/tree/' + composer);
  assert.equal((await checkRelease('hello', response())).release.tree, undefined);
});

test('a saved observation separates the installed change from a stable standalone release', async () => {
  const earlier = await checkRelease('showcase', response(newer, sha), loadLock);
  const after = await checkRelease('showcase', response(newer, newer), () => ({
    apps: [{id: 'showcase', repository: earlier.source, commit: newer}],
  }));
  earlier.mounted.tree = 'https://example.invalid/private';
  earlier.next = 'private';
  const result = compareRelease(earlier, after);
  assert.deepEqual(result.changes.map(row => row.result), ['unchanged', 'unchanged', 'changed']);
  assert.equal(result.changes[2].diff, earlier.source + '/compare/' + sha + '..' + newer);
  assert.doesNotMatch(JSON.stringify(result), /private/);
  assert.throws(() => compareRelease({...earlier, id:'guestbook'}, after));
  assert.throws(() => compareRelease({...earlier, checkedAt:'2100-01-01T00:00:00.000Z'}, after));
  assert.throws(() => compareRelease({...earlier, mounted:{...earlier.mounted, url:'https://example.invalid'}}, after));
  assert.throws(() => compareRelease({...earlier, mounted:{...earlier.mounted, revision:'bad'}}, after));
});

test('a missing observation or mixed rollout cannot establish a revision change', async () => {
  const report = await checkRelease('showcase', response(newer, sha), loadLock);
  const earlier = {...report, release:{...report.release, revision:null}, confirmed:{revision:newer}};
  const result = compareRelease(earlier, report);
  assert.ok(result.changes.every(row => row.result === 'unknown' && !row.diff));
  assert.ok(compareRelease(report, earlier).changes.every(row => row.result === 'unknown'));
});
