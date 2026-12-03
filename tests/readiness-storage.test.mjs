import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,symlinkSync,lstatSync,linkSync,existsSync,chmodSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';import {join} from 'node:path';
import {createReadinessSession,runLocalReadiness,ReadinessFailure} from '../lib/get-ready/index.mjs';
const fixture=()=>{const root=mkdtempSync(join(tmpdir(),'composer-storage-')),workspace=join(root,'workspace'),storage=join(workspace,'.private');mkdirSync(workspace);mkdirSync(storage);return {root,workspace,storage};};

test('a pre-existing predictable temporary link is untouched and cannot overwrite an owner file',async()=>{
 const {root,workspace,storage}=fixture(),outside=join(root,'outside.txt'),link=join(storage,'readiness.json.tmp');writeFileSync(outside,'fictional owner bytes');symlinkSync(outside,link);
 try{await runLocalReadiness({workspace,cancel:true});assert.equal(readFileSync(outside,'utf8'),'fictional owner bytes');assert.equal(lstatSync(link).isSymbolicLink(),true);assert.equal(JSON.parse(readFileSync(join(storage,'readiness.json'),'utf8')).state,'cancelled');assert.equal(existsSync(join(storage,'readiness.lock')),false);}finally{rmSync(root,{recursive:true});}
});

test('linked private folders, receipt symlinks and hard-linked receipts are refused without changing owner bytes',async()=>{
 for(const kind of ['directory','symlink','hardlink']){
  const {root,workspace,storage}=fixture(),outside=join(root,'outside.txt');writeFileSync(outside,'fictional owner bytes');
  if(kind==='directory'){rmSync(storage,{recursive:true});const external=join(root,'external');mkdirSync(external);symlinkSync(external,storage);}
  else if(kind==='symlink')symlinkSync(outside,join(storage,'readiness.json'));else linkSync(outside,join(storage,'readiness.json'));
  try{await assert.rejects(runLocalReadiness({workspace,cancel:true}),error=>error instanceof ReadinessFailure);assert.equal(readFileSync(outside,'utf8'),'fictional owner bytes');assert.equal(existsSync(join(storage,'readiness.lock')),false);}finally{rmSync(root,{recursive:true});}
 }
});

test('malformed and unrelated JSON progress is preserved instead of silently replaced',async()=>{
 for(const bytes of ['fictional unfinished owner note','null','[]','{"note":"fictional owner recovery note"}']){
  const {root,workspace,storage}=fixture(),receipt=join(storage,'readiness.json');writeFileSync(receipt,bytes);
  try{await assert.rejects(runLocalReadiness({workspace,cancel:true}),error=>error instanceof ReadinessFailure&&error.code==='configuration');assert.equal(readFileSync(receipt,'utf8'),bytes);assert.equal(existsSync(join(storage,'readiness.lock')),false);}finally{rmSync(root,{recursive:true});}
 }
});

test('owner edits during a tool probe stop later receipt writes and replaced locks are retained',async()=>{
 for(const target of ['readiness.json','readiness.lock','replace-lock','link-lock']){
  const {root,workspace,storage}=fixture(),bin=join(root,'bin');mkdirSync(bin);
  const ownerPath=join(storage,target.endsWith('-lock')?'readiness.lock':target),command=join(bin,'gh');
  writeFileSync(command,'#!'+process.execPath+'\nimport {writeFileSync,unlinkSync,linkSync} from "node:fs";const path=process.env.FIXTURE_OWNER_PATH,mode=process.env.FIXTURE_OWNER_MODE;if(mode==="link-lock")linkSync(path,path+".owner");else{if(mode==="replace-lock")unlinkSync(path);writeFileSync(path,"fictional owner edit");}console.log("gh version 2.98.0");\n');chmodSync(command,0o700);
  try{
   const result=runLocalReadiness({workspace},{...process.env,PATH:bin+':'+process.env.PATH,FIXTURE_OWNER_PATH:ownerPath,FIXTURE_OWNER_MODE:target});
   await assert.rejects(result,error=>error instanceof ReadinessFailure&&error.code==='source');
   if(target==='link-lock'){assert.equal(lstatSync(ownerPath).nlink,2);assert.equal(readFileSync(ownerPath,'utf8'),String(process.pid));}else assert.equal(readFileSync(ownerPath,'utf8'),'fictional owner edit');
  }finally{rmSync(root,{recursive:true});}
 }
});


test('the CLI names the interrupted workspace lock and preserves private progress',t=>{
 const {root,workspace,storage}=fixture();
 t.after(()=>rmSync(root,{recursive:true}));
 const lock=join(storage,'readiness.lock');
 const receipt=join(storage,'readiness.json');
 writeFileSync(lock,String(process.pid));
 writeFileSync(receipt,'fictional private progress');
 const cli=fileURLToPath(new URL('../lib/get-ready/cli.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[cli,'--workspace',workspace,'--report'],{encoding:'utf8',timeout:10000});
 assert.equal(result.status,1);
 assert.equal(result.stdout,'');
 assert.match(result.stderr,/verify the process recorded in \.private\/readiness\.lock has stopped before removing the lock/);
 assert.ok(!result.stderr.includes(workspace));
 assert.equal(readFileSync(lock,'utf8'),String(process.pid));
 assert.equal(readFileSync(receipt,'utf8'),'fictional private progress');
});


test('a check without target flags preserves a scoped release receipt and its pending upload',t=>{
 const {root,workspace,storage}=fixture();
 t.after(()=>rmSync(root,{recursive:true}));
 const receipt=join(storage,'readiness.json');
 const source='a'.repeat(40),account='b'.repeat(32),repo='fixture/hello',worker='fixture-hello';
 const origin='https://fixture.example.test',version='78687861-1b3d-4274-a378-350b7501b8c6';
 const selected={workspace,repo,source,account,worker,target:{origin,repo}};
 const evidence={repository:repo,commit:source,account,worker,url:origin,version};
 const launch=options=>spawnSync(process.execPath,[fileURLToPath(new URL('../lib/get-ready/cli.mjs',import.meta.url)),
   '--workspace',workspace,...options],{encoding:'utf8',timeout:10000});
 for (const [field,report] of [['pendingRelease',false],['verifiedRelease',true]]) {
   const saved={...createReadinessSession(selected), [field]:{
     id:'deploy-reference',state:'performed',evidence,
     ...(report ? {} : {verificationRequired:true}),
   }};
   const bytes=JSON.stringify(saved);
   writeFileSync(receipt,bytes);
   const result=launch(report?['--report']:[]);
   assert.equal(result.status,1,result.stderr);
   assert.equal(result.stderr,'');
   assert.doesNotMatch(result.stdout,/fixture\.example|fixture-hello|78687861/);
   if(report) assert.equal(JSON.parse(result.stdout).checks.find(({id})=>id==='https').state,'action_required');
   else assert.match(result.stdout,/kept the private release receipt for the other target/i);
   assert.equal(readFileSync(receipt,'utf8'),bytes);
   assert.equal(existsSync(join(storage,'readiness.lock')),false);
   assert.deepEqual(createReadinessSession(selected,JSON.parse(readFileSync(receipt,'utf8')))[field],saved[field]);
   if (field === 'pendingRelease') {
     const scope = ['--account','c'.repeat(32),'--reference-worker','another-hello',
       '--reference-url','https://other.example.test','--reference-repo','fixture/other'];
     for (const flags of [
       [...scope, '--prepare-reference-target'],
       [...scope, '--deploy-owned-reference'],
       ['--install-reference-tools'],
     ]) {
       const blocked=launch(flags);
       assert.equal(blocked.status,1,blocked.stderr);
       assert.equal(blocked.stdout,'');
       assert.match(blocked.stderr,/another target has an upload awaiting verification/i);
       assert.doesNotMatch(blocked.stderr,/fixture\.example|fixture-hello|78687861/);
       assert.equal(readFileSync(receipt,'utf8'),bytes);
       assert.equal(existsSync(join(storage,'readiness.lock')),false);
     }
   }
   const cancelled=launch(['--cancel']);
   assert.equal(cancelled.status,1);
   assert.match(cancelled.stderr,/select the original target before cancelling/i);
   assert.doesNotMatch(cancelled.stderr,/fixture\.example|fixture-hello|78687861/);
   assert.equal(readFileSync(receipt,'utf8'),bytes);
 }
});


test('the CLI requires full target scope and keeps another target’s private receipt on a saved update', t => {
 const {root,workspace,storage}=fixture();
 t.after(()=>rmSync(root,{recursive:true}));
 const receipt=join(storage,'readiness.json');
 const selected={workspace,repo:'fixture/hello',source:'a'.repeat(40),account:'b'.repeat(32),
   worker:'fixture-hello',target:{origin:'https://fixture.example.test',repo:'fixture/hello'}};
 const bytes=JSON.stringify({...createReadinessSession(selected),verifiedRelease:{
   id:'deploy-owned-reference',state:'performed',
   evidence:{repository:selected.repo,commit:selected.source,account:selected.account,worker:selected.worker,
     url:selected.target.origin,version:'78687861-1b3d-4274-a378-350b7501b8c6'},
 }});
 writeFileSync(receipt,bytes);
 const launch=(args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../lib/get-ready/cli.mjs',import.meta.url)),
   '--workspace',workspace,...args],{encoding:'utf8',timeout:10000});
 const scope=['--account','c'.repeat(32),'--reference-worker','another-hello',
   '--reference-url','https://other.example.test','--reference-repo','fixture/other'];
 for(const [args,message] of [
   [['--use-saved-release'],/only with --update-owned-reference/],
   [['--update-owned-reference','--use-saved-release'],/requires explicit workspace/],
   [[...scope,'--update-owned-reference'],/either --use-saved-release or both/],
   [[...scope,'--update-owned-reference','--use-saved-release','--report'],/No verified release receipt matches/],
 ]){
  const result=launch(args);
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,message);
  assert.doesNotMatch(result.stderr,/fixture-hello|fixture\.example|78687861/);
  assert.equal(readFileSync(receipt,'utf8'),bytes);
  assert.equal(existsSync(join(storage,'readiness.lock')),false);
 }
});


test('an unacknowledged upload survives checks and refused operations for another target',t=>{
 const {root,workspace,storage}=fixture();
 t.after(()=>rmSync(root,{recursive:true}));
 const receipt=join(storage,'readiness.json');
 const selected={workspace,repo:'fixture/hello',source:'a'.repeat(40),account:'b'.repeat(32),
   worker:'fixture-hello',target:{origin:'https://fixture.example.test',repo:'fixture/hello'}};
 const bytes=JSON.stringify({...createReadinessSession(selected),unacknowledgedUpload:{
   id:'deploy-owned-reference',evidence:{repository:selected.repo,commit:selected.source,
     account:selected.account,worker:selected.worker,url:selected.target.origin},
 }});
 writeFileSync(receipt,bytes);
 const launch=(args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../lib/get-ready/cli.mjs',import.meta.url)),
   '--workspace',workspace,...args],{encoding:'utf8',timeout:10000});
 const scope=['--account','c'.repeat(32),'--reference-worker','another-hello',
   '--reference-url','https://other.example.test','--reference-repo','fixture/other'];
 const check=launch(['--report']);
 assert.equal(check.status,1);
 assert.doesNotMatch(check.stdout,/fixture-hello|fixture\.example|fixture\/hello/);
 assert.equal(JSON.parse(check.stdout).checks.find(({id})=>id==='https').state,'action_required');
 const cancelled=launch(['--cancel']);
 assert.equal(cancelled.status,1);
 assert.match(cancelled.stderr,/Select the original target before cancelling/);
 const blocked=launch([...scope,'--deploy-owned-reference']);
 assert.equal(blocked.status,1);
 assert.match(blocked.stderr,/upload without a saved Worker version for another target/);
 const resolveWrong=launch([...scope,'--resolve-interrupted-upload']);
 assert.equal(resolveWrong.status,1);
 assert.match(resolveWrong.stderr,/No unacknowledged upload matches/);
 assert.doesNotMatch(resolveWrong.stderr,/fixture-hello|fixture\.example|fixture\/hello/);
 const resolveIncomplete=launch(['--resolve-interrupted-upload']);
 assert.equal(resolveIncomplete.status,1);
 assert.match(resolveIncomplete.stderr,/requires explicit workspace\/account\/Worker\/origin\/repository/);
 const resolveAndUpload=launch([...scope,'--resolve-interrupted-upload','--deploy-owned-reference']);
 assert.equal(resolveAndUpload.status,1);
 assert.match(resolveAndUpload.stderr,/must run separately from other operations/);
 assert.doesNotMatch(blocked.stderr,/fixture-hello|fixture\.example|fixture\/hello/);
 assert.equal(readFileSync(receipt,'utf8'),bytes);
 assert.equal(existsSync(join(storage,'readiness.lock')),false);
});
