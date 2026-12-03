import test from 'node:test';import assert from 'node:assert/strict';
import {referenceDeployment,verifyNewWorkersDevTarget} from '../lib/get-ready/local.mjs';
import {recipe,createReadinessSession,runReadinessSession,inspectReadiness,ReadinessFailure,createLocalAdapter,discoverWorkspace} from '../lib/get-ready/index.mjs';
import {writeFileSync,readFileSync,existsSync,linkSync} from 'node:fs';
import {join} from 'node:path';
const scope={workspace:'/fictional/hello',repo:'fixture/hello',source:'a'.repeat(40),dirty:false,account:'b'.repeat(32),worker:'my-first-app',target:{origin:'https://my-first-app.fixture.workers.dev',repo:'fixture/hello'}};
import {fixture} from './fixtures/readiness-target.mjs';
import {ownedFixture} from './fixtures/owned-reference.mjs';
const response=body=>Response.json({success:true,result:body});

test('target profile binds workers.dev to the selected account namespace and has no launch routes, data/services or previews',()=>{
 const config=referenceDeployment(scope,'2026-10-13','fixture');assert.equal(config.name,scope.worker);assert.equal(config.account_id,scope.account);assert.equal(config.vars.PUBLIC_ORIGIN,scope.target.origin);assert.equal(config.limits.cpu_ms,10);assert.equal(config.preview_urls,false);assert.equal(config.routes,undefined);assert.equal(config.services,undefined);assert.equal(config.d1_databases,undefined);
 for(const input of [{...scope,account:'invalid'},{...scope,worker:'Other/App'},{...scope,target:{origin:'https://my-first-app.another.workers.dev'}}])assert.throws(()=>referenceDeployment(input,'2026-10-13','fixture'),error=>error instanceof ReadinessFailure&&error.code==='configuration');
});

test('name selection reads only the exact account and rejects collisions, other subdomains, malformed/partial inventory and denied permission',async()=>{
 const requests=[];const env={CLOUDFLARE_API_TOKEN:'fictional-only'};
 const request=async(url,options)=>{requests.push({url,method:options.method??'GET',redirect:options.redirect});return response(url.endsWith('/subdomain')?{subdomain:'fixture'}:[{id:'unrelated-app'}]);};
 assert.deepEqual(await verifyNewWorkersDevTarget(scope,env,request),{subdomain:'fixture',available:true});assert.equal(requests.length,2);assert.ok(requests.every(r=>r.url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+scope.account+'/workers/')&&r.method==='GET'&&r.redirect==='error'));
 const cases=[
  [async url=>response(url.endsWith('/subdomain')?{subdomain:'another'}:[]),'configuration'],
  [async url=>response(url.endsWith('/subdomain')?{subdomain:'fixture'}:[{id:scope.worker}]),'configuration'],
  [async url=>response(url.endsWith('/subdomain')?{subdomain:'fixture'}:[{}]),'response'],
  [async url=>url.endsWith('/subdomain')?response({subdomain:'fixture'}):Response.json({success:true,result:[],result_info:{total_pages:2,total_count:3}}),'response'],
  [async()=>new Response('Private provider body',{status:403}),'permission'],
 ];
 for(const [request,code] of cases)await assert.rejects(verifyNewWorkersDevTarget(scope,env,request),error=>error instanceof ReadinessFailure&&error.code===code);
});

test('preparation executes after selected-account verification, does not grant readiness and exposes its next step without automatic retry',async()=>{
 const calls=[];const adapter={checks:recipe.checks.map(id=>({id,label:id,verify:async()=>{calls.push(id);return {checked:true};}})),prepareReferenceTarget:async()=>{calls.push('prepare');return {changed:true,deployed:false};}};
 const session=await runReadinessSession(createReadinessSession(scope),adapter,()=>{},{operation:'prepare-reference-target'});assert.deepEqual(calls,['agent','github','cloudflare','prepare','https']);assert.equal(session.operation.state,'performed');assert.equal(session.expiresAt,null);const summary=inspectReadiness(session);assert.equal(summary.ready,false);assert.ok(summary.next.some(item=>item.operation==='prepare-reference-target'&&item.state==='prepared'));assert.ok(!JSON.stringify(summary).includes(scope.workspace));
 const blocked={...adapter,checks:adapter.checks.map(check=>check.id==='cloudflare'?{...check,verify:async()=>{throw new ReadinessFailure('authentication');}}:check),prepareReferenceTarget:async()=>assert.fail('Unverified account cannot prepare target')};assert.equal((await runReadinessSession(createReadinessSession(scope),blocked,()=>{},{operation:'prepare-reference-target'})).operation.state,'blocked');
});


test('actual local preparation changes only owned deployment data and preserves source/launch target on collision or provider-wait edits',async()=>{
 const priorFetch=globalThis.fetch;
 for(const mode of ['success','collision','edit','account-conflict','hardlink']){
  const f=fixture();try{
   if(mode==='hardlink')linkSync(join(f.workspace,'wrangler.jsonc'),join(f.root,'outside-owner.jsonc'));
   let reads=0;globalThis.fetch=async url=>{reads++;if(mode==='edit'&&reads===2)writeFileSync(join(f.workspace,'worker.txt'),'Owner work while checking account\n');return response(url.endsWith('/subdomain')?{subdomain:'fixture'}:mode==='collision'?[{id:scope.worker}]:[]);};
   const adapter=createLocalAdapter(f.context,mode==='account-conflict'?{...f.env,CLOUDFLARE_ACCOUNT_ID:'c'.repeat(32)}:f.env);
   if(mode==='success'){
    const result=await adapter.prepareReferenceTarget();assert.equal(result.deployed,false);assert.equal(result.changed,true);assert.deepEqual(JSON.parse(readFileSync(join(f.workspace,'wrangler.jsonc'),'utf8')),referenceDeployment(f.context,'2026-10-13','fixture'));assert.equal(f.git(['rev-parse','HEAD']),f.source);assert.equal(f.git(['status','--porcelain']),'M wrangler.jsonc');assert.equal(reads,4);
    // Caller must review the dirty configuration; successful intent is never repeated automatically.
    await assert.rejects(createLocalAdapter(discoverWorkspace(f.workspace),f.env).prepareReferenceTarget());
   }else{
    await assert.rejects(adapter.prepareReferenceTarget(),error=>error instanceof ReadinessFailure);assert.equal(readFileSync(join(f.workspace,'wrangler.jsonc'),'utf8'),f.original);if(mode==='account-conflict'||mode==='hardlink')assert.equal(reads,0);if(mode==='hardlink')assert.equal(readFileSync(join(f.root,'outside-owner.jsonc'),'utf8'),f.original);if(mode==='edit')assert.equal(readFileSync(join(f.workspace,'worker.txt'),'utf8'),'Owner work while checking account\n');
   }
   assert.equal(existsSync(join(f.workspace,'.private/deploy')),false);
  }finally{globalThis.fetch=priorFetch;f.cleanup();}
 }
});

test('an acknowledged upload must match the committed build and fully active scoped Worker', async t => {
  const f=fixture();
  t.after(f.cleanup);
  const hello={title:'Fictional Hello',intro:'Fixture & friends',theme:'midnight'};
  writeFileSync(join(f.workspace,'config.json'),JSON.stringify(hello));
  f.git(['add','config.json']);
  f.git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.test','commit','-m','Reviewed Hello config']);
  const uploadedSource=f.git(['rev-parse','HEAD']);
  writeFileSync(join(f.workspace,'config.json'),JSON.stringify({...hello,title:'Local edit'}));
  f.git(['add','config.json']);
  f.git(['-c','user.name=Fictional fixture','-c','user.email=fixture@example.test','commit','-m','Change the local Hello title']);
  const context={...f.context,source:f.git(['rev-parse','HEAD'])};
  const version='78687861-1b3d-4274-a378-350b7501b8c6';
  const reported={id:'deploy-owned-reference',state:'performed',evidence:{
    repository:context.repo,commit:uploadedSource,account:context.account,
    worker:context.worker,url:context.target.origin,version,
  }};
  const provider='https://api.cloudflare.com/client/v4/accounts/'+context.account+'/workers/';
  const build=context.target.origin+'/build.json';
  const page=context.target.origin+'/';
  const deployments=provider+'scripts/'+context.worker+'/deployments?page=1&per_page=1';
  const requests=[];
  let liveTitle=hello.title;
  let liveSource=uploadedSource;
  let activeVersion=version;
  let versionAfterHttps=null;
  let activePercentage=100;
  let responsePage;
  const pageResponse=content=>new Response('<html><head></head><body>'+content+'</body></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
  const homepage=(title, main='<main id="main">')=>`${main}<section class="hello"><div><h1>${title}</h1><p class="lede">Fixture &amp; friends</p></div></section></main>`;
  t.mock.method(globalThis,'fetch',async (url, options) => {
    requests.push(url);
    assert.equal(options.method??'GET','GET');
    if(url===provider+'subdomain')return response({subdomain:'fixture'});
    if(url===provider+'scripts/'+context.worker+'/subdomain')return response({enabled:true});
    if(url===build){
      if(versionAfterHttps)activeVersion=versionAfterHttps;
      return Response.json({app:'hello',commit:liveSource,title:liveTitle,contract:1,dataVersion:1});
    }
    if(url===page){
      assert.equal(options.redirect,'manual');
      assert.equal(new Headers(options.headers).has('authorization'),false);
      return responsePage?.() ?? pageResponse(homepage(liveTitle));
    }
    if(url===deployments)return response({deployments:[{versions:[{version_id:activeVersion,percentage:activePercentage}]}]});
    assert.fail('Unexpected recovery request');
  });
  const selected=createLocalAdapter(context,f.env);
  await selected.confirmReportedReference(reported);
  assert.deepEqual(requests,[deployments,provider+'subdomain',provider+'scripts/'+context.worker+'/subdomain',build,page,deployments]);
  responsePage=()=>new Response('Private provider error',{status:503});
  await assert.rejects(selected.confirmReportedReference(reported),{code:'unavailable'});
  responsePage=()=>new Response('<main><h1>Wrong heading</h1></main>',{headers:{'Content-Type':'text/html'}});
  await assert.rejects(selected.confirmReportedReference(reported),{code:'source'});
  const decoy=homepage('Fictional Hello');
  for(const content of [
    `<template>${decoy}</template>`, `<script>${decoy}</script>`,
    `<template><template></template>${decoy}</template>`, `<textarea>${decoy}</textarea>`,
    homepage('Fictional Hello','<main id="main" hidden>'), `<div hidden>${decoy}</div>`,
  ]){
    responsePage=()=>pageResponse(content+homepage('Sign in'));
    await assert.rejects(selected.confirmReportedReference(reported),{code:'source'});
  }
  responsePage=()=>new Response('<main>'+('x'.repeat(128*1024))+'</main>',{headers:{'Content-Type':'text/html'}});
  await assert.rejects(selected.confirmReportedReference(reported),{code:'response'});
  responsePage=()=>new Response(null,{status:302,headers:{Location:'https://fixture.example.test/login'}});
  await assert.rejects(selected.confirmReportedReference(reported),{code:'response'});
  responsePage=undefined;
  liveTitle='Wrong build';
  await assert.rejects(selected.confirmReportedReference(reported),{code:'source'});
  assert.equal(requests.at(-1),build);
  liveTitle=hello.title;
  activePercentage=50;
  await assert.rejects(selected.confirmReportedReference(reported),{code:'source'});
  assert.equal(requests.at(-1),deployments);
  const count=requests.length;
  await assert.rejects(selected.confirmReportedReference({...reported,evidence:{...reported.evidence,worker:'another-app'}}),{code:'source'});
  assert.equal(requests.length,count);

  activePercentage=100;
  versionAfterHttps='00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  await assert.rejects(selected.confirmReportedReference(reported),{code:'source'});
  assert.equal(requests.at(-1),deployments);
  activeVersion=version;
  versionAfterHttps=null;
  const {version: _, ...knownScope}=reported.evidence;
  const attempt={id:'update-owned-reference',evidence:{...knownScope,commit:context.source}};
  const before=requests.length;
  assert.deepEqual(await selected.observeUnacknowledgedReference(attempt,reported),{source:uploadedSource,version});
  assert.deepEqual(requests.slice(before),[deployments,provider+'subdomain',provider+'scripts/'+context.worker+'/subdomain',build,page,deployments]);

  const newerVersion='00da331d-eadb-4c07-96ac-d0e6dfa3f311';
  liveSource=context.source;
  liveTitle='Local edit';
  activeVersion=newerVersion;
  assert.deepEqual(await selected.observeUnacknowledgedReference(attempt,reported),{source:context.source,version:newerVersion});
  versionAfterHttps=version;
  await assert.rejects(selected.observeUnacknowledgedReference(attempt,reported),{code:'source'});
  versionAfterHttps=null;
  liveSource='d'.repeat(40);
  await assert.rejects(selected.observeUnacknowledgedReference(attempt,reported),{code:'source'});
  activePercentage=50;
  await assert.rejects(selected.observeUnacknowledgedReference(attempt,reported),{code:'source'});
  assert.equal(requests.at(-1),deployments);
});

test('the first owned release retains its receipt if the uploaded version stops serving during verification', async t => {
 const f=ownedFixture();
 t.after(f.cleanup);
 const {context,env}=f;
 const version='11111111-2222-4333-8444-555555555555';
 const competingVersion='78687861-1b3d-4274-a378-350b7501b8c6';
 const provider='https://api.cloudflare.com/client/v4/accounts/'+context.account+'/workers/';
 const deployments=provider+'scripts/'+context.worker+'/deployments?page=1&per_page=1';
 const requests=[];
 let serving=version;
 let switchAfterPage=true;
 const timer=globalThis.setTimeout;
 t.mock.method(globalThis,'setTimeout',(callback,delay,...args)=>timer(callback,delay===1500?0:delay,...args));
 t.mock.method(globalThis,'fetch',async (url, options)=>{
  requests.push(url);
  assert.equal(options?.method??'GET','GET');
  if(url===provider+'subdomain')return response({subdomain:'fixture'});
  if(url===provider+'scripts')return response([]);
  if(url===provider+'scripts/'+context.worker+'/subdomain')return response({enabled:true});
  if(url===deployments)return response({deployments:[{versions:[{version_id:serving,percentage:100}]}]});
  if(url===context.target.origin+'/build.json')return Response.json({
   app:'hello',title:'Fictional welcome',commit:context.source,contract:1,dataVersion:1,
  });
  if(url===context.target.origin+'/'){
   if(switchAfterPage)serving=competingVersion;
   return new Response('<html><head></head><body><main id="main"><section class="hello"><div><h1>Fictional welcome</h1><p class="lede">Fictional starter</p></div></section></main></body></html>',
    {headers:{'Content-Type':'text/html'}});
  }
  assert.fail('Unexpected fixture URL: '+url);
 });
 const adapter=createLocalAdapter(context,env);
 adapter.checks=recipe.checks.map(id=>({ id,label:id,verify:async()=>id==='https'?{
  commit:context.source,url:context.target.origin,repository:context.repo,account:context.account,domain:{worker:context.worker},
 }:{checked:true} }));
 const attempted=await runReadinessSession(createReadinessSession(context),adapter,()=>{},{operation:'deploy-owned-reference'});
 assert.equal(attempted.state,'failed');
 assert.equal(attempted.pendingRelease.evidence.version,version);
 assert.equal(attempted.verifiedRelease,undefined);
 const pageIndex=requests.indexOf(context.target.origin+'/');
 assert.ok(requests.indexOf(deployments)<pageIndex);
 assert.equal(requests[pageIndex+1],deployments);
 assert.deepEqual(f.events().map(({dryRun})=>dryRun),[true,false]);
 switchAfterPage=false;
 serving=version;
 const recovered=await runReadinessSession(createReadinessSession(context,attempted),adapter);
 assert.equal(recovered.releaseRecoveredThisRun,true);
 assert.equal(recovered.verifiedRelease.evidence.version,version);
 assert.equal(recovered.pendingRelease,undefined);
 assert.deepEqual(f.events().map(({dryRun})=>dryRun),[true,false]);
});
