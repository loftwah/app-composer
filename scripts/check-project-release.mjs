// Read only the public destinations in Project Map. No API key, browser session or remote Git operation.
import {readFileSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {releasePackage} from './host-apps.mjs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {projectMapInventory} from '../src/lib/project-map-inventory.ts';

const commit = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
function lockAt(revision) {
  return JSON.parse(execFileSync('git', ['show', revision + ':composition.lock.json'], {
    env: {...process.env, GIT_NO_LAZY_FETCH: '1'},
    cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }));
}

export async function checkRelease(id, fetcher = fetch, loadLock = lockAt) {
  const project = projectMapInventory.find(entry => entry.id === id);
  const check = project?.verification;
  if (!check) throw Error('Choose a mini app from the map IDs in /agent.md.');
  async function read(url, app, field) {
    try {
      const response = await fetcher(url, {redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.app !== app || !commit(data[field])) throw Error();
      const repository = url === 'https://composer.loftwah.com/build.json' ? 'loftwah/app-composer' : project.sourceRepository;
      return {url, field, revision: data[field], tree: `https://github.com/${repository}/tree/${data[field]}`};
    } catch {
      return {url, field, revision: null};
    }
  }
  const release = await read(check.identity, check.app, check.field);
  const result = {id, source: project.source, site: project.site, delivery: project.delivery,
    checkedAt: new Date().toISOString(), release, next: check.next};
  if (project.delivery === 'composer') {
    try {
      if (!release.revision) throw Error();
      const pkg = releasePackage(fileURLToPath(new URL('..', import.meta.url)), release.revision, id);
      return {...result, status: 'observed', release: {...release,
        package: {...pkg, source: release.tree + '/' + pkg.path}}};
    } catch {
      return {...result, status: 'unknown',
        next: 'Check the served Composer commit and its package registry in a full checkout. The catalogue link follows main.'};
    }
  }
  if (!check.mountedIdentity) return {...result, status: release.revision ? 'observed' : 'unknown'};

  const composer = await read('https://composer.loftwah.com/build.json', 'app-composer', 'commit');
  const mounted = await read(check.mountedIdentity, check.app, 'revision');
  const confirmed = await read(composer.url, 'app-composer', 'commit');
  if (!composer.revision || composer.revision !== confirmed.revision)
    return {...result, composer, mounted, confirmed, expected: null, status: 'unknown',
      next: 'Could not confirm one Composer revision across both reads. Retry after the release settles.'};
  let expected = null;
  try {
    const pins = loadLock(composer.revision).apps.filter(pin => pin.id === id && pin.repository === project.source);
    if (pins.length === 1 && commit(pins[0].commit)) expected = pins[0].commit;
  } catch { /* A shallow or out-of-date checkout may not contain the served commit. */ }
  const status = !expected || !mounted.revision ? 'unknown'
    : mounted.revision !== expected ? 'mount-mismatch'
    : !release.revision ? 'unknown'
    : release.revision === mounted.revision ? 'same-revision' : 'separate-revisions';
  return {...result, composer, mounted, expected, status,
    next: status === 'mount-mismatch' ? 'Check the served Composer release and its installation before changing either app.'
      : !expected ? 'Read composition.lock.json at the served Composer commit. Do not substitute a local pin.'
      : status === 'unknown' ? 'Recheck the public build records for both destinations before comparing revisions.'
      : check.next};
}

// Treat a saved report as an observation supplied by the reader. Never fetch
// its URLs or repeat its status, instructions or links as verified evidence.
export function compareRelease(previous, current) {
  if (!previous || previous.id !== current.id || previous.delivery !== current.delivery ||
      previous.source !== current.source || previous.site !== current.site)
    throw Error('Choose a saved check for this app and its current destinations.');
  const time = Date.parse(previous.checkedAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== previous.checkedAt ||
      time > Date.parse(current.checkedAt))
    throw Error('Choose a check saved before the current observation.');

  const destinations = current.mounted ? ['release', 'composer', 'mounted'] : ['release'];
  const changes = destinations.map(destination => {
    const prior = previous[destination];
    const live = current[destination];
    if (!prior || prior.url !== live.url || prior.field !== live.field ||
        (prior.revision !== null && !commit(prior.revision)))
      throw Error('The saved build record does not match the expected destination.');
    const from = prior.revision, to = live.revision;
    // Neither half of a mixed rollout can prove a stable installation.
    const uncertain = destination !== 'release' && (previous.confirmed || current.confirmed);
    const result = !from || !to || uncertain ? 'unknown' : from === to ? 'unchanged' : 'changed';
    const repository = destination === 'composer' || current.delivery === 'composer'
      ? 'https://github.com/loftwah/app-composer' : current.source;
    return {destination, result, from, to,
      ...(result === 'changed' ? {diff: repository + '/compare/' + from + '..' + to} : {})};
  });
  return {savedAt: previous.checkedAt, changes};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , id, flag, file] = process.argv;
    if (process.argv.length > 3 && (flag !== '--since' || !file || process.argv.length !== 5))
      throw Error('Use a map ID followed by --since and a saved JSON check.');
    let previous;
    if (file) {
      try {
        const info = statSync(file);
        if (!info.isFile() || info.size > 65536) throw Error();
        previous = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        throw Error('Choose a saved JSON check up to 64 KiB.');
      }
    }
    const report = await checkRelease(id);
    if (file) report.comparison = compareRelease(previous, report);
    console.log(JSON.stringify(report, null, 2));
    if (['unknown', 'mount-mismatch'].includes(report.status)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
