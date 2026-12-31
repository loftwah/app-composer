import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createReadinessSession,runReadinessSession,inspectReadiness,recipe,ReadinessFailure,runLocalReadiness,createLocalAdapter,discoverWorkspace,readinessReport} from '../lib/get-ready/index.mjs';
import {installedWrangler,localChecks,runWorkspaceWrangler} from '../lib/get-ready/local-checks.mjs';
import {referenceInstallArgs,referenceInstallEnvironment,referenceReleaseEnvironment,verifyReferenceConfig} from '../lib/get-ready/local.mjs';

const context=()=>({workspace:'/fictional/hello',repo:'fixture/hello',source:'a'.repeat(40),dirty:false,target:{origin:'https://hello.example.test',repo:'fixture/hello'},account:'b'.repeat(32),worker:'fictional-hello'});
const adapter=(overrides={},calls=[])=>({checks:recipe.checks.map(id=>({id,label:id,action:'Complete official authentication.',verify:async()=>{calls.push(id);if(overrides[id])return overrides[id]();return {checked:true};}}))});
const releaseObservation = () => {
  const { target, repo, source, account, worker } = context();
  return { url: target.origin, repository: repo, commit: source, account, domain: { worker } };
};
const uploadedRelease = () => ({
  ...releaseObservation(), worker: context().worker, version: '78687861-1b3d-4274-a378-350b7501b8c6',
});

test('reference release receives the selected scope rather than inherited Hello defaults',()=>{
 const selected=context();
 const env=referenceReleaseEnvironment(selected,{GH_HOST:'enterprise.example.test',HELLO_REPOSITORY:'other/hello',HELLO_ACCOUNT_ID:'c'.repeat(32),HELLO_WORKER:'other-hello',HELLO_ORIGIN:'https://other.example.test',CLOUDFLARE_API_TOKEN:'fictional-deploy-token'});
 assert.equal(env.GH_HOST,'github.com');
 assert.equal(env.HELLO_REPOSITORY,selected.repo);assert.equal(env.HELLO_ACCOUNT_ID,selected.account);assert.equal(env.HELLO_WORKER,selected.worker);assert.equal(env.HELLO_ORIGIN,selected.target.origin);
 assert.equal(env.CLOUDFLARE_API_TOKEN,'fictional-deploy-token');
});

test('the installed Wrangler config binds reference preparation and deployment to account, Worker and origin',async()=>{
 const {readFileSync}=await import('node:fs');const workspace=new URL('..',import.meta.url).pathname;
 const actual=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 const selected={workspace,account:actual.account_id,worker:actual.name,target:{origin:actual.vars.PUBLIC_ORIGIN}};
 assert.equal((await verifyReferenceConfig(selected)).name,actual.name);
 for(const patch of [{account:'a'.repeat(32)},{worker:'different-reference'},{target:{origin:'https://other.example.com'}}])await assert.rejects(verifyReferenceConfig({...selected,...patch}),error=>error instanceof ReadinessFailure&&error.code==='configuration');
});

test('standalone core resumes through actual adapters instead of trusting saved green checks',async()=>{
  const calls=[],snapshots=[];
  const initial=await runReadinessSession(createReadinessSession(context()),adapter({cloudflare:async()=>{throw new ReadinessFailure('authentication');}},calls),state=>snapshots.push(structuredClone(state)));
  assert.equal(initial.state,'action_required');assert.equal(initial.expiresAt,null);
  assert.deepEqual(calls,recipe.checks);
  const summary=inspectReadiness(initial);
  assert.equal(summary.capabilities.github,true);assert.equal(summary.capabilities.cloudflare,false);
  assert.ok(!JSON.stringify(summary).includes('/fictional/hello'));
  const resumed=await runReadinessSession(createReadinessSession(context(),initial),adapter());
  assert.equal(resumed.attempt,2);assert.equal(resumed.state,'verified');
  assert.equal(inspectReadiness(resumed,Date.now()+3600001).state,'stale');
  const changed=createReadinessSession({...context(),account:'c'.repeat(32)},resumed);
  assert.equal(changed.attempt,1);assert.deepEqual(changed.checks,{});
  const failed=await runReadinessSession(createReadinessSession(context(),resumed),adapter({github:async()=>{throw new ReadinessFailure('permission');}}));
  assert.equal(failed.state,'action_required');assert.equal(failed.expiresAt,null);
  assert.ok(snapshots.some(s=>s.checks.cloudflare?.state==='verifying'));
});

test('reference installation runs before Cloudflare, requires fresh prerequisites and cannot hide a failed install',async()=>{
  const calls=[],a=adapter({},calls);a.installReferenceTools=async()=>{calls.push('install');return {wrangler:'4.158.0'};};
  const result=await runReadinessSession(createReadinessSession(context()),a,()=>{},{operation:'install-reference-tools'});
  assert.deepEqual(calls,['agent','github','install','cloudflare','https']);assert.equal(result.state,'verified');
  const preparationCalls=[];const prepared=await runReadinessSession(createReadinessSession(context()),{...adapter({github:async()=>{throw new ReadinessFailure('permission');}},preparationCalls),installReferenceTools:async()=>{preparationCalls.push('install');return {changed:true};}},()=>{},{operation:'install-reference-tools'});
  assert.ok(preparationCalls.includes('install'));assert.equal(prepared.operation.state,'performed');assert.equal(prepared.expiresAt,null);
  assert.equal(inspectReadiness(prepared).ready,false);assert.equal(inspectReadiness(prepared).capabilities.github,false);
  const blockedCalls=[];const blocked=await runReadinessSession(createReadinessSession(context()),{...adapter({agent:async()=>{throw new ReadinessFailure('configuration');}},blockedCalls),installReferenceTools:async()=>assert.fail('Missing tools cannot install')},()=>{},{operation:'install-reference-tools'});
  assert.equal(blocked.operation.state,'blocked');assert.equal(blocked.expiresAt,null);
  const failed=await runReadinessSession(createReadinessSession(context()),{...adapter(),installReferenceTools:async()=>{throw new ReadinessFailure('unexpected');}},()=>{},{operation:'install-reference-tools'});
  assert.equal(failed.checks.https.state,'verified');assert.equal(failed.state,'failed');assert.equal(failed.expiresAt,null);
});

test('a missing workspace installation cannot borrow parent Wrangler or request unnecessary sign-in',async()=>{
  const parent=mkdtempSync(join(tmpdir(),'composer-tool-probe-'));const workspace=join(parent,'child');
  try{
    mkdirSync(join(parent,'node_modules/wrangler'),{recursive:true});mkdirSync(workspace);
    writeFileSync(join(parent,'node_modules/wrangler/package.json'),JSON.stringify({name:'wrangler',version:'4.158.0'}));
    assert.throws(()=>installedWrangler(workspace),error=>error instanceof ReadinessFailure&&error.code==='configuration');
    const check=localChecks({...context(),workspace}).find(check=>check.id==='cloudflare');
    const state={checks:{}};const {runReadinessCheck}=await import('../lib/get-ready/check.mjs');
    await runReadinessCheck(state,check,()=>{});
    assert.equal(state.checks.cloudflare.issue.recovery,'agent-setup');assert.ok(state.checks.cloudflare.action.includes('--install-reference-tools'));
    mkdirSync(join(workspace,'node_modules/wrangler'),{recursive:true});
    writeFileSync(join(workspace,'node_modules/wrangler/package.json'),JSON.stringify({name:'wrangler',version:'4.158.0',bin:{wrangler:'./bin/wrangler.js'}}));
    assert.throws(()=>installedWrangler(workspace));
    for(const version of ['0.0.0','4.158.0']){
      mkdirSync(join(workspace,'node_modules/wrangler/bin'),{recursive:true});
      writeFileSync(join(workspace,'node_modules/wrangler/bin/wrangler.js'),'// fictional entry, not executed');
      writeFileSync(join(workspace,'node_modules/wrangler/package.json'),JSON.stringify({name:'wrangler',version,bin:{wrangler:'./bin/wrangler.js'}}));
      if(version==='0.0.0')assert.throws(()=>installedWrangler(workspace));else assert.equal(installedWrangler(workspace),version);
    }
  }finally{rmSync(parent,{recursive:true});}
});

test('local Wrangler execution is bound to the selected package even when PATH offers a different tool',()=>{
  const workspace=mkdtempSync(join(tmpdir(),'composer-local-wrangler-'));
  try{
    mkdirSync(join(workspace,'node_modules/wrangler/bin'),{recursive:true});mkdirSync(join(workspace,'borrowed'));
    writeFileSync(join(workspace,'node_modules/wrangler/package.json'),JSON.stringify({name:'wrangler',version:'4.158.0',bin:{wrangler:'./bin/wrangler.js'}}));
    writeFileSync(join(workspace,'node_modules/wrangler/bin/wrangler.js'),'console.log("local fixture")');
    writeFileSync(join(workspace,'borrowed/wrangler'),'#!/bin/sh\nprintf "borrowed fixture\\n"\n',{mode:0o755});
    assert.equal(runWorkspaceWrangler(workspace,['--version'],{...process.env,PATH:join(workspace,'borrowed')}),'local fixture');
  }finally{rmSync(workspace,{recursive:true});}
});

test('the installer isolates unrelated scoped registries and credentials while keeping the committed project policy',()=>{
  const fixture=mkdtempSync(join(tmpdir(),'composer-installer-config-'));
  try{
    const userConfig=join(fixture,'unrelated'),isolated=join(fixture,'isolated'),workspace=join(fixture,'workspace');
    mkdirSync(join(userConfig,'pnpm'),{recursive:true});mkdirSync(isolated);mkdirSync(workspace);
    writeFileSync(join(userConfig,'pnpm/rc'),'@cloudflare:registry=https://private.example.test/\n');
    writeFileSync(join(userConfig,'pnpm/config.yaml'),'registries:\n  "https://private.example.test/":\n    scopes:\n      - "@cloudflare"\n');
    writeFileSync(join(workspace,'pnpm-workspace.yaml'),'minimumReleaseAge: 1440\n');
    const env={...process.env,XDG_CONFIG_HOME:userConfig,CLOUDFLARE_API_TOKEN:'fictional-cloud-token',NPM_CONFIG_USERCONFIG:join(fixture,'private.npmrc')};
    writeFileSync(env.NPM_CONFIG_USERCONFIG,'@cloudflare:registry=https://private.example.test/\n');
    const run=(key,env,args=[])=>execFileSync('pnpm',['config','get',key,...args],{cwd:workspace,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
    assert.equal(run('@cloudflare:registry',env),'https://private.example.test/');
    const installEnv=referenceInstallEnvironment(env,isolated),flags=referenceInstallArgs.filter(arg=>arg.startsWith('--registry=')||arg.startsWith('--userconfig='));
    // `pnpm config get` rejects install-only flags on pnpm 12.8.1, especially for a
    // scoped key. Query the same isolated values through its config-option form.
    const configFlags=flags.map(flag=>flag.startsWith('--registry=')?'--config.registry='+flag.slice('--registry='.length):'--config.userconfig='+flag.slice('--userconfig='.length));
    assert.equal(run('@cloudflare:registry',installEnv,configFlags),'undefined');
    assert.equal(run('registry',installEnv,configFlags),'https://registry.npmjs.org/');
    assert.equal(run('minimumReleaseAge',installEnv,configFlags),'1440');
    assert.equal(installEnv.CLOUDFLARE_API_TOKEN,undefined);assert.equal(installEnv.NPM_CONFIG_USERCONFIG,undefined);
  }finally{rmSync(fixture,{recursive:true});}
});

test('reference installation preserves uncommitted work and refuses other repositories before package writes',async()=>{
  const workspace=mkdtempSync(join(tmpdir(),'composer-install-guard-'));
  const git=args=>execFileSync('git',args,{cwd:workspace,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    await assert.rejects(createLocalAdapter({...context(),workspace}).installReferenceTools(),error=>error instanceof ReadinessFailure&&error.code==='configuration');
    git(['init','-b','main']);git(['remote','add','origin','https://github.com/loftwah/app-composer-hello.git']);
    writeFileSync(join(workspace,'config.json'),'{}');git(['add','config.json']);git(['-c','user.name=Fictional test','-c','user.email=fixture@example.test','commit','-m','Synthetic fixture']);
    const clean=discoverWorkspace(workspace);writeFileSync(join(workspace,'config.json'),'owner-work');
    await assert.rejects(createLocalAdapter({...context(),...clean}).installReferenceTools(),error=>error instanceof ReadinessFailure&&error.code==='configuration');
    assert.equal(existsSync(join(workspace,'node_modules')),false);
    const {readFileSync}=await import('node:fs');assert.equal(readFileSync(join(workspace,'config.json'),'utf8'),'owner-work');
  }finally{rmSync(workspace,{recursive:true});}
});

test('local preparation rechecks fixed-host source authentication and exact main before package execution',async()=>{
 const fixture=mkdtempSync(join(tmpdir(),'composer-preparation-source-'));
 try{
  const workspace=join(fixture,'hello'),bin=join(fixture,'bin'),marker=join(fixture,'package-ran'),calls=join(fixture,'source-args');mkdirSync(workspace);mkdirSync(bin);
  const git=args=>execFileSync('git',args,{cwd:workspace,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-b','main']);git(['remote','add','origin','https://github.com/loftwah/app-composer-hello.git']);
  writeFileSync(join(workspace,'fixture.txt'),'fictional source');git(['add','fixture.txt']);
  git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.test','commit','-m','Fictional fixture']);
  const source=git(['rev-parse','HEAD']);git(['update-ref','refs/remotes/origin/main',source]);
  writeFileSync(join(bin,'pnpm'),'#!/bin/sh\ntouch "'+marker+'"\nexit 1\n',{mode:0o755});
  const env={...process.env,PATH:bin+':'+process.env.PATH,GH_HOST:'enterprise.example.test'};
  const selected={...context(),workspace,repo:'loftwah/app-composer-hello',source,dirty:false};
  for(const [output,status,code] of [['',4,'authentication'],['b'.repeat(40),0,'source']]){
   writeFileSync(join(bin,'gh'),'#!/bin/sh\nprintf "%s\\n" "$@" > "'+calls+'"\nprintf "%s\\n" "'+output+'"\nexit '+status+'\n',{mode:0o755});
   await assert.rejects(createLocalAdapter(selected,env).installReferenceTools(),error=>error instanceof ReadinessFailure&&error.code===code);
   assert.ok(readFileSync(calls,'utf8').includes('--hostname\ngithub.com\n'));
   assert.equal(existsSync(marker),false);assert.equal(existsSync(join(workspace,'node_modules')),false);
   assert.equal(git(['status','--porcelain']),'');
  }
 }finally{rmSync(fixture,{recursive:true});}
});

test('assume-unchanged dependency edits cannot turn reviewed reference preparation into another package install',async()=>{
 const fixture=mkdtempSync(join(tmpdir(),'composer-preparation-hidden-'));
 try{
  const workspace=join(fixture,'hello'),bin=join(fixture,'bin'),marker=join(fixture,'package-ran');mkdirSync(workspace);mkdirSync(bin);
  const git=args=>execFileSync('git',args,{cwd:workspace,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-b','main']);git(['remote','add','origin','https://github.com/loftwah/app-composer-hello.git']);
  for(const file of ['package.json','pnpm-lock.yaml'])writeFileSync(join(workspace,file),'fictional committed input\n');
  git(['add','.']);git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.test','commit','-m','Fictional fixture']);
  const source=git(['rev-parse','HEAD']);git(['update-ref','refs/remotes/origin/main',source]);
  writeFileSync(join(bin,'gh'),'#!/bin/sh\nprintf "%s\\n" "'+source+'"\n',{mode:0o755});
  writeFileSync(join(bin,'pnpm'),'#!/bin/sh\ntouch "'+marker+'"\nexit 1\n',{mode:0o755});
  const selected={...context(),workspace,repo:'loftwah/app-composer-hello',source,dirty:false},env={...process.env,PATH:bin+':'+process.env.PATH};
  for(const file of ['package.json','pnpm-lock.yaml']){
   git(['update-index','--assume-unchanged',file]);writeFileSync(join(workspace,file),'hidden different dependency input\n');
   assert.equal(git(['status','--porcelain']),'');
   await assert.rejects(createLocalAdapter(selected,env).installReferenceTools(),error=>error instanceof ReadinessFailure&&error.code==='source');
   assert.equal(existsSync(marker),false);assert.equal(readFileSync(join(workspace,file),'utf8'),'hidden different dependency input\n');
   writeFileSync(join(workspace,file),'fictional committed input\n');git(['update-index','--no-assume-unchanged',file]);
  }
 }finally{rmSync(fixture,{recursive:true});}
});

test('a clean source commit during GitHub lookup cannot replace reviewed preparation inputs',async()=>{
 const fixture=mkdtempSync(join(tmpdir(),'composer-preparation-race-'));
 try{
  const workspace=join(fixture,'hello'),bin=join(fixture,'bin'),marker=join(fixture,'package-ran');mkdirSync(workspace);mkdirSync(bin);
  const git=args=>execFileSync('git',args,{cwd:workspace,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-b','main']);git(['remote','add','origin','https://github.com/loftwah/app-composer-hello.git']);
  writeFileSync(join(workspace,'package.json'),'fictional original input\n');writeFileSync(join(workspace,'pnpm-lock.yaml'),'fictional original lock\n');
  git(['add','.']);git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.test','commit','-m','Fictional fixture']);
  const source=git(['rev-parse','HEAD']);git(['update-ref','refs/remotes/origin/main',source]);
  writeFileSync(join(bin,'gh'),'#!/bin/sh\nprintf "fictional changed input\\n" > package.json\ngit add package.json\ngit -c user.name="Fictional fixture" -c user.email=fixture@example.test commit -m "Fictional provider-wait change" >/dev/null\ngit update-ref refs/remotes/origin/main HEAD\nprintf "%s\\n" "'+source+'"\n',{mode:0o755});
  writeFileSync(join(bin,'pnpm'),'#!/bin/sh\ntouch "'+marker+'"\nexit 1\n',{mode:0o755});
  const selected={...context(),workspace,repo:'loftwah/app-composer-hello',source,dirty:false},env={...process.env,PATH:bin+':'+process.env.PATH};
  await assert.rejects(createLocalAdapter(selected,env).installReferenceTools(),error=>error instanceof ReadinessFailure&&error.code==='source');
  assert.equal(existsSync(marker),false);assert.notEqual(git(['rev-parse','HEAD']),source);
  assert.equal(git(['status','--porcelain']),'');assert.equal(readFileSync(join(workspace,'package.json'),'utf8'),'fictional changed input\n');
 }finally{rmSync(fixture,{recursive:true});}
});

test('the supported deployment is explicit, runs after fresh prerequisites and still requires HTTPS proof',async()=>{
  const calls=[],a=adapter({https:releaseObservation},calls);a.deployReference=async()=>{calls.push('deploy');return uploadedRelease();};
  const verified=await runReadinessSession(createReadinessSession(context()),a,()=>{},{operation:'deploy-reference'});
  assert.deepEqual(calls,['agent','github','cloudflare','deploy','https']);assert.equal(verified.operation.state,'performed');assert.equal(verified.state,'verified');
  const noAction=[];await runReadinessSession(createReadinessSession(context()),{...adapter({},noAction),deployReference:async()=>noAction.push('deploy')});assert.ok(!noAction.includes('deploy'));
  const failed=await runReadinessSession(createReadinessSession(context()),{...adapter(),deployReference:async()=>{throw new ReadinessFailure('unavailable');}},()=>{},{operation:'deploy-reference'});
  assert.equal(failed.checks.https.state,'verified');assert.equal(failed.state,'failed');assert.equal(failed.expiresAt,null);
  let executed=false;
  const blocked=await runReadinessSession(createReadinessSession(context()),{...adapter({github:async()=>{throw new ReadinessFailure('permission');}}),deployReference:async()=>{executed=true;}},()=>{},{operation:'deploy-reference'});
  assert.equal(executed,false);assert.equal(blocked.operation.state,'blocked');
  const outage=await runReadinessSession(createReadinessSession(context()),{...adapter({github:async()=>{throw new ReadinessFailure('unavailable');}}),deployReference:async()=>{executed=true;}},()=>{},{operation:'deploy-reference'});
  assert.equal(executed,false);assert.equal(outage.operation.state,'blocked');assert.equal(outage.state,'failed');assert.equal(outage.expiresAt,null);
  assert.equal(inspectReadiness(outage).next.find(check=>check.check==='github').recovery,'agent-retry');
});

test('owned deployment keeps the uploaded version private and fails when final HTTPS reports a different release', async () => {
  for (const observed of [
    { ...releaseObservation(), commit: 'c'.repeat(40) },
    { ...releaseObservation(), url: 'https://other.example.test' },
    { ...releaseObservation(), account: 'd'.repeat(32) },
    { ...releaseObservation(), domain: { worker: 'different-worker' } },
    { ...releaseObservation(), repository: 'other/hello' },
  ]) {
    const snapshots = [];
    let uploads = 0;
    const selected = {
      ...adapter({ https: () => observed }),
      deployOwnedReference: async () => { uploads++; return uploadedRelease(); },
    };
    const result = await runReadinessSession(createReadinessSession(context()), selected,
      state => snapshots.push(structuredClone(state)), { operation: 'deploy-owned-reference' });
    assert.equal(uploads, 1);
    assert.equal(result.state, 'failed');
    assert.equal(result.expiresAt, null);
    assert.equal(result.checks.https.issue.code, 'source');
    assert.equal(result.checks.https.evidence, undefined);
    assert.equal(snapshots.at(-1).operation.evidence.version, uploadedRelease().version);
    assert.equal(
      snapshots.find(({ operation }) => operation?.state === 'performed').pendingRelease.evidence.version,
      uploadedRelease().version,
      'the first persisted upload also saves the unresolved final verification',
    );
    const rechecked = await runReadinessSession(createReadinessSession(context(), result), selected);
    assert.equal(rechecked.state, 'failed');
    assert.equal(rechecked.pendingRelease.evidence.version, uploadedRelease().version);
    assert.equal(rechecked.operation, undefined);
    const recovered = await runReadinessSession(createReadinessSession(context(), rechecked), {
      ...adapter({ https: releaseObservation }),
      confirmReportedReference: async receipt => assert.equal(receipt.evidence.version, uploadedRelease().version),
    });
    assert.equal(recovered.state, 'verified');
    assert.equal(recovered.pendingRelease, undefined);
    assert.equal(recovered.operation, undefined);
    assert.equal(recovered.verifiedRelease.evidence.version, uploadedRelease().version);
    const other = createReadinessSession({ ...context(), worker: 'another-hello' }, result);
    assert.equal(other.pendingRelease, undefined);
    assert.equal(uploads, 1);
  }
  const result = await runReadinessSession(createReadinessSession(context()), {
    ...adapter({ https: releaseObservation }), updateOwnedReference: async () => uploadedRelease(),
  }, () => {}, { operation: 'update-owned-reference',
    previousDeployment: { source: 'c'.repeat(40), version: '00da331d-eadb-4c07-96ac-d0e6dfa3f311' },
  });
  assert.equal(result.state, 'verified');
  assert.equal(result.checks.https.evidence.commit, result.operation.evidence.commit);
});

test('a legacy pending upload blocks another update until a read-only check resolves it',async()=>{
  const original=context(), next={...original,source:'c'.repeat(40)};
  const older=uploadedRelease(), upload={...older,commit:next.source,version:'00da331d-eadb-4c07-96ac-d0e6dfa3f311'};
  const initial=await runReadinessSession(createReadinessSession(original),{
    ...adapter({https:releaseObservation}),deployOwnedReference:async()=>older,
  },()=>{},{operation:'deploy-owned-reference'});
  let uploads=0;
  let observed=releaseObservation();
  let activeVersion=older.version;
  const selected={
    ...adapter({https:()=>observed}),
    updateOwnedReference:async()=>{uploads++;return upload;},
    confirmReportedReference:async receipt=>{
      if(receipt.evidence.version!==activeVersion)throw new ReadinessFailure('source');
    },
  };
  const update={operation:'update-owned-reference',previousDeployment:{source:older.commit,version:older.version}};
  const attempt=previous=>runReadinessSession(createReadinessSession(next,previous),selected,()=>{},update);
  const interrupted=await attempt(initial);
  assert.equal(interrupted.pendingRelease.verificationRequired,undefined);
  assert.equal(interrupted.verifiedRelease.evidence.version,older.version);
  const repeated=await attempt(interrupted);
  assert.equal(repeated.operation.state,'blocked');
  assert.equal(uploads,1);
  assert.equal(repeated.pendingRelease.evidence.version,upload.version);
  const pending=inspectReadiness(repeated).next.filter(step=>step.operation==='update-owned-reference');
  assert.equal(pending.length,1);
  assert.equal(pending[0].recovery,'agent-recheck');
  assert.match(pending[0].action,/same saved target through a read-only check/);
  observed={...observed,commit:next.source};
  const wrong=await runReadinessSession(createReadinessSession(next,repeated),selected);
  assert.equal(wrong.state,'failed');
  assert.equal(wrong.pendingRelease.evidence.version,upload.version);
  assert.equal(wrong.verifiedRelease.evidence.version,older.version);
  activeVersion=upload.version;
  const resolved=await runReadinessSession(createReadinessSession(next,wrong),selected);
  assert.equal(resolved.state,'verified');
  assert.equal(resolved.pendingOperations,undefined);
  assert.equal(resolved.verifiedRelease.evidence.version,upload.version);
  const later=await runReadinessSession(createReadinessSession({...next,source:'e'.repeat(40)},wrong),selected);
  assert.equal(later.pendingRelease,undefined);
  assert.equal(later.verifiedRelease.evidence.commit,next.source);
  assert.equal(later.releaseVerifiedThisRun,undefined);
  assert.equal(uploads,1);
});

test('an upload that loses its response remains unresolved after a matching read-only check', async () => {
  const snapshots = [];
  let uploads = 0;
  const selected = {
    ...adapter({ https: releaseObservation }),
    deployOwnedReference: async (_input, { recordUploadStart }) => {
      await recordUploadStart();
      assert.equal(snapshots.at(-1).unacknowledgedUpload.evidence.commit, context().source);
      uploads++;
      throw new ReadinessFailure('unavailable');
    },
  };
  const save = session => snapshots.push(structuredClone(session));
  const interrupted = await runReadinessSession(createReadinessSession(context()), selected, save,
    { operation: 'deploy-owned-reference' });
  assert.equal(interrupted.pendingRelease, undefined);
  assert.equal(interrupted.verifiedRelease, undefined);
  assert.equal(interrupted.checks.https.state, 'verified');
  assert.equal(inspectReadiness(interrupted).ready, false);
  const reading={source:context().source,version:uploadedRelease().version};
  const resumed = await runReadinessSession(createReadinessSession(context(), interrupted), {
    ...selected, observeUnacknowledgedReference:async (attempt, previous)=>{
      assert.deepEqual(attempt,interrupted.unacknowledgedUpload);
      assert.equal(previous,undefined);
      return {...reading,privateProviderData:'fixture private body'};
    },
  });
  assert.deepEqual(resumed.activeUploadObservation,reading);
  const noObservation=await runReadinessSession(createReadinessSession(context(),resumed), {
    ...selected,observeUnacknowledgedReference:async()=>{throw new ReadinessFailure('unavailable');},
  });
  assert.equal(noObservation.activeUploadObservation,undefined);
  assert.equal(resumed.state, 'action_required');
  assert.deepEqual(resumed.unacknowledgedUpload, interrupted.unacknowledgedUpload);
  assert.equal(resumed.releaseVerifiedThisRun, undefined);
  assert.equal(resumed.verifiedRelease, undefined);
  assert.deepEqual(readinessReport(resumed).operations,
    [{ id: 'deploy-owned-reference', state: 'action_required', recovery: 'agent-recheck' }]);
  assert.doesNotMatch(JSON.stringify(readinessReport(resumed)), /fictional-hello|fixture\/hello|hello\.example|78687861|fixture private body/);
  await assert.rejects(runReadinessSession(createReadinessSession(context(), resumed), selected, save,
    { operation: 'deploy-owned-reference' }), /no saved Worker version/);
  await assert.rejects(runReadinessSession(createReadinessSession(context(), resumed), selected, save,
    { operation: 'update-owned-reference', useSavedRelease: true }), /no saved Worker version/);
  assert.equal(uploads, 1);
  const cancelled = await runReadinessSession(createReadinessSession(context(), resumed), selected, save, { cancel: true });
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(cancelled.unacknowledgedUpload, undefined);
  assert.equal(uploads, 1);
});

test('explicit resolution saves only a currently active attempted release as the private baseline', async () => {
  const previous = { id: 'deploy-owned-reference', state: 'performed', evidence: uploadedRelease() };
  const current = { ...context(), source: 'c'.repeat(40) };
  const attempt = { id: 'update-owned-reference', previousVersion: previous.evidence.version,
    evidence: { ...releaseObservation(), commit: current.source, worker: current.worker } };
  const original = { ...createReadinessSession(current), verifiedRelease: previous, unacknowledgedUpload: attempt };
  const newVersion = '00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  const resolve = { resolveInterruptedUpload: true };
  const read = (source, version) => ({
    ...adapter(), observeUnacknowledgedReference: async () => ({ source, version }),
    updateOwnedReference: async () => assert.fail('Resolution is read only.'),
  });
  const unresolved = await runReadinessSession(createReadinessSession(current, original),
    read(previous.evidence.commit, previous.evidence.version), () => {}, resolve);
  assert.equal(unresolved.state, 'action_required');
  assert.deepEqual(unresolved.unacknowledgedUpload, attempt);
  assert.deepEqual(unresolved.verifiedRelease, previous);
  const legacy = { ...attempt };
  delete legacy.previousVersion;
  await assert.rejects(runReadinessSession(createReadinessSession(current, { ...original, unacknowledgedUpload:legacy }),
    read(current.source, newVersion), () => {}, resolve), /no scoped pre-upload version/);

  const sameSourceAttempt = { ...attempt, evidence: { ...attempt.evidence, commit:previous.evidence.commit } };
  const unchanged = await runReadinessSession(createReadinessSession(current, { ...original, unacknowledgedUpload:sameSourceAttempt }),
    read(previous.evidence.commit, previous.evidence.version), () => {}, resolve);
  assert.deepEqual(unchanged.unacknowledgedUpload, sameSourceAttempt);
  assert.equal(unchanged.releaseObservedThisRun, undefined);

  const manual = await runReadinessSession(createReadinessSession(context()), {
    ...adapter({ https: releaseObservation }),
    updateOwnedReference:async (_baseline,{recordUploadStart})=>{
      await recordUploadStart();
      throw new ReadinessFailure('unavailable');
    },
  }, () => {}, { operation:'update-owned-reference',
    previousDeployment:{source:previous.evidence.commit,version:previous.evidence.version} });
  assert.equal(manual.verifiedRelease, undefined);
  assert.equal(manual.unacknowledgedUpload.previousVersion, previous.evidence.version);
  const stillOld = await runReadinessSession(createReadinessSession(context(),manual),
    read(previous.evidence.commit, previous.evidence.version), () => {}, resolve);
  assert.deepEqual(stillOld.unacknowledgedUpload, manual.unacknowledgedUpload);
  assert.equal(stillOld.releaseObservedThisRun, undefined);
  const history = [];
  const observed = await runReadinessSession(createReadinessSession(current, unresolved),
    read(current.source, newVersion), state => history.push(structuredClone(state)));
  assert.deepEqual(observed.unacknowledgedUpload, attempt);
  assert.deepEqual(observed.verifiedRelease, previous);
  const settled = await runReadinessSession(createReadinessSession(current, observed),
    read(current.source, newVersion), state => history.push(structuredClone(state)), resolve);
  assert.equal(settled.state, 'verified');
  assert.equal(settled.releaseObservedThisRun, true);
  assert.equal(settled.releaseVerifiedThisRun, undefined);
  assert.equal(settled.unacknowledgedUpload, undefined);
  assert.equal(settled.pendingOperations, undefined);
  assert.equal(settled.verifiedRelease.state, 'observed');
  assert.equal(settled.verifiedRelease.evidence.version, newVersion);
  assert.ok(history.slice(0, -1).every(state => state.unacknowledgedUpload?.id === attempt.id));
  assert.doesNotMatch(JSON.stringify(readinessReport(settled)), /00da331d|fixture\/hello/);

  const nextContext = { ...current, source: 'd'.repeat(40) };
  const next = createReadinessSession(nextContext, settled);
  assert.deepEqual(next.verifiedRelease, settled.verifiedRelease);
  await assert.rejects(runReadinessSession(createReadinessSession({ ...current, worker: 'another-hello' }, original),
    read(current.source, newVersion), () => {}, resolve), /No unacknowledged upload matches/);
  await assert.rejects(runReadinessSession(createReadinessSession(current, original),
    read(current.source, newVersion), () => {}, { ...resolve, operation: 'deploy-owned-reference' }), /separate read-only check/);

  let usedBaseline;
  const updated = await runReadinessSession(next, {
    ...adapter({ https: () => ({ ...releaseObservation(), commit: nextContext.source }) }),
    updateOwnedReference: async (baseline) => {
      usedBaseline = baseline;
      return { ...uploadedRelease(), commit: nextContext.source, version: '11111111-2222-4333-8444-555555555555' };
    },
  }, () => {}, { operation:'update-owned-reference', useSavedRelease:true });
  assert.deepEqual(usedBaseline, { source:current.source, version:newVersion });
  assert.equal(updated.state,'verified');
  assert.equal(updated.releaseVerifiedThisRun,true);
});

test('an acknowledged upload survives interrupted provider verification and is never repeated during recovery', async () => {
  const snapshots = [];
  let uploads = 0;
  let confirmations = 0;
  let activeVersion = '00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  const selected = {
    ...adapter({ https: releaseObservation }),
    deployOwnedReference: async (_input, { recordUploadStart, recordUpload }) => {
      await recordUploadStart();
      assert.equal(snapshots.at(-1).unacknowledgedUpload.id, 'deploy-owned-reference');
      uploads++;
      await recordUpload(uploadedRelease());
      assert.equal(snapshots.at(-1).unacknowledgedUpload, undefined);
      assert.equal(snapshots.at(-1).pendingRelease.evidence.version, uploadedRelease().version);
      throw new ReadinessFailure('unavailable');
    },
    confirmReportedReference: async receipt => {
      confirmations++;
      if (receipt.evidence.version !== activeVersion) throw new ReadinessFailure('source');
    },
  };
  const run = (previous, operation) => runReadinessSession(createReadinessSession(context(), previous), selected,
    state => snapshots.push(structuredClone(state)), { operation });

  const interrupted = await run(null, 'deploy-owned-reference');
  assert.equal(interrupted.state, 'failed');
  assert.equal(interrupted.pendingRelease.verificationRequired, true);
  assert.equal(interrupted.verifiedRelease, undefined);
  assert.doesNotMatch(JSON.stringify(readinessReport(interrupted)), /78687861|fixture\.test/);
  const duplicate = await run(interrupted, 'deploy-owned-reference');
  assert.equal(duplicate.operation.state, 'blocked');
  assert.equal(uploads, 1);
  assert.equal(confirmations, 0);
  const wrongVersion = await run(duplicate, null);
  assert.equal(wrongVersion.state, 'failed');
  assert.equal(wrongVersion.checks.https.issue.code, 'source');
  assert.deepEqual(wrongVersion.pendingRelease, interrupted.pendingRelease);
  activeVersion = uploadedRelease().version;
  const recovered = await run(wrongVersion, null);
  assert.equal(recovered.state, 'verified');
  assert.equal(recovered.pendingRelease, undefined);
  assert.equal(recovered.pendingOperations, undefined);
  assert.equal(recovered.operation, undefined);
  assert.equal(recovered.verifiedRelease.evidence.version, activeVersion);
  assert.equal(recovered.releaseVerifiedThisRun, true);
  assert.equal(recovered.releaseRecoveredThisRun, true);
  assert.equal(uploads, 1);
  assert.equal(confirmations, 2);
});

test('the upload remains protected if the final HTTPS check fails after the adapter finishes', async () => {
  let uploads = 0;
  let observed = { ...releaseObservation(), commit: 'c'.repeat(40) };
  const selected = {
    ...adapter({ https: () => observed }),
    deployOwnedReference: async (_input, { recordUpload }) => {
      uploads++;
      const evidence = uploadedRelease();
      await recordUpload(evidence);
      return evidence;
    },
  };
  const run = (previous, operation) => runReadinessSession(createReadinessSession(context(), previous), selected,
    () => {}, { operation });
  const initial = await run(null, 'deploy-owned-reference');
  assert.equal(initial.operation.state, 'performed');
  assert.equal(initial.state, 'failed');
  assert.equal(initial.pendingRelease.verificationRequired, true);
  observed = releaseObservation();
  const duplicate = await run(initial, 'deploy-owned-reference');
  assert.equal(duplicate.operation.state, 'blocked');
  assert.equal(uploads, 1);
  const missingConfirmation = await run(duplicate, null);
  assert.equal(missingConfirmation.state, 'failed');
  assert.equal(missingConfirmation.verifiedRelease, undefined);
});

test('a new local commit can recover an older active upload without claiming the new commit is deployed', async () => {
  let activeVersion=uploadedRelease().version;
  let uploads=0;
  const selected={
    ...adapter({https:releaseObservation}),
    deployOwnedReference:async (_input,{recordUpload})=>{
      uploads++;
      await recordUpload(uploadedRelease());
      throw new ReadinessFailure('unavailable');
    },
    confirmReportedReference:async upload=>{
      if(upload.evidence.version!==activeVersion)throw new ReadinessFailure('source');
    },
  };
  const original=await runReadinessSession(createReadinessSession(context()),selected,()=>{},
    {operation:'deploy-owned-reference'});
  const changed={...context(),source:'c'.repeat(40)};
  const check=async (https,previous=original)=>runReadinessSession(createReadinessSession(changed,previous),
    {...selected,checks:adapter({https}).checks});
  const recovered=await check(releaseObservation);
  assert.equal(recovered.state,'failed');
  assert.equal(recovered.checks.https.issue.code,'source');
  assert.equal(recovered.pendingRelease,undefined);
  assert.equal(recovered.verifiedRelease.evidence.commit,context().source);
  assert.equal(recovered.releaseVerifiedThisRun,undefined);
  assert.equal(recovered.releaseRecoveredThisRun,true);

  const githubMoved=await check(()=>{throw new ReadinessFailure('source');});
  assert.equal(githubMoved.state,'failed');
  assert.equal(githubMoved.pendingRelease,undefined);
  assert.equal(githubMoved.verifiedRelease.evidence.commit,context().source);
  assert.equal(githubMoved.releaseVerifiedThisRun,undefined);
  assert.equal(githubMoved.releaseRecoveredThisRun,true);
  assert.doesNotMatch(JSON.stringify(readinessReport(githubMoved)), /fixture\.test|78687861/);

  activeVersion='00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  const wrong=await check(releaseObservation);
  assert.equal(wrong.state,'failed');
  assert.equal(wrong.verifiedRelease,undefined);
  assert.equal(wrong.releaseRecoveredThisRun,undefined);
  assert.equal(wrong.pendingRelease.evidence.commit,context().source);
  assert.equal(uploads,1);
});

test('later checks retain the last verified release for the same app without reusing it as a current check', async () => {
  const original = context();
  const selected = {
    ...adapter({ https: releaseObservation }),
    deployOwnedReference: async () => uploadedRelease(),
  };
  const initial = await runReadinessSession(createReadinessSession(original), selected, () => {},
    { operation: 'deploy-owned-reference' });
  assert.equal(initial.releaseVerifiedThisRun, true);
  const recorded = initial.verifiedRelease;
  assert.equal(recorded.evidence.version, uploadedRelease().version);

  const nextSource = 'c'.repeat(40);
  const edited = { ...original, source: nextSource, dirty: true };
  const checked = await runReadinessSession(createReadinessSession(edited, initial), selected);
  assert.equal(checked.operation, undefined);
  assert.equal(checked.releaseVerifiedThisRun, undefined);
  assert.deepEqual(checked.verifiedRelease, recorded);
  assert.ok(!JSON.stringify(readinessReport(checked)).includes(recorded.evidence.version));
  assert.equal(createReadinessSession({ ...edited, account: 'd'.repeat(32) }, checked).verifiedRelease, undefined);
  assert.equal(createReadinessSession({ ...edited, workspace: '/fictional/another' }, checked).verifiedRelease, undefined);

  const cancelled = await runReadinessSession(createReadinessSession(edited, checked), selected, () => {}, { cancel: true });
  assert.deepEqual(createReadinessSession(edited, cancelled).verifiedRelease, recorded);
  const legacy = { ...initial };
  delete legacy.verifiedRelease;
  assert.deepEqual(createReadinessSession(edited, legacy).verifiedRelease, recorded);

  const nextVersion = '00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  const newLive = { ...releaseObservation(), commit: nextSource };
  const opts = { operation: 'update-owned-reference', useSavedRelease: true };
  const calls = [];
  const noChecks = adapter({}, calls);
  const wrongScope = createReadinessSession({ ...edited, worker: 'another-hello' }, checked);
  await assert.rejects(runReadinessSession(wrongScope, noChecks, () => {}, opts), /No verified release receipt matches/);
  const pending = createReadinessSession(edited, { ...checked, pendingRelease: { ...recorded, id: 'update-owned-reference' } });
  await assert.rejects(runReadinessSession(pending, noChecks, () => {}, opts), /upload still needs verification/);
  await assert.rejects(runReadinessSession(createReadinessSession(edited, checked), noChecks, () => {},
    { ...opts, previousDeployment: { source: recorded.evidence.commit, version: recorded.evidence.version } }),
  /without a separate previous source or version/);
  assert.deepEqual(calls, []);

  const updated = await runReadinessSession(createReadinessSession(edited, checked), {
    ...adapter({ https: () => newLive }, calls),
    updateOwnedReference: async (previous) => {
      assert.deepEqual(calls, ['agent', 'github', 'cloudflare']);
      assert.deepEqual(previous, { source: recorded.evidence.commit, version: recorded.evidence.version });
      calls.push('upload');
      return { ...uploadedRelease(), commit: nextSource, version: nextVersion };
    },
  }, () => {}, opts);
  assert.deepEqual(calls, ['agent', 'github', 'cloudflare', 'upload', 'https']);
  assert.equal(updated.state, 'verified');
  assert.equal(updated.releaseVerifiedThisRun, true);
  assert.equal(updated.verifiedRelease.evidence.version, nextVersion);
});

test('cancellation, unknown context secrets, duplicate check adapters and arbitrary operations fail closed',async()=>{
  assert.throws(()=>createReadinessSession({...context(),apiToken:'secret-token'}));
  assert.throws(()=>createReadinessSession({...context(),target:{origin:'https://token@hello.example.test',repo:'fixture/hello'}}));
  for(const field of ['repo','source','account','worker']){
    for(const value of [0,false,{},[], ''])assert.throws(()=>createReadinessSession({...context(),[field]:value}),field);
    assert.doesNotThrow(()=>createReadinessSession({...context(),[field]:null}));
  }
  for(const target of [0,false,[],{origin:'https://hello.example.test',repo:'fixture/hello',apiToken:'secret-token'},{origin:0,repo:'fixture/hello'}])assert.throws(()=>createReadinessSession({...context(),target}));
  const cancelled=await runReadinessSession(createReadinessSession(context()),{checks:[]},()=>{},{cancel:true});
  assert.equal(cancelled.state,'cancelled');assert.equal(cancelled.expiresAt,null);
  await assert.rejects(runReadinessSession(createReadinessSession(context()),adapter(),()=>{},{operation:'arbitrary-shell'}));
  const broken=adapter();broken.checks[3]=broken.checks[0];await assert.rejects(runReadinessSession(createReadinessSession(context()),broken));
});

test('an independent consumer shares the workspace lock and cannot dispatch an unreviewed repository deployment',async()=>{
  const workspace=mkdtempSync(join(tmpdir(),'composer-readiness-test-'));
  try{
    const {mkdirSync}=await import('node:fs');mkdirSync(join(workspace,'.private'));
    writeFileSync(join(workspace,'.private/readiness.lock'),'fictional-owner');
    await assert.rejects(runLocalReadiness({workspace}),/Another readiness run/);
    await assert.rejects(createLocalAdapter({...context(),workspace}).deployReference(),error=>error instanceof ReadinessFailure&&error.code==='configuration');
  }finally{rmSync(workspace,{recursive:true});}
});


test('failed reference intent remains visible through read-only resume until explicit retry or cancellation',async()=>{
 const calls=[],selected=adapter({},calls);selected.deployReference=async()=>{calls.push('deployment-attempt');throw new ReadinessFailure('unavailable');};
 const failed=await runReadinessSession(createReadinessSession(context()),selected,()=>{},{operation:'deploy-reference'});
 assert.equal(failed.state,'failed');assert.equal(failed.checks.https.state,'verified');
 const inspection=inspectReadiness(failed);
 assert.equal(inspection.ready,false);assert.ok(inspection.next.some(item=>item.operation==='deploy-reference'));
 assert.equal(inspection.next.find(item=>item.operation==='deploy-reference').recovery,'agent-retry');
 const resumed=await runReadinessSession(createReadinessSession(context(),failed),selected);
 assert.equal(resumed.state,'failed');assert.equal(resumed.expiresAt,null);
 assert.equal(calls.filter(value=>value==='deployment-attempt').length,1);
 assert.equal(inspectReadiness(resumed).ready,false);assert.ok(inspectReadiness(resumed).next.some(item=>item.operation==='deploy-reference'));
 const setup=await runReadinessSession(createReadinessSession(context(),resumed),{...adapter(),installReferenceTools:async()=>({changed:false})},()=>{},{operation:'install-reference-tools'});
 assert.equal(setup.operation.state,'performed');assert.equal(setup.state,'failed');assert.ok(inspectReadiness(setup).next.some(item=>item.operation==='deploy-reference'));
 const repaired={...adapter({https:releaseObservation}),deployReference:async()=>uploadedRelease()};
 const retried=await runReadinessSession(createReadinessSession(context(),setup),repaired,()=>{},{operation:'deploy-reference'});
 assert.equal(retried.state,'verified');assert.equal(inspectReadiness(retried).ready,true);assert.deepEqual(inspectReadiness(retried).next,[]);
 const cancelled=await runReadinessSession(createReadinessSession(context(),failed),selected,()=>{},{cancel:true});
 assert.equal(cancelled.state,'cancelled');assert.equal(inspectReadiness(cancelled).ready,false);
 const afterCancellation=await runReadinessSession(createReadinessSession(context(),cancelled),adapter());
 assert.equal(afterCancellation.state,'verified');assert.equal(afterCancellation.operation,undefined);
 const changed=await runReadinessSession(createReadinessSession({...context(),worker:'different-reference'},failed),adapter());
 assert.equal(changed.state,'verified');assert.equal(changed.operation,undefined);
});


test('legacy blocked intent cannot disappear when an unrelated reference setup succeeds',async()=>{
 const previous=await runReadinessSession(createReadinessSession(context()),{...adapter({github:async()=>{throw new ReadinessFailure('permission');}}),deployReference:async()=>({})},()=>{},{operation:'deploy-reference'});
 previous.operation={state:'blocked',action:'Resolve the prerequisite checks before deployment.'};delete previous.pendingOperations;
 const resumed=await runReadinessSession(createReadinessSession(context(),previous),{...adapter(),installReferenceTools:async()=>({changed:false})},()=>{},{operation:'install-reference-tools'});
 assert.equal(resumed.operation.state,'performed');assert.equal(resumed.state,'action_required');assert.equal(resumed.expiresAt,null);
 assert.equal(inspectReadiness(resumed).ready,false);assert.ok(inspectReadiness(resumed).next.some(item=>item.operation==='reference-operation'));
 const cancelled=await runReadinessSession(createReadinessSession(context(),resumed),adapter(),()=>{},{cancel:true});
 const checked=await runReadinessSession(createReadinessSession(context(),cancelled),adapter());assert.equal(inspectReadiness(checked).ready,true);
});


test('local edits and commits preserve unfinished intent in the same target scope without retries',async()=>{
 const original=context();let installs=0;const a={...adapter(),installReferenceTools:async()=>{installs++;throw new ReadinessFailure('unavailable');}};
 const failed=await runReadinessSession(createReadinessSession(original),a,()=>{},{operation:'install-reference-tools'});assert.equal(failed.state,'failed');
 for(const patch of [{dirty:true},{source:'e'.repeat(40)}]){const next=await runReadinessSession(createReadinessSession({...original,...patch},failed),a);assert.equal(inspectReadiness(next).ready,false);assert.equal(next.pendingOperations[0].id,'install-reference-tools');assert.equal(next.pendingOperations[0].recovery,'agent-recheck');assert.equal(installs,1);assert.ok(Object.values(inspectReadiness(next).capabilities).every(Boolean));}
 const other=createReadinessSession({...original,workspace:'/fictional/different-project'},failed);assert.equal(other.pendingOperations,undefined);
 const cancelled=await runReadinessSession(createReadinessSession({...original,dirty:true},failed),a,()=>{},{cancel:true});assert.equal(cancelled.state,'cancelled');assert.equal(inspectReadiness(cancelled).ready,false);assert.equal(installs,1);
});


test('selecting a deployment target retains relevant local preparation without retrying',async()=>{
 const selected=context();
 const before={...selected,target:null,account:null,worker:null};
 const saved=createReadinessSession(before);
 const workspaceOps=['install-workspace-tools','prepare-site-skills','clone-reference'];
 const repositoryOps=['install-reference-tools','own-reference'];
 const cloneDestination='/fictional/first-hello-checkout';
 const ownedRepo='fixture/owned-hello';
 saved.pendingOperations=[
   {id:workspaceOps[0],state:'failed'},
   {id:workspaceOps[1],state:'prepared'},
   {id:workspaceOps[2],state:'failed',destination:cloneDestination},
   {id:repositoryOps[0],state:'failed'},
   {id:repositoryOps[1],state:'failed',repository:ownedRepo},
   {id:'deploy-reference',state:'failed'},
 ];
 const resumed=createReadinessSession(selected,saved);
 assert.deepEqual(resumed.pendingOperations.map(({id})=>id),[...workspaceOps,...repositoryOps]);
 const checked=await runReadinessSession(resumed,adapter());
 assert.equal(checked.state,'failed');
 assert.equal(checked.operation,undefined);
 assert.ok(Object.values(inspectReadiness(checked).capabilities).every(Boolean));
 const portable=readinessReport(checked);
 assert.deepEqual(portable.operations.map(({id})=>id),[...workspaceOps,...repositoryOps]);
 assert.doesNotMatch(JSON.stringify(portable),/first-hello-checkout|owned-hello/);
 await assert.rejects(runReadinessSession(createReadinessSession(selected,checked),adapter(),()=>{},
   {operation:'clone-reference',destination:'/fictional/other-checkout'}),/another destination/);
 await assert.rejects(runReadinessSession(createReadinessSession(selected,checked),adapter(),()=>{},
   {operation:'own-reference',repository:'fixture/different-owner-repo'}),/another repository/);
 const changedRepo=createReadinessSession({...selected,repo:'fixture/another-project'},saved);
 assert.deepEqual(changedRepo.pendingOperations.map(({id})=>id),workspaceOps);
 const unknownRepo=createReadinessSession({...before,repo:null});
 unknownRepo.pendingOperations=saved.pendingOperations;
 const unknownRepositoryAfterTargetChange=createReadinessSession({...selected,repo:null},unknownRepo);
 assert.deepEqual(unknownRepositoryAfterTargetChange.pendingOperations.map(({id})=>id),workspaceOps);
 const changedWorkspace=createReadinessSession({...selected,workspace:'/fictional/other-project'},saved);
 assert.equal(changedWorkspace.pendingOperations,undefined);
});

test('the Ready Example release workspace uses its own declared Wrangler pin', t=>{
 const root=mkdtempSync(join(tmpdir(),'ready-cf-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const pkg=(dir,value)=>writeFileSync(join(root,dir,'package.json'),JSON.stringify(value));
 const tool='cloudflare/node_modules/wrangler';
 mkdirSync(join(root,tool,'bin'),{recursive:true});
 pkg('',{name:'app-composer-hello'});
 pkg('cloudflare',{name:'ready-example-release',private:true,devDependencies:{wrangler:'4.164.0',cf:'1.1.0'}});
 pkg(tool,{name:'wrangler',version:'4.164.0',bin:{wrangler:'./bin/wrangler.js'}});
 writeFileSync(join(root,tool,'bin/wrangler.js'),'console.log("4.164.0")');
 assert.equal(installedWrangler(root),'4.164.0');
 assert.equal(runWorkspaceWrangler(root,['--version']),'4.164.0');
 pkg(tool,{name:'wrangler',version:'4.177.0',bin:{wrangler:'./bin/wrangler.js'}});
 assert.throws(()=>installedWrangler(root),ReadinessFailure);
 pkg('cloudflare',{name:'ready-example-release',private:true,devDependencies:{wrangler:'4.177.0',cf:'1.1.0'}});
 assert.throws(()=>installedWrangler(root),ReadinessFailure);
 pkg('cloudflare',{name:'ready-example-release',private:true,devDependencies:{wrangler:'4.177.0',cf:'1.4.0'}});
 assert.equal(installedWrangler(root),'4.177.0');
 pkg('cloudflare',{name:'ready-example-release',private:true,devDependencies:{wrangler:'4.164.0',cf:'1.1.0'}});
 pkg(tool,{name:'wrangler',version:'4.158.0',bin:{wrangler:'./bin/wrangler.js'}});
 assert.throws(()=>installedWrangler(root),ReadinessFailure);
 pkg(tool,{name:'wrangler',version:'4.164.0',bin:{wrangler:'./bin/wrangler.js'}});
 pkg('cloudflare',{name:'unrelated',private:true,devDependencies:{wrangler:'4.164.0',cf:'1.1.0'}});
 assert.throws(()=>installedWrangler(root),ReadinessFailure);
});
