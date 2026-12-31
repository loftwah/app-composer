import {prepareSiteSkills,validateSkillPurpose,validateSkillInventory} from './site-skills.mjs';
import {mkdirSync,mkdtempSync,rmSync,readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync,lstatSync,realpathSync,constants,fstatSync,ftruncateSync,symlinkSync,rmdirSync} from 'node:fs';
import {resolve,dirname,basename,isAbsolute,relative} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {prepareWorkspaceTools,workspaceToolEnvironment,copyReservedDirectory} from './workspace-tools.mjs';
import {prepareOwnedReference} from './ownership.mjs';
import {githubRepository,isWorkerVersion,referenceReleaseDetails,referenceUploadStarted,sameReadinessTarget} from './state.mjs';
import {ReadinessFailure,ReadinessHomepageFailure,runReadinessCommand,readinessJSON} from './check.mjs';
import {createReadinessSession,runReadinessSession,recipe,ReadinessSavedReleaseError} from './engine.mjs';
import {localChecks,isSupportedNode,verifyReferenceRouting,installedWrangler,runWorkspaceWrangler,wranglerEnvironment,cloudflareToken} from './local-checks.mjs';

export const referenceInstallArgs=Object.freeze(['install','--frozen-lockfile','--ignore-scripts','--ignore-pnpmfile','--registry=https://registry.npmjs.org','--userconfig=/dev/null']);
export function referenceInstallEnvironment(env,configDir) {
  const selected=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(key=>env[key]!==undefined).map(key=>[key,env[key]]));
  return {...selected,CI:'true',XDG_CONFIG_HOME:configDir};
}

export function referenceReleaseEnvironment(context,env) {
  return {...wranglerEnvironment(env),GH_HOST:'github.com',HELLO_REPOSITORY:context.repo,HELLO_ACCOUNT_ID:context.account,HELLO_WORKER:context.worker,HELLO_ORIGIN:context.target?.origin};
}

// Public source acquisition needs no GitHub/Cloudflare credential or user Git hook.
export function referenceCloneEnvironment(env,home) {
  const selected=Object.fromEntries(['PATH','TMPDIR','LANG','LC_ALL'].filter(key=>env[key]!==undefined).map(key=>[key,env[key]]));
  return {...selected,HOME:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ASKPASS:'/usr/bin/false'};
}

async function cloneReference(context,env,requested) {
  if(typeof requested!=='string'||!isAbsolute(requested)||requested.includes('\0')||resolve(requested)!==requested)throw new ReadinessFailure('configuration');
  let parent;
  try{parent=realpathSync(dirname(requested));if(!lstatSync(parent).isDirectory())throw new Error();}catch{throw new ReadinessFailure('configuration');}
  // Resolve the existing parent once, including macOS's /var → /private/var alias.
  const destination=resolve(parent,basename(requested));
  const trusted=recipe.operations['clone-reference'].source;
  // This read is the acquisition prerequisite even when no parent repo exists.
  // An inherited enterprise host must not select another source authority.
  const source=runReadinessCommand('gh',['api','repos/'+trusted+'/commits/main','--hostname','github.com','--jq','.sha'],{cwd:context.workspace,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
  if(!/^[a-f0-9]{40}$/.test(source))throw new ReadinessFailure('response');
  const configDir=mkdtempSync(resolve(tmpdir(),'composer-clone-config-'));
  try{
    const cloneEnv=referenceCloneEnvironment(env,configDir);
    const run=(cwd,args)=>runReadinessCommand('git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-c','core.attributesFile=/dev/null','-c','protocol.allow=never','-c','protocol.https.allow=always',...args],{cwd,env:cloneEnv,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
    const verify=()=>{
      try{
        if(lstatSync(destination).isSymbolicLink()||!lstatSync(destination).isDirectory()||realpathSync(destination)!==destination)throw new ReadinessFailure('configuration');
        if(run(destination,['rev-parse','--show-toplevel'])!==destination)throw new ReadinessFailure('configuration');
        // Git status can execute fsmonitor/clean filters from an existing local config.
        // Disable the monitor and refuse filters/includes before inspecting worktree bytes.
        const keys=run(destination,['config','--local','--includes','--name-only','--list']).split('\n');
        if(keys.some(key=>/^(filter\.|include\.|includeif\.)/i.test(key)))throw new ReadinessFailure('configuration');
        if(run(destination,['config','--includes','--name-only','--list']).split('\n').some(key=>/^remote\.origin\.pushurl$/i.test(key)))throw new ReadinessFailure('configuration');
        if(githubRepository(run(destination,['remote','get-url','origin']))!==trusted||run(destination,['rev-parse','HEAD'])!==source||run(destination,['branch','--show-current'])!=='main'||run(destination,['rev-parse','origin/main'])!==source||run(destination,['status','--porcelain']))throw new ReadinessFailure('configuration');
      }catch{throw new ReadinessFailure('configuration');}
    };
    let present;
    try{lstatSync(destination);present=true;}catch(error){if(error.code!=='ENOENT')throw new ReadinessFailure('configuration');present=false;}
    if(present){verify();return {repository:trusted,commit:source,destination,changed:false};}
    // Exclusive reservation: even an empty directory created by another actor is owner work.
    try{mkdirSync(destination,{mode:0o700});}catch{throw new ReadinessFailure('configuration');}
    // Keep a partial checkout on failure for inspection; never delete a selected workspace.
    run(context.workspace,['clone','--no-checkout','--template=','--single-branch','--branch=main','--','https://github.com/'+trusted+'.git',destination]);
    if(run(destination,['rev-parse','origin/main'])!==source)throw new ReadinessFailure('source');
    run(destination,['checkout','main']);
    verify();
    return {repository:trusted,commit:source,destination,changed:true};
  }finally{rmSync(configDir,{recursive:true});}
}

function reviewedReference(context,env,{allowOwned=false,allowOwnedTarget=false}={}) {
  const current=discoverWorkspace(context.workspace,env);
  const trusted=recipe.operations['deploy-reference'].source;
  const owned=current.repo!==trusted;
  if(!current.repo||context.repo!==current.repo||current.source!==context.source||current.dirty!==false||(owned&&!allowOwned))throw new ReadinessFailure('configuration');
  const run=(cmd,args)=>runReadinessCommand(cmd,args,{cwd:current.workspace,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
  if(run('git',['branch','--show-current'])!=='main'||run('git',['rev-parse','origin/main'])!==current.source||run('gh',['api','repos/'+current.repo+'/commits/main','--hostname','github.com','--jq','.sha'])!==current.source)throw new ReadinessFailure('source');
  if(owned){
    let user,repository;
    try{user=JSON.parse(run('gh',['api','user','--hostname','github.com']));repository=JSON.parse(run('gh',['api','repos/'+current.repo,'--hostname','github.com']));}catch(error){if(error instanceof ReadinessFailure)throw error;throw new ReadinessFailure('response');}
    // Source authority comes from actual providers, never a local ownership receipt.
    if(typeof user?.login!=='string'||!user.login||typeof repository?.full_name!=='string'||typeof repository?.owner?.login!=='string'||typeof repository.private!=='boolean'||typeof repository.default_branch!=='string'||repository.full_name.toLowerCase()!==current.repo.toLowerCase()||repository.owner.login.toLowerCase()!==current.repo.split('/')[0].toLowerCase())throw new ReadinessFailure('response');
    if(current.repo.split('/')[0].toLowerCase()!==user.login.toLowerCase()||repository.private!==true||repository.default_branch!=='main')throw new ReadinessFailure('configuration');
    // Local preparation needs a fresh source read, not write/admin authority.
    // GitHub write readiness remains a separate check required for deployment.
    if(allowOwnedTarget){if(typeof repository.permissions?.push!=='boolean')throw new ReadinessFailure('response');if(!repository.permissions.push)throw new ReadinessFailure('permission');}
    const baseline=run('gh',['api','repos/'+trusted+'/commits/main','--hostname','github.com','--jq','.sha']);
    if(!/^[a-f0-9]{40}$/.test(baseline)||(!allowOwnedTarget&&baseline!==current.source))throw new ReadinessFailure('source');
    current.baseline=baseline;
  }
  return {...current,owned};
}

export function discoverWorkspace(path,env=process.env) {
  const cwd=resolve(path);
  const run=(cmd,args)=>runReadinessCommand(cmd,cmd==='git'?['-c','core.fsmonitor=false',...args]:args,{cwd,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
  let workspace=cwd,repo=null,source=null,dirty=null;
  try{workspace=run('git',['rev-parse','--show-toplevel']);}catch{}
  try{repo=githubRepository(run('git',['remote','get-url','origin']));}catch{}
  try{
    source=run('git',['rev-parse','HEAD']);
    // Only repository-scoped filters can be authored by the inspected checkout.
    // A host's own system/global config (for example git-lfs) is trusted tooling
    // and must not make a clean workspace permanently undiscoverable.
    const keys=run('git',['config','--local','--includes','--name-only','--list']).split('\n');
    // Discovery precedes operation guards. Never execute configured clean filters
    // or monitors just to decide whether this is a supported workspace.
    if(!keys.some(key=>/^filter\./i.test(key)))dirty=!!run('git',['status','--porcelain']);
  }catch{}
  return {workspace,repo,source,dirty};
}

function referenceInputGuard(current,env,{allFiles=false}={}) {
  const gitEnv=current.owned?referenceCloneEnvironment(env,env.HOME):env;
  const git=args=>runReadinessCommand('git',['--no-replace-objects','-c','core.fsmonitor=false',...args],{cwd:current.workspace,env:gitEnv,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
  const verifyInputs=()=>{
    if(current.owned&&git(['config','--local','--includes','--name-only','--list']).split('\n').some(key=>/^(filter\.|include\.|includeif\.)/i.test(key)))throw new ReadinessFailure('configuration');
    if(current.owned&&git(['config','--includes','--name-only','--list']).split('\n').some(key=>/^remote\.origin\.pushurl$/i.test(key)))throw new ReadinessFailure('configuration');
    if(current.owned&&(git(['remote','get-url','--all','origin'])!=='https://github.com/'+current.repo+'.git'||git(['remote','get-url','--push','--all','origin'])!=='https://github.com/'+current.repo+'.git'))throw new ReadinessFailure('configuration');
    if(git(['rev-parse','HEAD'])!==current.source||git(['branch','--show-current'])!=='main'||git(['rev-parse','origin/main'])!==current.source||githubRepository(git(['remote','get-url','origin']))!==current.repo||git(['status','--porcelain']))throw new ReadinessFailure('source');
    const files=current.owned||allFiles?git(['ls-tree','-r','--name-only',current.source]).split('\n'):['package.json','pnpm-lock.yaml'];
    for(const file of files){
      try{
        if(!lstatSync(resolve(current.workspace,file)).isFile()||realpathSync(resolve(current.workspace,file))!==resolve(current.workspace,file))throw new Error();
        if(git(['hash-object','--no-filters','--',file])!==git(['rev-parse',current.source+':'+file]))throw new Error();
      }catch{throw new ReadinessFailure('source');}
    }
  };
  return {git,verifyInputs};
}

async function deploymentConfig(workspace) {
  const require=createRequire(resolve(workspace,'package.json'));
  // Use the selected workspace's installed, tested Wrangler JSONC implementation.
  if(!['4.158.0','4.177.0'].includes(require('wrangler/package.json').version))throw new ReadinessFailure('configuration');
  const {unstable_readConfig}=await import(pathToFileURL(require.resolve('wrangler')).href);
  return unstable_readConfig({config:resolve(workspace,'wrangler.jsonc'),env:''},{hideWarnings:true});
}

export function referenceDeployment(context,compatibilityDate,subdomain) {
  if(!/^[a-f0-9]{32}$/.test(context.account??'')||!/^[a-z][a-z0-9-]{0,62}$/.test(context.worker??'')||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(subdomain??'')||!/^\d{4}-\d{2}-\d{2}$/.test(compatibilityDate??'')||context.target?.origin!=='https://'+context.worker+'.'+subdomain+'.workers.dev')throw new ReadinessFailure('configuration');
  return {name:context.worker,account_id:context.account,main:'src/worker.ts',compatibility_date:compatibilityDate,workers_dev:true,preview_urls:false,assets:{directory:'public',binding:'ASSETS',run_worker_first:true},vars:{PUBLIC_ORIGIN:context.target.origin},limits:{cpu_ms:10}};
}

export async function verifyNewWorkersDevTarget(context,env=process.env,request=fetch) {
  if(!/^[a-f0-9]{32}$/.test(context.account??'')||!/^[a-z][a-z0-9-]{0,62}$/.test(context.worker??''))throw new ReadinessFailure('configuration');
  const token=cloudflareToken(context,env);
  const api=async path=>{
    const body=await readinessJSON('https://api.cloudflare.com/client/v4/accounts/'+context.account+'/workers/'+path,{headers:{Authorization:'Bearer '+token}},request);
    if(body?.success!==true)throw new ReadinessFailure('response');
    return body;
  };
  const subdomain=await api('subdomain');
  if(typeof subdomain.result?.subdomain!=='string'||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(subdomain.result.subdomain))throw new ReadinessFailure('response');
  if(context.target?.origin!=='https://'+context.worker+'.'+subdomain.result.subdomain+'.workers.dev')throw new ReadinessFailure('configuration');
  const scripts=await api('scripts');
  if(!Array.isArray(scripts.result)||scripts.result.some(script=>typeof script?.id!=='string'||!script.id)||(scripts.result_info?.total_pages??1)!==1||(scripts.result_info?.total_count??scripts.result.length)!==scripts.result.length)throw new ReadinessFailure('response');
  if(scripts.result.some(script=>script.id===context.worker))throw new ReadinessFailure('configuration');
  // This read is evidence of current availability, never a reservation/lease.
  return {subdomain:subdomain.result.subdomain,available:true};
}

export function ownedHelloConfiguration(input) {
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||Object.keys(input).some(key=>!['title','intro','theme'].includes(key))||typeof input.title!=='string'||!input.title.trim()||input.title.length>80||typeof input.intro!=='string'||input.intro.length>240||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input.title+input.intro)||!['midnight','daylight'].includes(input.theme))throw new ReadinessFailure('configuration');
  return {title:input.title,intro:input.intro,theme:input.theme};
}

async function ownedSourceProfile(current,context,source,allowConfiguration) {
  const {git}=current;
  const tree=sha=>git(['ls-tree','-r',sha]).split('\n');
  const dataLine=line=>new RegExp('^100644 blob [a-f0-9]{40}\\t'+(allowConfiguration?'(?:wrangler\\.jsonc|config\\.json)':'wrangler\\.jsonc')+'$').test(line);
  const baseline=tree(current.baseline),owned=tree(source),count=allowConfiguration?2:1;
  if(baseline.filter(dataLine).length!==count||owned.filter(dataLine).length!==count||!isDeepStrictEqual(baseline.filter(line=>!dataLine(line)),owned.filter(line=>!dataLine(line))))throw new ReadinessFailure('source');
  let actual,hello;
  try{actual=JSON.parse(git(['show',source+':wrangler.jsonc']));hello=ownedHelloConfiguration(JSON.parse(git(['show',source+':config.json'])));}catch(error){if(error instanceof ReadinessFailure)throw error;throw new ReadinessFailure('configuration');}
  const host=new URL(context.target.origin).hostname;
  if(!host.endsWith('.workers.dev')||host!==context.worker+'.'+host.split('.')[1]+'.workers.dev')throw new ReadinessFailure('configuration');
  const staging=mkdtempSync(resolve(tmpdir(),'composer-owned-profile-'));
  let date;
  try{
    const path=resolve(staging,'wrangler.jsonc');writeFileSync(path,git(['show',current.baseline+':wrangler.jsonc']));
    const require=createRequire(resolve(current.workspace,'package.json'));
    const {unstable_readConfig}=await import(pathToFileURL(require.resolve('wrangler')).href);
    date=unstable_readConfig({config:path,env:''},{hideWarnings:true}).compatibility_date;
  }finally{rmSync(staging,{recursive:true});}
  if(!isDeepStrictEqual(actual,referenceDeployment(context,date,host.split('.')[1])))throw new ReadinessFailure('configuration');
  return {config:actual,hello};
}

async function reviewedOwnedDeployment(context,env,{allowConfiguration=false}={}) {
  if(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_ACCOUNT_ID!==context.account)throw new ReadinessFailure('configuration');
  if(context.target?.repo!==context.repo||!context.account||!context.worker)throw new ReadinessFailure('configuration');
  const current=reviewedReference(context,env,{allowOwned:true,allowOwnedTarget:true});
  if(!current.owned||current.source===current.baseline)throw new ReadinessFailure('configuration');
  const guard=referenceInputGuard(current,env);guard.verifyInputs();installedWrangler(current.workspace);
  const checked={...current,...guard};
  const profile=await ownedSourceProfile(checked,context,current.source,allowConfiguration);
  guard.verifyInputs();return {...checked,...profile};
}

async function readActiveReferenceVersion(context,env,request=fetch) {
  if(!/^[a-f0-9]{32}$/.test(context.account??'')||!/^[a-z][a-z0-9-]{0,62}$/.test(context.worker??''))throw new ReadinessFailure('configuration');
  const token=cloudflareToken(context,env);
  const body=await readinessJSON('https://api.cloudflare.com/client/v4/accounts/'+context.account+'/workers/scripts/'+context.worker+'/deployments?page=1&per_page=1',{headers:{Authorization:'Bearer '+token}},request);
  const active=body.result?.deployments?.[0];
  if(body.success!==true||!Array.isArray(body.result?.deployments)||!active||!Array.isArray(active.versions)||(body.result_info?.page??1)!==1)throw new ReadinessFailure('response');
  const current=active.versions[0];
  if(active.versions.length!==1||!isWorkerVersion(current?.version_id)||current.percentage!==100)throw new ReadinessFailure('source');
  return current.version_id;
}

export async function verifyOwnedDeploymentVersion(context,version,env=process.env,request=fetch) {
  if(!isWorkerVersion(version))throw new ReadinessFailure('configuration');
  if(await readActiveReferenceVersion(context,env,request)!==version)throw new ReadinessFailure('source');
  return {version};
}

async function readReferenceBuild(context,env) {
  await verifyReferenceRouting(context,env);
  return readinessJSON(context.target.origin+'/build.json',{headers:{'User-Agent':'Mozilla/5.0 (AppComposer verification)'}});
}

function requireOwnedIdentity(identity,source,hello) {
  if(identity.app!=='hello'||identity.commit!==source||identity.title!==hello.title||identity.contract!==1||identity.dataVersion!==1)throw new ReadinessFailure('source');
}

async function ownedLiveIdentity(context,source,hello,env) {
  requireOwnedIdentity(await readReferenceBuild(context,env),source,hello);
}

// The maintained Hello template renders these two fields as escaped text.
const escapeHelloText=value=>value.replace(/[&<>"']/g, character=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);

const helloVoidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);

function helloMainContent(html) {
  const markup=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  // This is the maintained template's shell. Refuse elements that can put
  // apparent markup in inert or raw text before matching its direct body child.
  if(/<(?:template|noscript|textarea|xmp|iframe|noembed|noframes|plaintext|title)\b/i.test(
    markup.replace(/<title>[^<]*<\/title>/i,'')))return null;
  const parents=[];
  for(const match of markup.matchAll(/<(\/?)([a-z][\w:-]*)(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
    const [tag,closing,name]=match;
    const lower=name.toLowerCase();
    if(!closing&&lower==='main'){
      if(tag!=='<main id="main">'||parents.length!==2||parents[0]!=='html'||parents[1]!=='body')return null;
      const content=markup.slice(match.index+tag.length);
      const opening=/^\s*<section class="hello">\s*<div>\s*/.exec(content);
      return opening ? content.slice(opening[0].length) : null;
    }
    if(!closing&&(lower==='html'||lower==='body')&&/\b(?:hidden|inert)\b/i.test(tag))return null;
    if(closing){if(parents.pop()!==lower)return null;}
    else if(!helloVoidTags.has(lower)&&!tag.endsWith('/>'))parents.push(lower);
  }
  return null;
}

export async function verifyHelloPage(context, hello, request=fetch) {
  let response;
  try {
    response=await request(context.target.origin+'/',{
      redirect:'manual',signal:AbortSignal.timeout(8000),
      headers:{Accept:'text/html','User-Agent':'Mozilla/5.0 (AppComposer verification)'},
    });
  } catch { throw new ReadinessHomepageFailure('unavailable'); }
  if(response.status!==200||!/^text\/html(?:;|$)/i.test(response.headers.get('content-type')??'')||!response.body){
    await response.body?.cancel().catch(()=>{});
    throw new ReadinessHomepageFailure(response.status===429||response.status>=500?'unavailable':'response');
  }
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let html='', size=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>128*1024)throw new ReadinessHomepageFailure('response');
      html+=decoder.decode(value,{stream:true});
    }
    html+=decoder.decode();
  } catch(error){
    await reader.cancel().catch(()=>{});
    if(error instanceof ReadinessHomepageFailure)throw error;
    throw new ReadinessHomepageFailure('unavailable');
  }
  const main=helloMainContent(html);
  const heading='<h1>'+escapeHelloText(hello.title)+'</h1>';
  const intro='<p class="lede">'+escapeHelloText(hello.intro)+'</p>';
  if(!main?.startsWith(heading)||!main.slice(heading.length).trimStart().startsWith(intro))
    throw new ReadinessHomepageFailure('source');
}

function committedHelloConfiguration(context,env,source) {
  const config=runReadinessCommand('git',['--no-replace-objects','cat-file','blob',source+':config.json'],{
    cwd:context.workspace,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']
  });
  return ownedHelloConfiguration(JSON.parse(config));
}

async function confirmReportedReference(context,env,upload) {
  if(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_ACCOUNT_ID!==context.account)throw new ReadinessFailure('configuration');
  const release=referenceReleaseDetails(context,upload);
  if(!release||upload.state!=='performed')throw new ReadinessFailure('source');
  const hello=committedHelloConfiguration(context,env,release.commit);
  const cloudEnv={...env,CLOUDFLARE_API_TOKEN:cloudflareToken(context,env)};
  await verifyOwnedDeploymentVersion(context,release.version,cloudEnv);
  await ownedLiveIdentity(context,release.commit,hello,cloudEnv);
  await verifyHelloPage(context,hello);
  await verifyOwnedDeploymentVersion(context,release.version,cloudEnv);
}

async function observeUnacknowledgedReference(context,env,attempt,previousRelease) {
  if(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_ACCOUNT_ID!==context.account)throw new ReadinessFailure('configuration');
  if(!referenceUploadStarted(context,attempt))throw new ReadinessFailure('source');
  const cloudEnv={...env,CLOUDFLARE_API_TOKEN:cloudflareToken(context,env)};
  const version=await readActiveReferenceVersion(context,cloudEnv);
  const build=await readReferenceBuild(context,cloudEnv);
  const source=build.commit;
  const previous=referenceReleaseDetails(context,previousRelease);
  if(source!==attempt.evidence.commit&&(!previous||source!==previous.commit||version!==previous.version))
    throw new ReadinessFailure('source');
  const hello=committedHelloConfiguration(context,env,source);
  requireOwnedIdentity(build,source,hello);
  await verifyHelloPage(context,hello);
  // Check the same version on both sides of the HTTPS/routing observation.
  await verifyOwnedDeploymentVersion(context,version,cloudEnv);
  return {source,version};
}

function validateOwnedPrevious(previous) {
  if(!previous||typeof previous!=='object'||Array.isArray(previous)||Object.keys(previous).length!==2||!/^[a-f0-9]{40}$/.test(previous.source??'')||!/^[a-f0-9-]{36}$/.test(previous.version??''))throw new ReadinessFailure('configuration');
}

async function verifyOwnedPrevious(current,context,previous,env,cloudEnv=env) {
  validateOwnedPrevious(previous);
  try{current.git(['merge-base','--is-ancestor',previous.source,current.source]);}catch{throw new ReadinessFailure('source');}
  if(runReadinessCommand('gh',['api','repos/'+current.repo+'/commits/'+previous.source,'--hostname','github.com','--jq','.sha'],{cwd:current.workspace,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']})!==previous.source)throw new ReadinessFailure('source');
  const profile=await ownedSourceProfile(current,context,previous.source,true);
  await verifyOwnedDeploymentVersion(context,previous.version,cloudEnv);
  await ownedLiveIdentity(context,previous.source,profile.hello,cloudEnv);
  // HTTPS/routing IO can outlast an activation. Recheck active version last.
  await verifyOwnedDeploymentVersion(context,previous.version,cloudEnv);
  current.verifyInputs();
}

export async function verifyReferenceConfig(context) {
  const config=await deploymentConfig(context.workspace);
  if(config.name!==context.worker||config.account_id!==context.account||config.vars?.PUBLIC_ORIGIN!==context.target?.origin)throw new ReadinessFailure('configuration');
  return config;
}

async function deployReviewedReference(context,env,{previous=null,maintained=false,recordUploadStart,recordUpload}={}) {
    let current;
    if(maintained){
      if(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_ACCOUNT_ID!==context.account)throw new ReadinessFailure('configuration');
      const reviewed=reviewedReference(context,env);
      if(context.target?.repo!==reviewed.repo)throw new ReadinessFailure('configuration');
      const guard=referenceInputGuard(reviewed,env,{allFiles:true});guard.verifyInputs();
      current={...reviewed,...guard,hello:ownedHelloConfiguration(JSON.parse(guard.git(['show',reviewed.source+':config.json'])))};
      await verifyReferenceConfig(context);
    }else current=await reviewedOwnedDeployment(context,env,{allowConfiguration:previous!==null});
    // Freeze one selected credential for this operation. Source/GitHub checks
    // keep their original environment; tests/build get an isolated empty HOME.
    // Provider denial/expiry never selects another identity or retries an upload.
    const cloudEnv={...env,CLOUDFLARE_API_TOKEN:cloudflareToken(context,env)};
    // Initial creation needs an unused name. Updates instead require explicit
    // previous source/version binding; receipts grant neither operation.
    if(maintained)await verifyReferenceRouting(context,cloudEnv);else if(previous)await verifyOwnedPrevious(current,context,previous,env,cloudEnv);else await verifyNewWorkersDevTarget(context,cloudEnv);
    const staging=realpathSync(mkdtempSync(resolve(tmpdir(),'composer-owned-release-')));
    try{
      const files=current.git(['ls-tree','-r','--name-only',current.source]).split('\n');
      const verifySnapshot=()=>{
        for(const file of files){
          const path=resolve(staging,file);
          if(!lstatSync(path).isFile()||realpathSync(path)!==path||current.git(['hash-object','--no-filters','--',path])!==current.git(['rev-parse',current.source+':'+file]))throw new ReadinessFailure('source');
        }
      };
      for(const file of files){const path=resolve(staging,file);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,readFileSync(resolve(current.workspace,file)),{flag:'wx'});}
      verifySnapshot();current.verifyInputs();
      if(maintained){
        // Reuse the independent reference's verified target contract. No shell,
        // ignored dotenv, pnpm config or lifecycle hooks execute its release.
        const {expectedTarget,verifyTarget}=await import(pathToFileURL(resolve(staging,'release-target.mjs')).href);
        verifyTarget(await verifyReferenceConfig(context),expectedTarget(referenceReleaseEnvironment(context,env)),current.git(['remote','get-url','origin']));
        current.verifyInputs();verifySnapshot();
      }
      // Dependencies remain pinned to the selected workspace. Ignored owner
      // .env/.npmrc/hooks never reach the source snapshot or its build settings.
      symlinkSync(resolve(current.workspace,'node_modules'),resolve(staging,'node_modules'),'dir');
      const configDir=resolve(staging,'.private-config');mkdirSync(configDir);
      const temporaryDir=resolve(staging,'.private-tmp');mkdirSync(temporaryDir);
      const testEnv=referenceInstallEnvironment({...env,HOME:configDir,TMPDIR:temporaryDir},configDir);
      // New maintained references commit checked TypeScript and its browser
      // distributions together. Execute only their exact tracked check script
      // from this frozen snapshot, without service secrets or package hooks.
      // Older reviewed fixtures/references without the script keep their
      // existing test/build path; an ignored owner script is never selected.
      if(files.includes('scripts/build-source.mjs')){
        runReadinessCommand(process.execPath,['scripts/build-source.mjs','--check'],{cwd:staging,env:testEnv,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
        verifySnapshot();current.verifyInputs();
      }
      const tests=files.filter(file=>/^tests\/[^/]+\.test\.mjs$/.test(file));
      if(!tests.length)throw new ReadinessFailure('configuration');
      runReadinessCommand(process.execPath,['--test',...tests],{cwd:staging,env:testEnv,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
      const args=['deploy','--config','wrangler.jsonc','--env=','--define','BUILD_SHA:'+JSON.stringify(current.source)];
      runWorkspaceWrangler(current.workspace,[...args,'--dry-run','--outdir','.private/build'],testEnv,{cwd:staging,timeout:60000});
      // Rebind actual GitHub main, owner and all source bytes after tests/build.
      const after=maintained?reviewedReference(context,env):await reviewedOwnedDeployment(context,env,{allowConfiguration:previous!==null});
      if(after.source!==current.source||after.baseline!==current.baseline)throw new ReadinessFailure('source');
      verifySnapshot();
      await localChecks(context,env).find(check=>check.id==='cloudflare').verify();
      if(maintained)await verifyReferenceRouting(context,cloudEnv);else if(previous)await verifyOwnedPrevious(current,context,previous,env,cloudEnv);else await verifyNewWorkersDevTarget(context,cloudEnv);
      current.verifyInputs();verifySnapshot();
      const releaseEnv={...testEnv,CLOUDFLARE_API_TOKEN:cloudEnv.CLOUDFLARE_API_TOKEN,CLOUDFLARE_ACCOUNT_ID:context.account};
      if(recordUploadStart){
        await recordUploadStart();
        current.verifyInputs();verifySnapshot();
      }
      const output=runWorkspaceWrangler(current.workspace,args,releaseEnv,{cwd:staging,timeout:180000});
      const version=/Current Version ID: ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(?=\s|$)/.exec(output)?.[1];
      if(!version)throw new ReadinessFailure('response');
      const upload={repository:current.repo,commit:current.source,baseline:current.baseline,account:context.account,worker:context.worker,url:context.target.origin,version,created:!maintained&&previous===null,updated:maintained||previous!==null};
      await recordUpload?.(upload);
      current.verifyInputs();
      let verified=false;
      let finalFailure;
      for(let attempt=0;attempt<12;attempt++){
        try{
          if(!maintained)await verifyOwnedDeploymentVersion(context,version,cloudEnv);
          await ownedLiveIdentity(context,current.source,current.hello,cloudEnv);
          await verifyHelloPage(context,current.hello);
          if(!maintained)await verifyOwnedDeploymentVersion(context,version,cloudEnv);
          verified=true;
          break;
        }catch(error){finalFailure=error;}
        if(attempt<11)await new Promise(resolve=>setTimeout(resolve,1500));
      }
      if(!verified)throw finalFailure instanceof ReadinessHomepageFailure ? finalFailure : new ReadinessFailure('response');
      return upload;
    }finally{rmSync(staging,{recursive:true});}

}

export function createLocalAdapter(context,env=process.env) {
  env={...env};
  return {checks:localChecks(context,env),prepareSiteSkills:(availableSkills,{skillPurpose='emdash-site'}={})=>prepareSiteSkills({workspace:context.workspace,availableSkills,purpose:skillPurpose},env),installWorkspaceTools:async()=>{const result=await prepareWorkspaceTools(context.workspace,env);if(result.scope==='workspace')env.PATH=workspaceToolEnvironment(context.workspace,env).PATH;return result;},cloneReference:destination=>cloneReference(context,env,destination),ownReference:(repository,options)=>prepareOwnedReference(context,env,repository,options),installReferenceTools:async()=>{
    const current=reviewedReference(context,env,{allowOwned:true});
    // Git status can hide assume-unchanged/skip-worktree edits. Package execution
    // must use the actual committed dependency inputs, including cached repeats.
    const {git,verifyInputs}=referenceInputGuard(current,env);
    verifyInputs();
    if(process.platform!=='darwin'||process.arch!=='arm64'||!isSupportedNode())throw new ReadinessFailure('configuration');
    const pnpm=runReadinessCommand('pnpm',['--version'],{cwd:current.workspace,env,encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
    if(!['12.8.1','12.9.1','12.31.0'].includes(pnpm))throw new ReadinessFailure('configuration');
    const sourceCompiler=git(['ls-tree','-r','--name-only',current.source]).split('\n').includes('scripts/build-source.mjs');
    const verifyTools=()=>{
      if(sourceCompiler){
        try{
          const expected=JSON.parse(readFileSync(resolve(current.workspace,'package.json'),'utf8')).devDependencies?.typescript;
          const compiler=JSON.parse(readFileSync(resolve(current.workspace,'node_modules/typescript/package.json'),'utf8'));
          const modules=realpathSync(resolve(current.workspace,'node_modules'));
          const entry=realpathSync(resolve(current.workspace,'node_modules/typescript/lib/typescript.js'));
          const location=relative(modules,entry);
          if(!/^\d+\.\d+\.\d+$/.test(expected??'')||compiler.name!=='typescript'||compiler.version!==expected||location.startsWith('..')||isAbsolute(location)||!lstatSync(entry).isFile())throw new Error();
        }catch{throw new ReadinessFailure('configuration');}
      }
      const version=installedWrangler(current.workspace);
      const output=runWorkspaceWrangler(current.workspace,['--version'],env);
      if(!output.split('\n').includes(version))throw new ReadinessFailure('response');
      return version;
    };
    // Detect first. An already verified local installation needs no package write.
    try{const wrangler=verifyTools();verifyInputs();return {wrangler,pnpm,changed:false};}catch(error){if(!(error instanceof ReadinessFailure)||error.code==='source')throw error;}
    verifyInputs();
    // An incomplete/unrelated installation is owner work. Do not replace it.
    if(current.owned){try{lstatSync(resolve(current.workspace,'node_modules'));throw new ReadinessFailure('configuration');}catch(error){if(error.code!=='ENOENT')throw error;}}
    // No project/dependency lifecycle scripts or pnpm hooks; preserve the committed lock.
    const configDir=mkdtempSync(resolve(tmpdir(),'composer-install-config-'));
    try{
      const installation=current.owned?resolve(configDir,'project'):current.workspace;
      if(current.owned){
        mkdirSync(installation);
        // Only committed reviewed dependency inputs reach pnpm. Ignored .npmrc,
        // workspace hooks and other owner files cannot affect this installation.
        for(const file of ['package.json','pnpm-lock.yaml','pnpm-workspace.yaml']){
          const copied=resolve(installation,file);writeFileSync(copied,readFileSync(resolve(current.workspace,file)));
          if(git(['hash-object','--no-filters','--',copied])!==git(['rev-parse',current.source+':'+file]))throw new ReadinessFailure('source');
        }
        verifyInputs();
      }
      runReadinessCommand('pnpm',referenceInstallArgs,{cwd:installation,env:referenceInstallEnvironment(env,configDir),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
      if(current.owned){
        verifyInputs();
        // Reserve exclusively, retain partial adoption on failure and preserve
        // relative package symlinks. No existing directory is removed/replaced.
        mkdirSync(resolve(current.workspace,'node_modules'),{mode:0o700});
        copyReservedDirectory(resolve(installation,'node_modules'),resolve(current.workspace,'node_modules'),{verbatimSymlinks:true,identity:lstatSync(resolve(current.workspace,'node_modules'))});
      }
    }finally{rmSync(configDir,{recursive:true});}
    const after=discoverWorkspace(current.workspace,env);
    if(after.source!==current.source||after.dirty!==false)throw new ReadinessFailure('source');
    verifyInputs();
    return {wrangler:verifyTools(),pnpm,changed:true};
  },prepareReferenceTarget:async()=>{
    if(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_ACCOUNT_ID!==context.account)throw new ReadinessFailure('configuration');
    if(!context.target||context.target.repo!==context.repo||!context.account||!context.worker||!new URL(context.target.origin).hostname.endsWith('.workers.dev'))throw new ReadinessFailure('configuration');
    const current=reviewedReference(context,env,{allowOwned:true});
    if(!current.owned)throw new ReadinessFailure('configuration');
    const {git,verifyInputs}=referenceInputGuard(current,env);verifyInputs();
    await localChecks(context,env).find(check=>check.id==='cloudflare').verify();
    const cloudEnv={...env,CLOUDFLARE_API_TOKEN:cloudflareToken(context,env)};
    const path=resolve(current.workspace,'wrangler.jsonc');
    const original=readFileSync(path),originalStat=lstatSync(path);
    if(originalStat.nlink!==1)throw new ReadinessFailure('configuration');
    const staging=mkdtempSync(resolve(tmpdir(),'composer-target-config-'));
    let config;
    try{
      const snapshot=resolve(staging,'wrangler.jsonc');writeFileSync(snapshot,original);
      if(git(['hash-object','--no-filters','--',snapshot])!==git(['rev-parse',current.source+':wrangler.jsonc']))throw new ReadinessFailure('source');
      const require=createRequire(resolve(current.workspace,'package.json'));
      const {unstable_readConfig}=await import(pathToFileURL(require.resolve('wrangler')).href);
      config=unstable_readConfig({config:snapshot,env:''},{hideWarnings:true});
    }finally{rmSync(staging,{recursive:true});}
    const selected=await verifyNewWorkersDevTarget(context,cloudEnv);
    const proposed=referenceDeployment(context,config.compatibility_date,selected.subdomain);
    // Recheck source, local bytes and live name availability after provider IO.
    reviewedReference(context,env,{allowOwned:true});verifyInputs();
    await verifyNewWorkersDevTarget(context,cloudEnv);
    verifyInputs();
    if(!readFileSync(path).equals(original))throw new ReadinessFailure('source');
    // Bind the write to the checked regular file; a substituted symlink cannot
    // redirect it into another owner file during the final write window.
    let file;
    try{
      file=openSync(path,constants.O_WRONLY|constants.O_NOFOLLOW);
      const opened=fstatSync(file),present=lstatSync(path);
      if(!opened.isFile()||opened.nlink!==1||present.isSymbolicLink()||opened.ino!==originalStat.ino||opened.dev!==originalStat.dev||present.ino!==opened.ino||present.dev!==opened.dev)throw new ReadinessFailure('source');
      ftruncateSync(file,0);writeFileSync(file,JSON.stringify(proposed,null,2)+'\n');
    }catch(error){if(error instanceof ReadinessFailure)throw error;throw new ReadinessFailure('source');}finally{if(file!==undefined)closeSync(file);}
    return {repository:current.repo,commit:current.source,account:context.account,worker:context.worker,url:context.target.origin,changed:true,deployed:false};
  },configureOwnedReference:async configuration=>{
    const proposed=ownedHelloConfiguration(configuration);
    const current=await reviewedOwnedDeployment(context,env,{allowConfiguration:true});
    await ownedLiveIdentity(context,current.source,current.hello,env);
    const path=resolve(current.workspace,'config.json'),original=readFileSync(path),stat=lstatSync(path);
    if(stat.nlink!==1)throw new ReadinessFailure('configuration');
    if(isDeepStrictEqual(proposed,current.hello)){current.verifyInputs();return {changed:false,deployed:false};}
    // Rebind actual ownership/source and bytes after HTTPS/provider IO.
    const after=await reviewedOwnedDeployment(context,env,{allowConfiguration:true});
    if(after.source!==current.source||after.baseline!==current.baseline)throw new ReadinessFailure('source');
    await ownedLiveIdentity(context,current.source,current.hello,env);current.verifyInputs();
    if(!readFileSync(path).equals(original))throw new ReadinessFailure('source');
    let file;
    try{
      file=openSync(path,constants.O_WRONLY|constants.O_NOFOLLOW);
      const opened=fstatSync(file),present=lstatSync(path);
      if(!opened.isFile()||opened.nlink!==1||present.isSymbolicLink()||opened.ino!==stat.ino||opened.dev!==stat.dev||present.ino!==opened.ino||present.dev!==opened.dev)throw new ReadinessFailure('source');
      ftruncateSync(file,0);writeFileSync(file,JSON.stringify(proposed,null,2)+'\n');
    }catch(error){if(error instanceof ReadinessFailure)throw error;throw new ReadinessFailure('source');}finally{if(file!==undefined)closeSync(file);}
    return {changed:true,deployed:false,source:current.source};
  },
  deployOwnedReference:(_unused,lifecycle={})=>deployReviewedReference(context,env,{
    recordUploadStart:lifecycle.recordUploadStart,recordUpload:lifecycle.recordUpload,
  }),
  updateOwnedReference:(previous,lifecycle={})=>{
    validateOwnedPrevious(previous);
    return deployReviewedReference(context,env,{
      previous,recordUploadStart:lifecycle.recordUploadStart,recordUpload:lifecycle.recordUpload,
    });
  },
  deployReference:(_unused,lifecycle={})=>deployReviewedReference(context,env,{
    maintained:true,recordUploadStart:lifecycle.recordUploadStart,recordUpload:lifecycle.recordUpload,
  }),
  confirmReportedReference:upload=>confirmReportedReference(context,env,upload),
  observeUnacknowledgedReference:(attempt,previous)=>observeUnacknowledgedReference(context,env,attempt,previous)
  };
}

export class ReadinessWorkspaceLockError extends Error {
  constructor() {
    super('Another readiness run owns this workspace. If it was interrupted, verify the process recorded in .private/readiness.lock has stopped before removing the lock and rerunning the check.');
  }
}

export class ReadinessCancellationScopeError extends Error {
  constructor() {
    super('This workspace holds a private release receipt for another target. Select the original target before cancelling its saved setup intent.');
  }
}

export async function runLocalReadiness(options,env=process.env) {
  if(options.operation==='prepare-site-skills'){validateSkillPurpose(options.skillPurpose??'emdash-site');validateSkillInventory(options.availableSkills);}else if(options.skillPurpose!=null)throw new ReadinessFailure('configuration');
  const context={...discoverWorkspace(options.workspace,env),target:options.target??null,account:options.account??null,worker:options.worker??null};
  if(['prepare-site-skills','install-workspace-tools','install-reference-tools'].includes(options.operation)&&realpathSync(options.workspace)!==realpathSync(context.workspace))throw new ReadinessFailure('configuration');
  if(options.useWorkspaceTools!==undefined&&typeof options.useWorkspaceTools!=='boolean')throw new ReadinessFailure('configuration');
  if(options.toolsWorkspace!==undefined&&(typeof options.toolsWorkspace!=='string'||!isAbsolute(options.toolsWorkspace)||options.toolsWorkspace.includes('\0')||options.useWorkspaceTools))throw new ReadinessFailure('configuration');
  if(options.toolsWorkspace||options.useWorkspaceTools)env=workspaceToolEnvironment(options.toolsWorkspace??context.workspace,env);
  const storage=resolve(realpathSync(context.workspace),'.private');mkdirSync(storage,{recursive:true,mode:0o700});
  const directory=lstatSync(storage);
  if(!directory.isDirectory()||directory.isSymbolicLink())throw new ReadinessFailure('configuration');
  const receipt=resolve(storage,'readiness.json'),lock=resolve(storage,'readiness.lock');
  const sameDirectory=()=>{const current=lstatSync(storage);if(!current.isDirectory()||current.isSymbolicLink()||current.ino!==directory.ino||current.dev!==directory.dev)throw new ReadinessFailure('source');};
  const receiptBytes=()=>{
    sameDirectory();
    try{const file=lstatSync(receipt);if(!file.isFile()||file.isSymbolicLink()||file.nlink!==1||file.size>131072)throw new ReadinessFailure('source');return readFileSync(receipt);}
    catch(error){if(error.code==='ENOENT')return null;throw error;}
  };
  let fd,ownedLock;
  try{fd=openSync(lock,'wx',0o600);}
  catch(error){if(error.code==='EEXIST')throw new ReadinessWorkspaceLockError();throw error;}
  const pid=String(process.pid);
  try{
    ownedLock=fstatSync(fd);
    writeFileSync(fd,pid);closeSync(fd);fd=null;
    let last=receiptBytes(),previous=null;
    if(last!==null){
      try{previous=JSON.parse(last.toString('utf8'));}catch{throw new ReadinessFailure('configuration');}
      // Recognising our receipt permits replacement, not reuse of check authority.
      const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
      if(!object(previous)||previous.version!==2||previous.recipe!==recipe.id||!object(previous.context)||!object(previous.checks)||!['verifying','verified','action_required','failed','cancelled'].includes(previous.state))throw new ReadinessFailure('configuration');
    }
    const unchanged=()=>{const current=receiptBytes();if(last===null?current!==null:current===null||!current.equals(last))throw new ReadinessFailure('source');};
    const session=createReadinessSession(context,previous);
    // A diagnostic for a different or omitted target can still run, but it
    // must not erase a reported upload or historical receipt in this folder.
    const anotherTarget=previous&&!sameReadinessTarget(session.context,previous.context);
    const anotherTargetHasAttempt=anotherTarget&&previous.state!=='cancelled'&&
      referenceUploadStarted(previous.context,previous.unacknowledgedUpload);
    const anotherTargetHasRelease=anotherTarget&&(anotherTargetHasAttempt||
      [previous.pendingRelease,previous.verifiedRelease,previous.operation]
        .some(release=>referenceReleaseDetails(previous.context,release)));
    if(anotherTargetHasAttempt&&options.operation!=null)
      throw new ReadinessSavedReleaseError('This workspace has an upload without a saved Worker version for another target. Select the original target to inspect it before starting another operation.');
    if(anotherTarget&&previous.state!=='cancelled'&&options.operation!=null&&
        referenceReleaseDetails(previous.context,previous.pendingRelease))
      throw new ReadinessSavedReleaseError('Another target has an upload awaiting verification in this workspace. Select the original target and run its read-only check before starting another operation.');
    if(options.cancel===true&&anotherTargetHasRelease)throw new ReadinessCancellationScopeError();
    const preserveReceipt=options.operation==null&&anotherTargetHasRelease;
    if(preserveReceipt)session.privateReleaseReceiptPreserved=true;
    const ownsLock=()=>{sameDirectory();const current=lstatSync(lock);if(!current.isFile()||current.isSymbolicLink()||current.nlink!==1||current.ino!==ownedLock.ino||current.dev!==ownedLock.dev||readFileSync(lock,'utf8')!==pid)throw new ReadinessFailure('source');};
    const save=state=>{
      ownsLock();unchanged();
      const bytes=Buffer.from(JSON.stringify(state,null,2));
      const temporary=mkdtempSync(resolve(storage,'.receipt-')),file=resolve(temporary,'state.json');
      // A fresh exclusive file cannot follow the old predictable .tmp link.
      // On failure, retain prepared bytes for inspection rather than delete work.
      writeFileSync(file,bytes,{flag:'wx',mode:0o600});
      ownsLock();unchanged();renameSync(file,receipt);last=bytes;
      try{rmdirSync(temporary);}catch{}
    };
    return await runReadinessSession(session,createLocalAdapter(context,env),preserveReceipt?undefined:save,{cancel:options.cancel===true,operation:options.operation??null,destination:options.destination??null,repository:options.repository??null,resumeOwnership:options.resumeOwnership??false,configuration:options.configuration??null,previousDeployment:options.previousDeployment??null,useSavedRelease:options.useSavedRelease??false,resolveInterruptedUpload:options.resolveInterruptedUpload??false,availableSkills:options.availableSkills??null,skillPurpose:options.skillPurpose??null});
  }finally{
    if(fd!==null&&fd!==undefined)closeSync(fd);
    // Release only the lock this run created. Replaced/edited owner files stay intact.
    try{sameDirectory();const current=lstatSync(lock);if(current.isFile()&&!current.isSymbolicLink()&&current.nlink===1&&current.ino===ownedLock.ino&&current.dev===ownedLock.dev&&readFileSync(lock,'utf8')===pid)unlinkSync(lock);}catch{}
  }
}
