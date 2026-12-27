import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,linkSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {probe} from '../scripts/mount-rehearsal.mjs';
import {memberConfig,promoteComposition} from '../scripts/promotion-boundary.mjs';
import {activateCompositionRelease,readCompositionRelease} from '../scripts/composition-release.mjs';
import {assertProductionTarget} from '../scripts/deployment-target.mjs';

// A real Worker runs under workerd behind the inert Wrangler recorder.
function syntheticWorker(id, revision, manifest, fault) {
 return {
  async fetch(req, env) {
   const path=new URL(req.url).pathname;
   if(path==='/'+id+'/build.json') {
    if(fault==='throw')throw Error('fictional private error');
    return Response.json({app:id,revision:fault==='stale'?'0'.repeat(40):revision,contract:1,dataVersion:fault==='schema'?2:1});
   }
   if(path==='/'+id+'/app.manifest.json')return Response.json(fault==='grant'?{...manifest,capabilities:['extra']}:manifest);
   if(path==='/'+id+'/owner')return Response.redirect(fault==='owner'?'https://example.invalid':env.OWNER_STUDIO_URL);
   if(path==='/'+id+'/api/config'&&req.method==='POST')return new Response(null,{status:fault==='write'?200:403});
   return new Response(null,{status:404});
  }
 };
}

function fixture({fault=null,auditFailure=false,snapshotEdit=false,artifactEdit=false,extraAsset=false,customBuild=false,members=false}={}){
 const root=mkdtempSync(join(tmpdir(),'composer-promotion-test-')),workspace=join(root,'composer'),bin=join(root,'bin'),log=join(root,'calls.jsonl'),sources={};
 const account='a'.repeat(32),env={PATH:bin+':'+process.env.PATH,HOME:root,CLOUDFLARE_API_TOKEN:'synthetic-selected-upload',CLOUDFLARE_ACCOUNT_ID:account,UNRELATED_SECRET:'synthetic-unrelated',NODE_EXTRA_CA_CERTS:'synthetic-unrelated-file',CI_WORKER_NAME:'wrong-target',CLOUDFLARE_API_BASE_URL:'https://fictional.invalid'};
 mkdirSync(workspace);mkdirSync(bin);mkdirSync(join(workspace,'node_modules/wrangler/bin'),{recursive:true});
 const apps=['guestbook','showcase'].map(id=>{
  const source=join(root,'app-composer-'+id);sources[id]=source;mkdirSync(source);for(const dir of ['src','public','.private'])mkdirSync(join(source,dir));
  const repository='https://github.com/loftwah/app-composer-'+id,url='https://'+id+'.loftwah.com';
  const manifest={contract:1,id,repository,runtime:'cloudflare-worker',entry:'src/worker.ts',dataVersion:1,routes:['/'+id],capabilities:[]};
  if(members)Object.assign(manifest,id==='guestbook'?{memberService:{version:1,entrypoint:'GuestbookMemberService',transport:'service-binding',path:'/__composer/member'}}:{memberProfiles:{version:1,ownership:'installation-account',publication:'explicit-snapshot',publicPath:'/p/:handle/',bridge:'/api/member-profiles'}});
  const config={name:'composer-'+id,account_id:account,main:'./src/worker.ts',compatibility_date:'2026-10-13',vars:{PUBLIC_ORIGIN:url,OWNER_STUDIO_URL:'https://composer.loftwah.com/_emdash/admin/plugins/composer-miniapps/apps?app='+id},assets:{directory:'./public',binding:'ASSETS'},d1_databases:[{binding:'DB',database_id:'fixture-'+id}]};
  if(customBuild)config.build={command:'unsupported build hook'};writeFileSync(join(source,'public/fixture.txt'),'fictional public asset');writeFileSync(join(source,'wrangler.jsonc'),JSON.stringify(config));writeFileSync(join(source,'app.manifest.json'),JSON.stringify(manifest,null,2));writeFileSync(join(source,'src/worker.ts'),'export default {};');
  writeFileSync(join(source,'.gitignore'),'.private/\n.env\n.npmrc\n');writeFileSync(join(source,'.env'),'UNRELATED_SECRET=synthetic-local\n');writeFileSync(join(source,'.npmrc'),'fictional-owner-settings');writeFileSync(join(source,'.private/OWNER_API_TOKEN'),'synthetic-owner-'+id);
  if(members)writeFileSync(join(source,'.private',id==='guestbook'?'MEMBER_SERVICE_TOKEN':'COMPOSER_PROFILE_BRIDGE_TOKEN'),'synthetic-member-'+id);
  const git=args=>execFileSync('git',['-c','core.hooksPath=/dev/null',...args],{cwd:source,env:{PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'},encoding:'utf8',stdio:'pipe'}).trim();
  git(['init']);git(['add','.']);git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.invalid','commit','-m','Synthetic source']);git(['remote','add','origin',repository+'.git']);
  return {id,repository,url,commit:git(['rev-parse','HEAD']),manifest,manifestDigest:'sha256:'+createHash('sha256').update(JSON.stringify(manifest)).digest('hex')};
 });
 writeFileSync(join(workspace,'composition.lock.json'),JSON.stringify({id:'b'.repeat(64),apps}));writeFileSync(join(workspace,'wrangler.jsonc'),JSON.stringify({account_id:account,services:[]}));
 writeFileSync(join(workspace,'node_modules/wrangler/package.json'),JSON.stringify({name:'wrangler',version:'4.158.0',bin:{wrangler:'./bin/wrangler.js'}}));
 const record=`require('node:fs').appendFileSync(${JSON.stringify(log)},JSON.stringify(record)+'\\n');`;
 writeFileSync(join(bin,'pnpm'),`#!/usr/bin/env node\nconst record={kind:'audit',args:process.argv.slice(2),registry:process.env.NPM_CONFIG_REGISTRY,credential:!!process.env.CLOUDFLARE_API_TOKEN,unrelated:!!process.env.UNRELATED_SECRET};${record}process.exit(${auditFailure?1:0});`,{mode:0o700});
 writeFileSync(join(workspace,'node_modules/wrangler/bin/wrangler.js'),`const fs=require('node:fs');const args=process.argv.slice(2),cfg=JSON.parse(fs.readFileSync(args[args.indexOf('--config')+1]));const record={kind:args.includes('--dry-run')?(args.includes('--no-bundle')?'validate':'build'):args[0]==='secret'?'secret':'upload',app:cfg.name,credential:process.env.CLOUDFLARE_API_TOKEN??null,account:process.env.CLOUDFLARE_ACCOUNT_ID??null,unrelated:!!process.env.UNRELATED_SECRET,nodeControl:!!process.env.NODE_EXTRA_CA_CERTS,apiOverride:!!process.env.CLOUDFLARE_API_BASE_URL,ciOverride:!!process.env.CI_WORKER_NAME,noBundle:args.includes('--no-bundle'),dotenvDisabled:args.includes('--env-file=/dev/null'),ignoredFiles:fs.existsSync('.env')||fs.existsSync('.npmrc')||fs.existsSync('.private/OWNER_API_TOKEN'),selected:args.includes('--secrets-file')?JSON.parse(fs.readFileSync(args[args.indexOf('--secrets-file')+1],'utf8')):null,selectedOwner:args[0]==='secret'?fs.readFileSync(0,'utf8'):null};${record}if(record.kind==='build'){const out=args[args.indexOf('--outdir')+1];fs.mkdirSync(out,{recursive:true});const app=${JSON.stringify(apps)}.find(a=>cfg.name.startsWith('composer-'+a.id+'-'));const fault=app.id==='showcase'?${JSON.stringify(fault)}:null;const params=[app.id,app.commit,app.manifest,fault].map(value=>JSON.stringify(value));fs.writeFileSync(require('node:path').join(out,'worker.js'),'export default ('+${JSON.stringify(syntheticWorker.toString())}+')('+params.join(',')+')');}${snapshotEdit?"if(record.kind==='build')fs.appendFileSync(cfg.main,'// changed snapshot');":''}${artifactEdit?"if(record.kind==='validate')fs.appendFileSync(cfg.main,'// changed artifact');":''}${extraAsset?"if(record.kind==='build')fs.writeFileSync(require('node:path').join(cfg.assets.directory,'unreviewed.txt'),'synthetic unrelated asset');":''}`);
 const calls=()=>existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(row=>JSON.parse(row)):[];
 return {root,workspace,sources,env,calls,cleanup:()=>rmSync(root,{recursive:true,force:true})};
}

test('the active mounted pins and workbench adapters select the exact reviewed app-owned sources',()=>{
 const root=fileURLToPath(new URL('..',import.meta.url));
 const lock=JSON.parse(readFileSync(join(root,'composition.lock.json'),'utf8'));
 const sources=JSON.parse(readFileSync(join(root,'src/vendor/workbench/sources.json'),'utf8'));
 assert.equal(lock.serviceNamespace,undefined);
 assert.equal(lock.id,createHash('sha256').update(JSON.stringify({contract:1,apps:lock.apps,spec:null})).digest('hex'));
 const config=JSON.parse(readFileSync(join(root,'wrangler.jsonc'),'utf8'));
 assertProductionTarget(config,config,lock);
 const reviewed=JSON.parse(readFileSync(join(root,'tests/fixtures/injection/baseline-spec.json'),'utf8')).sources;
 assert.deepEqual(lock.apps.map(({id,repository,commit,manifestDigest})=>({id,repository,commit,manifestDigest})),reviewed);
 assert.deepEqual(lock.apps.map(app=>app.id),['guestbook','showcase']);
 for(const app of lock.apps){
  assert.equal(app.repository,'https://github.com/loftwah/app-composer-'+app.id);
  assert.equal(app.manifest.id,app.id);
  assert.equal(app.manifest.repository,app.repository);
  assert.deepEqual(app.manifest.routes,['/'+app.id]);
  assert.equal(app.manifest.dataVersion,1);
  assert.equal(app.manifestDigest,'sha256:'+createHash('sha256').update(JSON.stringify(app.manifest)).digest('hex'));
  const source=sources.apps.find(entry=>entry.id===app.id);
  assert.equal(source.repository,app.repository);
  assert.equal(source.commit,app.commit);
  assert.equal(source.sha256,createHash('sha256').update(readFileSync(join(root,source.copy))).digest('hex'));
 }
 assert.equal(sources.version,1);
 assert.equal(sources.apps.length,2);
});

test('promotion compiles both verified snapshots without credentials before selected uploads',()=>{
 const f=fixture();try{
  promoteComposition(f);const calls=f.calls();assert.deepEqual(calls.map(c=>c.kind),['audit','build','validate','build','validate',...(process.platform==='darwin'?['upload','upload']:['secret','upload','secret','upload'])]);assert.deepEqual(calls.find(c=>c.kind==='audit').args,['run','audit']);assert.equal(calls.find(c=>c.kind==='audit').registry,'https://registry.npmjs.org');
  for(const c of calls){assert.equal(c.unrelated,false);if(c.kind==='audit'){assert.equal(c.credential,false);continue;}assert.equal(c.nodeControl,false);assert.equal(c.apiOverride,false);assert.equal(c.ciOverride,false);assert.equal(c.dotenvDisabled,true);assert.equal(c.ignoredFiles,false);assert.equal(c.credential,['build','validate'].includes(c.kind)?null:'synthetic-selected-upload');if(c.kind==='upload')assert.equal(c.noBundle,true);if(c.kind==='secret'||c.selected)assert.equal(c.selected?.OWNER_API_TOKEN??c.selectedOwner,c.app.includes('guestbook')?'synthetic-owner-guestbook':'synthetic-owner-showcase');}
  const config=JSON.parse(readFileSync(join(f.workspace,'wrangler.jsonc')));assert.equal(config.services.length,4);
 }finally{f.cleanup();}
});

test('composition activation preserves the active row on a changed receipt and can recover on a fresh read', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE composer_releases(id TEXT PRIMARY KEY,state TEXT,manifest_json TEXT)');
  const insert = db.prepare('INSERT INTO composer_releases VALUES(?,?,?)');
  const priorManifest = '{"apps":[{"commit":"prior"}]}';
  const updatedManifest = '{"apps":[{"commit":"reconciled"}]}';
  const next = { id: 'next', apps: [{ commit: 'reviewed' }] };
  insert.run('prior', 'active', priorManifest);
  insert.run('next', 'staged', JSON.stringify({ apps: next.apps }));
  const query = async (sql, params) => [{ results: db.prepare(sql).all(...params) }];
  const getActive = () => db.prepare("SELECT id FROM composer_releases WHERE state='active'").all().map((row) => row.id);

  const observed = await readCompositionRelease(query, next);
  db.prepare('UPDATE composer_releases SET manifest_json=? WHERE id=?').run(updatedManifest, 'prior');
  await assert.rejects(activateCompositionRelease(query, observed), /records changed/);
  assert.deepEqual(getActive(), ['prior']);

  await activateCompositionRelease(query, await readCompositionRelease(query, next));
  assert.deepEqual(getActive(), ['next']);
  const prior = db.prepare('SELECT state,manifest_json FROM composer_releases WHERE id=?').get('prior');
  assert.equal(prior.state, 'superseded');
  assert.equal(prior.manifest_json, updatedManifest);
});

test('dry run never supplies a credential, reads an owner token or changes root bindings',()=>{
 const f=fixture();try{const before=readFileSync(join(f.workspace,'wrangler.jsonc'));for(const source of Object.values(f.sources))rmSync(join(source,'.private/OWNER_API_TOKEN'));promoteComposition({...f,dryRun:true});assert.deepEqual(f.calls().map(c=>c.kind),['audit','build','validate','build','validate']);assert.ok(readFileSync(join(f.workspace,'wrangler.jsonc')).equals(before));assert.ok(f.calls().every(c=>!c.credential));}finally{f.cleanup();}
});

test('audit failure, hidden source edits compiled snapshot edits, artifact edits and extra assets stop before cloud mutations',()=>{
 for(const options of [{auditFailure:true},{snapshotEdit:true},{artifactEdit:true},{extraAsset:true},{customBuild:true},{hiddenSource:true}]){
  const f=fixture(options);try{
   if(options.hiddenSource){execFileSync('git',['update-index','--assume-unchanged','src/worker.ts'],{cwd:f.sources.guestbook,stdio:'pipe'});writeFileSync(join(f.sources.guestbook,'src/worker.ts'),'changed hidden source');}
   assert.throws(()=>promoteComposition(f));assert.ok(f.calls().every(c=>!['secret','upload'].includes(c.kind)));assert.deepEqual(JSON.parse(readFileSync(join(f.workspace,'wrangler.jsonc'))).services,[]);
  }finally{f.cleanup();}
 }
});

test('linked root targets are refused before any build or cloud mutation',()=>{
 for(const kind of ['hard','symbolic']){const f=fixture();try{const target=join(f.workspace,'wrangler.jsonc'),owner=join(f.root,'owner.json'),bytes=readFileSync(target);writeFileSync(owner,bytes);rmSync(target);if(kind==='hard')linkSync(owner,target);else symlinkSync(owner,target);assert.throws(()=>promoteComposition(f),/unlinked regular file/);assert.deepEqual(f.calls(),[]);assert.ok(readFileSync(owner).equals(bytes));}finally{f.cleanup();}}
});
test('member promotion connects only the reviewed named service and finite separate credentials',()=>{
 const f=fixture({members:true});try{
  promoteComposition(f);
  assert.deepEqual(f.calls().flatMap(c=>c.selected?Object.values(c.selected):c.kind==='secret'?[c.selectedOwner]:[]),['synthetic-owner-guestbook','synthetic-member-guestbook','synthetic-owner-showcase','synthetic-member-showcase']);
  if(process.platform==='darwin')assert.deepEqual(f.calls().filter(c=>c.selected).map(c=>Object.keys(c.selected)),[['OWNER_API_TOKEN','MEMBER_SERVICE_TOKEN'],['OWNER_API_TOKEN','COMPOSER_PROFILE_BRIDGE_TOKEN']]);
  const connected=JSON.parse(readFileSync(join(f.workspace,'wrangler.jsonc')));
  assert.equal(connected.services.length,5);
  assert.deepEqual(connected.services[2],{binding:'GUESTBOOK_MEMBERS',service:'composer-guestbook-'+ 'b'.repeat(16),entrypoint:'GuestbookMemberService'});
 }finally{f.cleanup();}
});
test('missing or equal member credentials stop all uploads before the first cloud mutation',()=>{
 for(const missing of [true,false]){const f=fixture({members:true});try{
  const path=join(f.sources.showcase,'.private/COMPOSER_PROFILE_BRIDGE_TOKEN');
  if(missing)rmSync(path);else writeFileSync(path,'synthetic-owner-showcase');
  assert.throws(()=>promoteComposition(f));
  assert.ok(f.calls().every(c=>!['secret','upload'].includes(c.kind)));
 }finally{f.cleanup();}}
});

test('changed Linkarooie config is refused without executing the upstream module',()=>{
 const snapshot=mkdtempSync(join(tmpdir(),'member-config-'));
 try{
  writeFileSync(join(snapshot,'cloudflare.config.ts'),'throw Error("unexpected execution")');
  assert.throws(()=>memberConfig('showcase',snapshot),/Review the Linkarooie configuration/);
  assert.throws(()=>memberConfig('guestbook',snapshot),/wrangler.jsonc/);
 }finally{rmSync(snapshot,{recursive:true,force:true});}
});

test('installed connections stay out of compilation and only reach their two reviewed services',()=>{
 const f=fixture({members:true});
 try {
  const options={...f,sources:undefined,installedConnections:true};
  assert.throws(()=>promoteComposition({...f,installedConnections:true}),/sibling checkouts/);
  for(const source of Object.values(f.sources))rmSync(join(source,'.private'),{recursive:true});
  promoteComposition({...options,dryRun:true});
  assert.ok(f.calls().every(call=>!['secret','upload'].includes(call.kind)));
  mkdirSync(join(f.workspace,'.private'),{mode:0o700});
  const file=join(f.workspace,'.private/miniapp-admin-secrets.json');
  const owner={GUESTBOOK_OWNER_TOKEN:'wall',SHOWCASE_OWNER_TOKEN:'links'};
  writeFileSync(file,JSON.stringify(owner),{mode:0o600});
  assert.throws(()=>promoteComposition(options),/selected app connection/);
  assert.ok(f.calls().every(call=>!['secret','upload'].includes(call.kind)));
  writeFileSync(file,JSON.stringify({...owner,GUESTBOOK_MEMBER_TOKEN:'visitor',COMPOSER_PROFILE_BRIDGE_TOKEN:'profile',
   CREATOR_HUB_GUESTBOOK_OWNER_TOKEN:'unused-wall',CREATOR_HUB_SHOWCASE_OWNER_TOKEN:'unused-links'}));
  const link=join(f.root,'alias');
  linkSync(file,link);
  assert.throws(()=>promoteComposition(options),/unlinked/);
  assert.ok(f.calls().every(call=>!['secret','upload'].includes(call.kind)));
  rmSync(link);
  promoteComposition(options);
  assert.deepEqual(f.calls().flatMap(c=>c.selected?Object.values(c.selected):c.kind==='secret'?[c.selectedOwner]:[]),['wall','visitor','links','profile']);
 }finally{f.cleanup();}
});

test('a broken second Worker stops the entire pair before any connection or upload',()=>{
 const f=fixture({fault:'throw'});
 try{
  const target=join(f.workspace,'wrangler.jsonc'),before=readFileSync(target);
  for(const source of Object.values(f.sources))rmSync(join(source,'.private/OWNER_API_TOKEN'));
  assert.throws(()=>promoteComposition(f),error=>{
   assert.match(error.message,/showcase failed the local Worker check/);
   assert.doesNotMatch(error.message,/fictional private error/);
   return true;
  });
  assert.deepEqual(f.calls().map(c=>c.kind),['audit','build','validate','build','validate']);
  assert.deepEqual(readFileSync(target),before);
 }finally{f.cleanup();}
});

test('the mount probe rejects drift in each reviewed response',async t=>{
 const app={id:'showcase',commit:'a'.repeat(40),manifest:{contract:1,dataVersion:1,capabilities:[]}};
 const check=fault=>{
  const worker=syntheticWorker(app.id,app.commit,app.manifest,fault);
  const env={OWNER_STUDIO_URL:'https://composer.loftwah.com/_emdash/admin/plugins/composer-miniapps/apps?app=showcase'};
  return probe(app).test(null,{MOUNT:{fetch:(url,init)=>worker.fetch(new Request(url,init),env)}});
 };
 await check(null);
 for(const [fault,reason] of [
  ['stale',/Unexpected identity/],['schema',/Unexpected identity/],
  ['grant',/Unexpected contract/],['owner',/Unexpected owner redirect/],
  ['write',/Expected a cross-origin refusal/],
 ])await t.test(fault,()=>assert.rejects(check(fault),reason));
});

test('full local root crosses both bindings and holds a swapped pair before either service upload',async()=>{
 const {rehearseRoot}=await import('../scripts/root-rehearsal.mjs');
 const source='9'.repeat(40);
 for(const swapped of [true,false]){
  const f=fixture();
  try{
   const output=join(f.workspace,'.cloudflare/output/v1/workers/default');
   mkdirSync(join(output,'bundle'),{recursive:true});
   const main=join(output,'bundle','entry.mjs');
   writeFileSync(main,`export default {
    fetch(req, env){
     const path=new URL(req.url).pathname;
     if(path==='/build.json')return Response.json({commit:'${source}'});
     if(path==='/_emdash/admin/setup')return new Response(null,{status:403});
     return env[path.split('/')[1].toUpperCase()].fetch(req);
    }
   };`);
   const service=id=>({type:'worker',worker:'composer-'+id+'-'+'b'.repeat(16)});
   const env={GUESTBOOK:service('guestbook'),SHOWCASE:service('showcase'),PUBLIC_ORIGIN:{value:'https://composer.loftwah.com'}};
   if(swapped)[env.GUESTBOOK,env.SHOWCASE]=[env.SHOWCASE,env.GUESTBOOK];
   writeFileSync(join(output,'worker.config.json'),JSON.stringify({manifest:{mainModule:'entry.mjs',modules:{}},compatibilityDate:'2026-10-13',compatibilityFlags:[],env}));
   let verify;
   const run=()=>promoteComposition({...f,checkRoot:inputs=>{verify=rehearseRoot({...inputs,source});}});
   if(swapped){
    assert.throws(run,/Root rehearsal failed/);
    assert.ok(f.calls().every(c=>!c.credential));
   }else{
    run();
    verify();
    writeFileSync(main,'export default {};');
    assert.throws(verify,/Rehearsed root Worker changed/);
   }
  }finally{f.cleanup();}
 }
});

test('batched snapshots verify object order, sizes and binary boundaries',async()=>{
 const {readSnapshotBlobs}=await import('../scripts/promotion-boundary.mjs');
 const a='a'.repeat(40),b='b'.repeat(40);
 const entries=()=>[{oid:a,size:3},{oid:b,size:0}];
 const data=Buffer.from(a+' blob 3\n\n\0x\n'+b+' blob 0\n\n');
 const files=entries();
 readSnapshotBlobs(files,ids=>{assert.equal(ids,a+'\n'+b+'\n');return data;});
 assert.deepEqual(files.map(x=>[...x.bytes]),[[10,0,120],[]]);
 for(const bad of [data.subarray(0,-1),Buffer.concat([data,Buffer.from('x')]),...['tree 3','blob 0'].map(x=>Buffer.from(data.toString().replace('blob 3',x))),Buffer.from(data.toString().replace(a,b))])
  assert.throws(()=>readSnapshotBlobs(entries(),()=>bad),/snapshot/);
});
