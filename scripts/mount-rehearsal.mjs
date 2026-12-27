import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Runs in a separate workerd isolate. Use the binding at the mounted path,
// with no standalone URL fallback and no transport to the public origin.
export function probe(app) {
  return {
    async test(_, env) {
      const root = 'https://composer.loftwah.com/' + app.id;
      const request = (path, init) => env.MOUNT.fetch(root + path, {redirect:'manual', ...init});
      const read = async path => {
        const res = await request(path);
        if (res.status !== 200) throw Error('Missing route');
        return res.json();
      };
      const build = await read('/build.json');
      if (build.app !== app.id || build.revision !== app.commit ||
          build.contract !== app.manifest.contract || build.dataVersion !== app.manifest.dataVersion)
        throw Error('Unexpected identity');
      if (JSON.stringify(await read('/app.manifest.json')) !== JSON.stringify(app.manifest))
        throw Error('Unexpected contract');
      const owner = await request('/owner');
      const studio = 'https://composer.loftwah.com/_emdash/admin/plugins/composer-miniapps/apps?app=' + app.id;
      if (owner.status !== 302 || owner.headers.get('location') !== studio || owner.headers.has('set-cookie'))
        throw Error('Unexpected owner redirect');
      const write = await request('/api/config', {method:'POST', headers:{Origin:'https://example.invalid'}});
      if (write.status !== 403) throw Error('Expected a cross-origin refusal');
    }
  };
}

// Run the same bundle that Wrangler receives with --no-bundle. No sockets,
// account, secrets, data stores or default internet service for the candidate.
export function rehearseMount({app, config}, temp, env) {
  const require = createRequire(import.meta.url);
  const runtime = createRequire(require.resolve('wrangler/package.json')).resolve('workerd/bin/workerd');
  const id = app.id; // restricted by promoteComposition to guestbook or showcase
  const file = join(temp, id + '.capnp');
  const test = 'export default (' + probe.toString() + ')(' + JSON.stringify({
    id, commit:app.commit, manifest:app.manifest,
  }) + ')';
  const quote = JSON.stringify;
  const fields = ['PUBLIC_ORIGIN', 'OWNER_STUDIO_URL'].map(name =>
    '(name=' + quote(name) + ', text=' + quote(config.vars[name]) + ')');
  writeFileSync(file, `using W = import "/workerd/workerd.capnp";
const config :W.Config = (services=[
  (name="internet", network=(allow=[])),
  (name="mount", worker=(
    compatibilityDate=${quote(config.compatibility_date)},
    compatibilityFlags=${quote(config.compatibility_flags ?? [])},
    modules=[(name="worker.js", esModule=embed "build-${id}/worker.js")],
    bindings=[${fields.join(',')}]
  )),
  (name="probe", worker=(
    compatibilityDate="2026-10-13",
    modules=[(name="probe.js", esModule=${quote(test)})],
    bindings=[(name="MOUNT", service="mount")]
  ))
]);`, {flag:'wx', mode:0o600});
  try {
    execFileSync(runtime, ['test', file, 'probe'], {cwd:temp, env, timeout:10000, stdio:'pipe'});
  } catch {
    // Do not forward logs or thrown values from a candidate into release output.
    throw Error(id + ' failed the local Worker check. Check startup, build identity, manifest, owner redirect and cross-origin refusal. No services uploaded.');
  }
  console.log(id + ' ' + app.commit + ' passed the local Worker check.');
}
