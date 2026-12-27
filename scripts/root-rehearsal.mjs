import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {probe} from './mount-rehearsal.mjs';

// Execute the actual route graph with the prepared service bundles. No D1,
// KV, credentials, asset server or production networking in this rehearsal.
export function rehearseRoot({workspace, prepared, temp, source}) {
  const require = createRequire(import.meta.url);
  const runtime = createRequire(require.resolve('wrangler/package.json'))('workerd').default;
  const root = join(workspace,'.cloudflare/output/v1/workers/default');
  const bundle = join(root,'bundle');
  const config = join(root,'worker.config.json');
  const header = readFileSync(config);
  const {manifest,compatibilityDate,compatibilityFlags,env} = JSON.parse(header);
  const inventory = () => readdirSync(bundle,{recursive:true,withFileTypes:true}).flatMap(entry=>{
    const file = join(entry.parentPath,entry.name);
    if (realpathSync(file)!==file || !(entry.isDirectory() || entry.isFile())) throw Error('Unexpected Worker file.');
    return entry.isFile() && !file.endsWith('.map') ? [file.slice(bundle.length+1)] : [];
  }).sort();
  const files = inventory();
  const q = JSON.stringify;
  const bytes = new Map();
  if (!files.includes(manifest.mainModule)) throw Error('Missing Worker entry module.');
  const modules = [manifest.mainModule,...files.filter(f=>f!==manifest.mainModule)].map((name,i)=>{
    const type = manifest.modules[name]?.type ?? 'esModule';
    if (!['esModule','data','wasm'].includes(type)) throw Error('Unsupported Worker module type.');
    const content = readFileSync(join(bundle,name));
    bytes.set(name,content);
    writeFileSync(join(temp,'module-'+i),content,{flag:'wx'});
    return `(name=${q(name)},${type}=embed "module-${i}")`;
  });
  const unchanged = () => {
    if (!header.equals(readFileSync(config)) || q(inventory())!==q(files) ||
        files.some(name=>!bytes.get(name).equals(readFileSync(join(bundle,name)))))
      throw Error('Rehearsed root Worker changed. Build the reviewed pair again.');
  };
  const text = (name,value)=>`(name=${q(name)},text=${q(value)})`;
  const bindings = [text('PUBLIC_ORIGIN',env.PUBLIC_ORIGIN.value)];
  const services = prepared.map(({app,config})=>{
    const key = app.id.toUpperCase();
    if (env[key]?.type!=='worker'||env[key].exportName) throw Error('Missing mounted service '+app.id);
    bindings.push(`(name=${q(key)},service=${q(env[key].worker)})`);
    return `(name=${q(config.name)},worker=(
      compatibilityDate=${q(config.compatibility_date)},compatibilityFlags=${q(config.compatibility_flags ?? [])},
      modules=[(name="worker.js",esModule=embed "build-${app.id}/worker.js")],
      bindings=[${['PUBLIC_ORIGIN','OWNER_STUDIO_URL'].map(k=>text(k,config.vars[k]))}]
    ))`;
  });
  const tests = prepared.map(({app:{id,commit,manifest}})=>
    `await probe(${q({id,commit,manifest})}).test(_,env);`).join('\n');
  const test = `${probe.toString()}
    export default {async test(_,env){
      const r=await env.MOUNT.fetch('https://composer.loftwah.com/build.json',{redirect:'manual'});
      if(r.status!==200||(await r.json()).commit!==${q(source)}) throw Error('Unexpected root');
      ${tests}
      const admin=await env.MOUNT.fetch('https://composer.loftwah.com/_emdash/admin/setup',{redirect:'manual'});
      if(admin.status!==403) throw Error('Expected closed administration without Access');
    }}`;
  const file = join(temp,'root.capnp');
  writeFileSync(file,`using W = import "/workerd/workerd.capnp";
const config :W.Config = (services=[
  (name="internet",network=(allow=[])),
  ${services},
  (name="root",worker=(compatibilityDate=${q(compatibilityDate)},compatibilityFlags=${q(compatibilityFlags)},
    modules=[${modules}],bindings=[${bindings}])),
  (name="check",worker=(compatibilityDate=${q(compatibilityDate)},
    modules=[(name="check.js",esModule=${q(test)})],bindings=[(name="MOUNT",service="root")]))
]);`,{flag:'wx',mode:0o600});
  try {
    execFileSync(runtime,['test',file,'check'],{cwd:temp,env:{},timeout:15000,stdio:'pipe',maxBuffer:4*1024*1024});
  } catch {
    throw Error('Root rehearsal failed. Check the built revision, mounted routes, bindings and anonymous admin refusal before retrying.');
  }
  unchanged();
  console.log('Root Worker and mounted routes passed locally at '+source);
  return unchanged;
}
