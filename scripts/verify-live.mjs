import {setTimeout as delay} from 'node:timers/promises';
export async function verifyLive(source, lock, origin = 'https://composer.loftwah.com', publicAlias, pause = delay, fetcher = fetch, downloads = new Map()) {
  let reason = 'Deployment has not propagated';
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const get = async (path, host = origin, direct = false) => {
        const res = await fetcher(host + path + (direct ? '' : '?verification=' + Date.now()), {
          headers: {'User-Agent': 'Mozilla/5.0 (AppComposer verification)'},
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw Error('HTTP ' + res.status + ' at ' + host + path);
        return res;
      };

      const identity = async (...args) => (await get(...args)).json();
      const checkDownload = async (host, path, expected) => {
        const response = await get(path, host, true);
        if (response.status !== 200) {
          await response.body?.cancel();
          throw Error('Incomplete download: ' + host + path);
        }
        let offset = 0;
        for await (const chunk of response.body ?? []) {
          if (!expected.subarray(offset, offset + chunk.length).equals(chunk))
            throw Error('Download differs: ' + host + path);
          offset += chunk.length;
        }
        if (offset !== expected.length) throw Error('Download differs: ' + host + path);
      };
      const checkSource = async (host, direct) => {
        const root = await identity('/build.json', host, direct);
        if (root.commit !== source) throw Error('Source at ' + host + ' is still ' + root.commit);
      };
      const checkApp = async (app, direct) => {
        const mounted = await identity('/' + app.id + '/build.json', origin, direct);
        if (mounted.app !== app.id || mounted.revision !== app.commit || mounted.dataVersion !== app.manifest.dataVersion)
          throw Error('Mounted pin differs: ' + app.id);
      };
      const checkAliasDenial = async (path) => {
        const response = await fetcher(publicAlias + path, {
          redirect: 'manual',
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (response.status !== 404) throw Error('Public alias did not deny ' + path);
      };
      // Pages can propagate independently, even after build.json has updated.
      // Settle each batch before retrying so requests do not overlap attempts.
      const results = await Promise.allSettled([
        checkSource(origin),
        ...lock.apps.map(app => checkApp(app, false)),
        ...(publicAlias ? [checkSource(publicAlias), checkAliasDenial('/_emdash/admin'), checkAliasDenial('/.env')] : []),
      ]);
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      // A versioned probe and the URL a visitor opens can disagree.
      // Only spend the second set of reads on an otherwise passing batch.
      const ordinary = await Promise.allSettled([
        checkSource(origin, true),
        ...[origin, publicAlias].filter(Boolean).flatMap(host =>
          Array.from(downloads, ([path, expected]) => checkDownload(host, path, expected))),
        ...lock.apps.map(app => checkApp(app, true)),
        ...(publicAlias ? [checkSource(publicAlias, true)] : []),
      ]);
      const stale = ordinary.find(r => r.status === 'rejected');
      if (stale) throw stale.reason;
      return;
    } catch (error) {
      reason = error.message;
      // Poll early for a fast edge. Keep 20 attempts and the full 28.5s wait budget.
      if (attempt < 19) await pause(attempt < 3 ? 500 : attempt < 18 ? 1700 : 1500);
    }
  }
  throw Error('Live source verification failed after bounded propagation checks: ' + reason);
 }
