#!/usr/bin/env node
import {readFileSync,writeFileSync,openSync,closeSync,readSync,fstatSync,constants} from 'node:fs';
import {resolve} from 'node:path';
import {inspectPlatformReport,platformReportLimit} from './platform.mjs';
import {discoverWorkspace,referenceTarget,runLocalReadiness,readinessReport,progressWorkspace,diagnoseDomain,inspectDomainReport,inspectProject,createReadinessSession,runReadinessSession,ReadinessFailure} from './index.mjs';
import {localChecks} from './local-checks.mjs';
import {ReadinessCancellationScopeError,ReadinessWorkspaceLockError} from './local.mjs';
import {checkModelAccess} from './provider.mjs';
import {inspectCatalogue,catalogueLimit} from './inspect.mjs';
import {canResolveReferenceUpload,referenceReleaseDetails} from './state.mjs';
import {ReadinessSavedReleaseError} from './engine.mjs';

class CommandUsageError extends Error {}

const args=process.argv.slice(2);
if (args[0] === '--help' && args.length <= 2) {
 const topics = new Map([
  ['inspect', `Inspect without setup
  get-ready --inspect-project ABSOLUTE_PATH [--purpose auto|emdash-site|emdash-plugin] [--diagrams]
  get-ready --inspect-agent opencode|codex [--report] [--workspace ABSOLUTE_PATH]
  get-ready --inspect-domain DOMAIN --account ID [--workspace ABSOLUTE_PATH]

Project inspection reads selected metadata. Agent checks run in the selected
session, in memory. A CLI on PATH alone is insufficient. For a domain check,
the optional workspace reuses its pinned Wrangler sign-in. These checks do
not open a readiness receipt.`],
  ['reports', `Read reports or check a model
  get-ready --inspect-catalogue SUMMARY
  get-ready --inspect-platform REPORT
  get-ready --check-model openai|anthropic|fal|huggingface MODEL

The first two commands read local files offline. A platform observation
cannot establish current access. Model checks use the provider environment
variable for metadata, fal pricing or Hugging Face file access. They do
not run inference or test billing. Keep credentials out of arguments.`],
  ['setup', `Prepare project guidance
  get-ready --workspace ABSOLUTE_PATH --prepare-site-skills --available-skills none|ID,ID

Inspect the agent catalogue first. This writes missing reviewed skills and
preserves existing copies. The default is emdash-site. For a supported
EmDash plugin project, add --skill-purpose emdash-plugin.

The local setup adapter supports active Codex on Apple Silicon macOS with
Node 22.23.5+, 24.22.3+ or 26.13.1+. Sign in through the existing tools.`],
  ['recover', `Check the selected target before retrying
  --account ID --reference-worker NAME --reference-url HTTPS_ORIGIN
  --reference-repo OWNER/REPO

Supply all four target flags and --workspace ABSOLUTE_PATH.
  --resolve-interrupted-upload
    Check the attempted release and save a private baseline only when it
    is serving. This performs no upload.
  --update-owned-reference --use-saved-release
    Request an update using the last verified receipt. Without the saved
    receipt option, supply --previous-source and --previous-version.
    The active release is checked before upload.
  --cancel
    Cancel the selected target’s saved intent. Infrastructure stays in place.`],
 ]);
 const overview = `Get Ready — the shared App Composer environment engine

Inspect a project without changing it
  get-ready --inspect-project ABSOLUTE_PATH

Check a workspace and keep private progress there
  get-ready --workspace ABSOLUTE_PATH [--report]
  Add --report for redacted JSON. Setup requires a separate operation.

More help
  get-ready --help inspect    Project, agent and domain checks
  get-ready --help reports    Offline reports and model checks
  get-ready --help setup      Tools and project guidance
  get-ready --help recover    Interrupted uploads, updates and cancellation

See the bundled README or https://composer.loftwah.com/docs/how-it-works#standalone-get-ready.`;
 const topic = args[1];
 if (topic === undefined) console.log(overview);
 else if (topics.has(topic)) console.log(topics.get(topic));
 else {
  process.stderr.write("Choose inspect, reports, setup or recover. Run get-ready --help for examples.\n");
  process.exitCode = 1;
 }
 process.exit(process.exitCode ?? 0);
}
// A downloaded observation is data, never a session or an execution receipt.
const catalogue=args.includes('--inspect-catalogue');
if(args.includes('--check-model')){
 try{
  if(args.length!==3||args[0]!=='--check-model')throw Error();
  const result=await checkModelAccess(args[1],args[2]);
  console.log(JSON.stringify(result,null,2));
  if(result.state!=='verified')process.exitCode=1;
 }catch{
  process.stderr.write('Choose one provider and public model ID. Never pass credentials as arguments.\n');
  process.exitCode=1;
 }
}else if(catalogue||args.includes('--inspect-platform')){
 const limit=catalogue?catalogueLimit:platformReportLimit;
 let fd;
 try{
  if(args.length!==2||args[0]!== (catalogue?'--inspect-catalogue':'--inspect-platform')||!args[1]||args[1].startsWith('--'))throw Error();
  fd=openSync(resolve(args[1]),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const before=fstatSync(fd);
  if(!before.isFile()||before.nlink!==1||before.size>limit)throw Error();
  const bytes=Buffer.alloc(limit+1);let used=0,read;
  do{read=readSync(fd,bytes,used,bytes.length-used,null);used+=read;}while(read&&used<bytes.length);
  const after=fstatSync(fd);
  if(used>limit||used!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error();
  if(catalogue)console.log(inspectCatalogue(bytes.subarray(0,used).toString('utf8')));
  else {
  const result=inspectPlatformReport(bytes.subarray(0,used).toString('utf8'));
  console.log(JSON.stringify({...result,mode:'offline-observation',liveAccessChecked:false},null,2));
  }
 }catch{process.stderr.write(catalogue?'Choose a models.dev summary.json up to 512 KB. No account check ran.\n':'Platform observation could not be read. Choose one bounded private report; no session, setup, resource or readiness receipt was changed.\n');process.exitCode=1;}
 finally{if(fd!==undefined)closeSync(fd);}
}else
// Project inspection reads fixed metadata only and never opens a readiness receipt.
if(args.includes('--inspect-project')){
 try{
  const flags=new Map();for(let i=0;i<args.length;i++){const key=args[i];if(!['--inspect-project','--purpose','--diagrams'].includes(key)||flags.has(key))throw Error();if(key==='--diagrams'){flags.set(key,true);continue;}if(!args[i+1]||args[i+1].startsWith('--'))throw Error();flags.set(key,args[++i]);}
  console.log(JSON.stringify(inspectProject({workspace:flags.get('--inspect-project'),purpose:flags.get('--purpose')??'auto',diagrams:flags.has('--diagrams')}),null,2));
 }catch{process.stderr.write('Project inspection did not finish. Choose one existing project and supported purpose; no files, skills or permissions were changed.\n');process.exitCode=1;}
}else
// This diagnostic mode never opens or changes a readiness receipt.
if(args.includes('--inspect-domain')){
 const selected=new Map();
 try{
  for(let i=0;i<args.length;i++){const key=args[i];if(!['--inspect-domain','--account','--workspace'].includes(key)||selected.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new ReadinessFailure('configuration');selected.set(key,args[++i]);}
  const report=await diagnoseDomain({domain:selected.get('--inspect-domain'),account:selected.get('--account'),...(selected.has('--workspace')?{workspace:selected.get('--workspace')}:{})});
  console.log(JSON.stringify(report,null,2));if(!inspectDomainReport(report).dnsReady)process.exitCode=1;
 }catch(error){const code=error instanceof ReadinessFailure?error.code:'configuration';process.stderr.write('Domain diagnosis did not finish ('+code+'). Choose an exact domain/account and inspect the authorised Cloudflare connection privately. No DNS, account or workspace was changed.\n');process.exitCode=1;}
}else
// Explicit OpenCode inspection runs the same four checks in memory. It can never
// open a receipt or perform a file, provider, publication, cancellation or tool-setup operation.
if(args.includes('--inspect-agent')){
 const requested=args[args.indexOf('--inspect-agent')+1];
 const name=requested==='codex'?'Codex':'OpenCode';
 try{
  const selected=new Map();
  for(let i=0;i<args.length;i++){
   const key=args[i];
   if(selected.has(key))throw new ReadinessFailure('configuration');
   if(key==='--report'){selected.set(key,true);continue;}
   if(!['--inspect-agent','--workspace','--account','--reference-worker','--reference-url','--reference-repo'].includes(key)||!args[i+1]||args[i+1].startsWith('--'))throw new ReadinessFailure('configuration');
   selected.set(key,args[++i]);
  }
  if(!['opencode','codex'].includes(selected.get('--inspect-agent')))throw new ReadinessFailure('configuration');
  if(selected.has('--reference-url')!==selected.has('--reference-repo'))throw new ReadinessFailure('configuration');
  let target=null;
  if(selected.has('--reference-url')){
   try{target=referenceTarget(selected.get('--reference-url'),selected.get('--reference-repo'));}
   catch{throw new ReadinessFailure('configuration');}
  }
  const cwd=resolve(selected.get('--workspace')||process.cwd());
  const env={...process.env,GIT_OPTIONAL_LOCKS:'0'};
  const discovered=discoverWorkspace(cwd,env);
  const context={...discovered,target,account:selected.get('--account')??null,worker:selected.get('--reference-worker')??null};
  const session=createReadinessSession(context);
  // No save function writes anything: the four checks run entirely in memory.
  const state=await runReadinessSession(session,{checks:localChecks(context,env,{agent:requested})},()=>{});
  const report=readinessReport(state);
  if(selected.has('--report')){
   console.log(JSON.stringify(report,null,2));
  }else{
   console.log(name+' agent inspection — read only. Saved readiness is unchanged.');
   if(state.checks.agent?.state==='verified'){
    const {agentHost,describeHost}=await import('./agent-host.mjs');
    console.log(describeHost(requested,state.checks.agent.evidence[requested],agentHost(requested)));
   }
   console.log(progressWorkspace(report));
   console.log('Readiness: '+state.state+'. No setup operation was performed and no receipt was written.');
   for(const [id,item] of Object.entries(state.checks)){
    const inactive=id==='agent'&&item.issue?.tools?.some(tool=>tool.tool==='agent'&&tool.state==='inactive');
    const action=inactive
      ? requested==='opencode' && env.OPENCODE_SESSION_ID?.trim()
        ? 'The OpenCode session marker is present. Check that opencode --version works on PATH and reports a stable version.'
        : 'Ask the active '+name+' agent to run this check with its shell tool.'
      :item.action;
    console.log(item.label+': '+item.state+(action?' — '+action:''));
   }
  }
  if(state.state!=='verified')process.exitCode=1;
 }catch(error){process.stderr.write(name+' agent inspection did not finish. Select --inspect-agent opencode or codex with optional --report, workspace and target flags; no readiness receipt was opened and no setup operation was run.\n');process.exitCode=1;}
}else{
await runReadinessCommand().catch((error) => {
 const reason = error instanceof CommandUsageError || error instanceof ReadinessWorkspaceLockError || error instanceof ReadinessCancellationScopeError || error instanceof ReadinessSavedReleaseError
  ? error.message
  : error instanceof ReadinessFailure
   ? `The readiness check stopped (${error.code}). Review the workspace and account prerequisites.`
   : 'The readiness check stopped unexpectedly. Review the selected workspace and try again.';
 process.stderr.write(`Get Ready: ${reason}\nRun get-ready --help for usage.\n`);
 process.exitCode=1;
});
}

async function runReadinessCommand(){
const flags=new Map();
for(let i=0;i<args.length;i++){
 const flag=args[i];
 if(flags.has(flag))throw new CommandUsageError("Do not repeat readiness flags.");
 if(['--install-workspace-tools','--use-workspace-tools','--report','--cancel','--publish-proof','--deploy-reference','--install-reference-tools','--resume-ownership','--prepare-reference-target','--deploy-owned-reference','--update-owned-reference','--use-saved-release','--resolve-interrupted-upload','--prepare-site-skills'].includes(flag)){flags.set(flag,true);continue;}
 if(!['--tools-workspace','--workspace','--reference-url','--reference-repo','--reference-worker','--account','--clone-reference','--own-reference','--previous-source','--previous-version','--available-skills','--skill-purpose'].includes(flag)||!args[i+1]||args[i+1].startsWith('--'))throw new CommandUsageError('An option is unknown or missing its value.');
 flags.set(flag,args[++i]);
}
if(flags.has('--clone-reference')&&(!flags.has('--workspace')||['--deploy-reference','--deploy-owned-reference','--update-owned-reference','--install-reference-tools','--prepare-reference-target','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Cloning requires an explicit authorised Codex folder and a separate destination; it cannot be combined with installation, deployment, publication or cancellation.');
if(flags.has('--own-reference')&&(!flags.has('--workspace')||['--clone-reference','--deploy-reference','--deploy-owned-reference','--update-owned-reference','--install-reference-tools','--prepare-reference-target','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Ownership requires an explicit reviewed Hello workspace and personal private repository name; it cannot combine with another operation.');
if(flags.has('--resume-ownership')&&!flags.has('--own-reference'))throw new CommandUsageError('--resume-ownership requires --own-reference and explicitly authorises completion of that selected existing private repository.');
if((flags.has('--install-workspace-tools')||flags.has('--use-workspace-tools')||flags.has('--tools-workspace'))&&!flags.has('--workspace'))throw new CommandUsageError('Workspace tools require an explicit authorised --workspace.');
if(flags.has('--install-workspace-tools')&&['--tools-workspace','--use-workspace-tools','--clone-reference','--own-reference','--deploy-reference','--deploy-owned-reference','--update-owned-reference','--install-reference-tools','--prepare-reference-target','--cancel','--publish-proof'].some(flag=>flags.has(flag)))throw new CommandUsageError('Prepare workspace tools separately from another operation; subsequent commands explicitly use --use-workspace-tools.');
if(flags.has('--tools-workspace')&&flags.has('--use-workspace-tools'))throw new CommandUsageError('Select only one prepared tool workspace.');
if(flags.has('--prepare-site-skills')&&(!flags.has('--workspace')||!flags.has('--available-skills')||['--install-workspace-tools','--clone-reference','--own-reference','--deploy-reference','--deploy-owned-reference','--update-owned-reference','--install-reference-tools','--prepare-reference-target','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Prepare site skills separately, with an explicit workspace and the current agent catalogue --available-skills none or comma-separated canonical EmDash IDs.');
if(flags.has('--skill-purpose')&&(!flags.has('--prepare-site-skills')||!['emdash-site','emdash-plugin'].includes(flags.get('--skill-purpose'))))throw new CommandUsageError('Select emdash-site or emdash-plugin only with explicit skill preparation.');
if(flags.has('--available-skills')&&!flags.has('--prepare-site-skills'))throw new CommandUsageError('A live skill inventory belongs only to explicit site skill preparation.');
if(flags.has('--resolve-interrupted-upload')){
 const scope=['--workspace','--account','--reference-worker','--reference-url','--reference-repo'];
 const allowed=new Set([...scope,'--resolve-interrupted-upload','--report','--tools-workspace','--use-workspace-tools']);
 if(scope.some(flag=>!flags.has(flag))||[...flags.keys()].some(flag=>!allowed.has(flag)))
  throw new CommandUsageError('Resolving an interrupted upload requires explicit workspace/account/Worker/origin/repository and must run separately from other operations.');
}
const cwd=resolve(flags.get('--workspace')||process.cwd());
const discovered=discoverWorkspace(cwd);
const operator=discovered.repo==='loftwah/app-composer';
if(flags.has('--reference-url')!==flags.has('--reference-repo'))throw new CommandUsageError('Provide both reference URL and repository.');
let target=operator?referenceTarget('https://ready.loftwah.com','loftwah/app-composer-hello'):null;
if(flags.has('--reference-url')){
 try{
  target=referenceTarget(flags.get('--reference-url'),flags.get('--reference-repo'));
 }catch{
  throw new CommandUsageError('Use an HTTPS origin without a port, path, query or credentials, and a GitHub OWNER/REPO.');
 }
}
let config={};try{config=JSON.parse(readFileSync(resolve(discovered.workspace,'wrangler.jsonc'),'utf8'));}catch{}
const account=flags.get('--account')||config.account_id||null;
const worker=flags.get('--reference-worker')||(operator?'composer-hello':null);
if(flags.has('--previous-source')!==flags.has('--previous-version')||((flags.has('--previous-source')||flags.has('--previous-version'))&&!flags.has('--update-owned-reference')))throw new CommandUsageError('Previous source/version belong only to an explicit owned update.');
if(flags.has('--use-saved-release')&&(!flags.has('--update-owned-reference')||flags.has('--previous-source')))throw new CommandUsageError('Use --use-saved-release only with --update-owned-reference and omit the previous source and version flags.');
if(flags.has('--update-owned-reference')&&(!flags.has('--workspace')||!flags.has('--account')||!flags.has('--reference-worker')||!flags.has('--reference-url')||!flags.has('--reference-repo')||(!flags.has('--use-saved-release')&&!flags.has('--previous-source'))||['--deploy-reference','--deploy-owned-reference','--prepare-reference-target','--install-reference-tools','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Owned update requires explicit workspace/account/Worker/origin/repository and either --use-saved-release or both previous source and version flags. Run it separately from other operations.');
if(flags.has('--deploy-owned-reference')&&(!flags.has('--workspace')||!flags.has('--account')||!flags.has('--reference-worker')||!flags.has('--reference-url')||!flags.has('--reference-repo')||['--deploy-reference','--update-owned-reference','--prepare-reference-target','--install-reference-tools','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Initial owned deployment requires explicit workspace/account/Worker/origin/repository, separately from other operations.');
if(flags.has('--prepare-reference-target')&&(!flags.has('--workspace')||!flags.has('--account')||!flags.has('--reference-worker')||!flags.has('--reference-url')||!flags.has('--reference-repo')||['--deploy-reference','--deploy-owned-reference','--update-owned-reference','--install-reference-tools','--cancel','--publish-proof'].some(flag=>flags.has(flag))))throw new CommandUsageError('Destination preparation requires an explicit owned workspace, account, Worker, HTTPS origin and repository, separately from another operation.');
if(flags.has('--install-reference-tools')&&(!flags.has('--workspace')||flags.has('--deploy-reference')||flags.has('--cancel')))throw new CommandUsageError('Tool installation requires an explicit authorised Hello workspace and cannot be combined with deployment or cancellation.');
if(flags.has('--deploy-reference')&&(!flags.has('--workspace')||!flags.has('--account')||!flags.has('--reference-url')||!flags.has('--reference-repo')||!flags.has('--reference-worker')||flags.has('--cancel')))throw new CommandUsageError('Reference deployment requires an explicit authorised workspace, account, Worker, HTTPS origin and repository; cancellation cannot deploy.');
const state=await runLocalReadiness({workspace:cwd,target,account,worker,cancel:flags.has('--cancel'),useWorkspaceTools:flags.has('--use-workspace-tools'),...(flags.has('--tools-workspace')?{toolsWorkspace:resolve(flags.get('--tools-workspace'))}:{}),skillPurpose:flags.get('--skill-purpose')??null,availableSkills:flags.has('--available-skills')?(flags.get('--available-skills')==='none'?[]:flags.get('--available-skills').split(',')):null,operation:flags.has('--prepare-site-skills')?'prepare-site-skills':flags.has('--install-workspace-tools')?'install-workspace-tools':flags.has('--update-owned-reference')?'update-owned-reference':flags.has('--deploy-owned-reference')?'deploy-owned-reference':flags.has('--prepare-reference-target')?'prepare-reference-target':flags.has('--own-reference')?'own-reference':flags.has('--clone-reference')?'clone-reference':flags.has('--deploy-reference')?'deploy-reference':flags.has('--install-reference-tools')?'install-reference-tools':null,destination:flags.has('--clone-reference')?resolve(flags.get('--clone-reference')):null,repository:flags.get('--own-reference')??null,resumeOwnership:flags.has('--resume-ownership'),previousDeployment:flags.has('--previous-source')?{source:flags.get('--previous-source'),version:flags.get('--previous-version')}:null,useSavedRelease:flags.has('--use-saved-release'),resolveInterruptedUpload:flags.has('--resolve-interrupted-upload')});
if(flags.has('--publish-proof')){
 if(!operator||target?.origin!=='https://ready.loftwah.com'||state.state!=='verified')throw new CommandUsageError('Only the verified launch environment may replace the public operator proof.');
 const proof={reviewed:new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Melbourne'}).format(new Date()),url:target.origin,commit:state.checks.https.evidence.commit,checks:[{label:'Actual Codex workspace',status:'Verified',detail:'Git and authenticated GitHub push access checked in this agent workspace.'},{label:'Cloudflare deployment tools',status:'Verified',detail:'Authenticated Wrangler verified. No browser credentials assumed.'},{label:'Custom domain and HTTPS',status:'Verified',detail:'Selected hostname returned the exact reference source commit.'}]};
 writeFileSync(resolve(discovered.workspace,'src/lib/readiness.json'),JSON.stringify(proof,null,2)+'\n');
}
if(flags.has('--report'))console.log(JSON.stringify(readinessReport(state),null,2));
else{
if(state.state!=='cancelled'){
 const delivery=referenceReleaseDetails(state.context,state.verifiedRelease);
 if(state.unacknowledgedUpload){
  const active=state.activeUploadObservation;
  if(active){
   const matchesAttempt=active.source===state.unacknowledgedUpload.evidence.commit;
   console.log(matchesAttempt?'The active release matches the attempted source.':'The previously verified release is still serving.');
   console.log('Observed HTTPS source: '+active.source);
   console.log('Observed active Worker version: '+active.version);
   console.log('No Worker version was saved from the interrupted attempt.');
  }else{
   const observed=state.checks.https?.state==='verified'&&
     state.checks.https.evidence?.commit===state.unacknowledgedUpload.evidence.commit;
   console.log(observed?'The HTTPS check matched the attempted source. The active Worker version could not be confirmed.':
     'Get Ready recorded an upload attempt but saved no Worker version. This check could not confirm the attempted source.');
  }
  if(canResolveReferenceUpload(state.unacknowledgedUpload)&&active?.source===state.unacknowledgedUpload.evidence.commit&&
     active.version!==state.unacknowledgedUpload.previousVersion&&active.version!==delivery?.version){
   console.log('Use --resolve-interrupted-upload on this same target to confirm and save the active baseline.');
  }else{
   console.log('Inspect the same target’s Cloudflare deployment history before clearing the saved attempt with --cancel.');
  }
 }
 if(state.pendingRelease)
  console.log('The upload reported a version. The final HTTPS check did not verify this release. Recheck the same target without a deployment option before retrying.');
 if(delivery&&state.releaseObservedThisRun){
  console.log('Saved active release baseline: '+delivery.url);
  console.log('Observed HTTPS source: '+delivery.commit);
  console.log('Observed active Worker version: '+delivery.version);
  console.log('Checked the exact HTTPS source and public page without another upload.');
 }else if(delivery&&state.releaseRecoveredThisRun){
  console.log('Recovered live release: '+delivery.url);
  console.log('Observed HTTPS source: '+delivery.commit);
  console.log('Observed active Worker version: '+delivery.version);
  console.log('Checked the saved version, exact HTTPS source and public page without another upload.');
 }else if(delivery&&state.releaseVerifiedThisRun){
  console.log('Verified release: '+delivery.url);
  console.log('Deployed source: '+delivery.commit);
  console.log('Worker version from upload: '+delivery.version);
  console.log('Checked: HTTPS /build.json matched the selected Worker route and exact source.');
  console.log('The public page served the reviewed title and introduction.');
 }else if(delivery){
  console.log('Last verified release receipt: '+delivery.url);
  console.log('Recorded source: '+delivery.commit);
  console.log('Recorded Worker version: '+delivery.version);
  console.log('Recheck the selected target and obtain any required approval before updating it.');
 }
}
console.log(progressWorkspace(readinessReport(state)));
if(state.privateReleaseReceiptPreserved){
 console.log('Readiness: '+state.state+'. This check ran in memory and kept the private release receipt for the other target. Select the original target to resume it.');
}else{
 console.log('Readiness: '+state.state+'. Private workspace receipt saved; '+(state.operation?.state==='performed'?'selected setup operation performed.':'no setup operation performed.'));
}
for(const item of Object.values(state.checks))console.log(item.label+': '+item.state+(item.action?' — '+item.action:''));
if(state.operation)console.log('Setup operation: '+state.operation.state+(state.operation.action?' — '+state.operation.action:''));
for(const pending of state.pendingOperations??[]){
 if(pending.id!==state.pendingRelease?.id&&pending.id!==state.unacknowledgedUpload?.id)console.log('Unfinished setup operation: '+pending.id+'. Recheck prerequisites and explicitly retry it, or use --cancel to cancel the old intent.');
}
}
if(state.state!=='verified'&&state.state!=='cancelled')process.exitCode=1;

}
