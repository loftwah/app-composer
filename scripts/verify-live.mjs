import {setTimeout as delay} from 'node:timers/promises';
export async function verifyLive(source, lock, origin = 'https://composer.loftwah.com', publicAlias, pause = delay) {
  let reason = 'Deployment has not propagated';
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const identity = async (path, host = origin) => {
        const res = await fetch(host + path + '?verification=' + Date.now(), {
          headers: {'User-Agent': 'Mozilla/5.0 (AppComposer verification)'},
          cache: 'no-store',
          ...(host !== origin && {redirect: 'manual'}),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw Error('HTTP ' + res.status + ' at ' + host + path);
        return res.json();
      };

      const checkSource = async (host) => {
        const root = await identity('/build.json', host);
        if (root.commit !== source) throw Error('Source at ' + host + ' is still ' + root.commit);
      };
      const checkApp = async (app) => {
        const mounted = await identity('/' + app.id + '/build.json');
        if (mounted.app !== app.id || mounted.revision !== app.commit || mounted.dataVersion !== app.manifest.dataVersion)
          throw Error('Mounted pin differs: ' + app.id);
      };
      const checkAliasDenial = async (path) => {
        const response = await fetch(publicAlias + path, {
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
        ...lock.apps.map(checkApp),
        ...(publicAlias ? [checkSource(publicAlias), checkAliasDenial('/_emdash/admin'), checkAliasDenial('/.env')] : []),
      ]);
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      return;
    } catch (error) {
      reason = error.message;
      // Poll early for a fast edge. Keep 20 attempts and the full 28.5s wait budget.
      if (attempt < 19) await pause(attempt < 3 ? 500 : attempt < 18 ? 1700 : 1500);
    }
  }
  throw Error('Live source verification failed after bounded propagation checks: ' + reason);
 }
