// Browser-safe inspection shared by agent consumers and the progress view.
import {referenceReleaseDetails,referenceReleaseOperation} from './state.mjs';

export const recipe = Object.freeze({
  id:'codex-github-cloudflare-hello-v2', version:2,
  checks:['agent','github','cloudflare','https'],
  operations:{
    'prepare-site-skills':{before:'github',requires:['agent'],adapter:'prepareSiteSkills',label:'Prepare reviewed EmDash project skills',source:'emdash-cms/skills'},
    'install-workspace-tools':{before:'agent',requires:[],adapter:'installWorkspaceTools',label:'Prepare verified workspace tools',source:'cli/cli + pnpm/pnpm'},
    // Public acquisition needs the active tools and its own fresh source-read check,
    // not push permission to an unrelated parent or the maintained upstream.
    'configure-owned-reference':{before:'https',requires:['agent','github','cloudflare'],adapter:'configureOwnedReference',label:'Prepare owned Hello configuration',source:'loftwah/app-composer-hello'},
    'update-owned-reference':{before:'https',requires:['agent','github','cloudflare'],adapter:'updateOwnedReference',label:'Update the verified owned Hello reference',source:'loftwah/app-composer-hello'},
    'deploy-owned-reference':{before:'https',requires:['agent','github','cloudflare'],adapter:'deployOwnedReference',label:'Deploy a new owned Hello reference',source:'loftwah/app-composer-hello'},
    'prepare-reference-target':{before:'https',requires:['agent','cloudflare'],adapter:'prepareReferenceTarget',label:'Prepare the owned reference destination',source:'loftwah/app-composer-hello'},
    'own-reference':{before:'cloudflare',requires:['agent'],adapter:'ownReference',label:'Prepare an owned private Hello repository',source:'loftwah/app-composer-hello'},
    'clone-reference':{before:'cloudflare',requires:['agent'],adapter:'cloneReference',label:'Prepare the reviewed Hello checkout',source:'loftwah/app-composer-hello'},
    // Explicit local preparation revalidates the reviewed source in its adapter.
    // It does not need or grant upstream write permission.
    'install-reference-tools':{before:'cloudflare',requires:['agent'],adapter:'installReferenceTools',label:'Install the reviewed reference tools',source:'loftwah/app-composer-hello'},
    'deploy-reference':{before:'https',requires:['agent','github','cloudflare'],adapter:'deployReference',label:'Deploy the reviewed Hello reference',source:'loftwah/app-composer-hello'},
  },
});

// Keep unfinished intent separate from fresh check evidence. It grants no retry authority.
/**
 * @typedef {{id:string, state:string, recovery:string, destination?:string, repository?:string}} Pending
 * @typedef {Partial<Pending> & {label?:string, action?:string, issue?:{recovery?:string}}} Step
 * @typedef {{state:string, verifiedAt?:string|null, action?:string|null, issue?:{recovery?:string|null, tools?:import('./report.mjs').ProgressCheck['tools']}}} Check
 * @typedef {{version:number, recipe:string, state:string, checks:Record<string, Check>, attempt?:number, expiresAt?:string|null, context?:import('./state.mjs').Target, operation?:Step, pendingOperations?:Step[], pendingRelease?:import('./state.mjs').Upload, unacknowledgedUpload?:{id:string}}} InspectionSession
 * @param {InspectionSession} session
 */
export function unfinishedOperations(session, carried=false) {
  if(session?.state==='cancelled')return [];
  /** @type {Map<string, Pending>} */
  const pending=new Map();
  for(const step of [...(session?.pendingOperations??[]),session?.operation]){
    if(!step)continue;
    const id=typeof step.id==='string'&&Object.hasOwn(recipe.operations,step.id)?step.id:Object.entries(recipe.operations).find(([,value])=>value.label===step.label)?.[0]??'reference-operation';
    if(id==='prepare-site-skills'&&['performed','prepared'].includes(step.state??'')){pending.set(id,{id,state:'prepared',recovery:'agent-recheck'});continue;}
    if(['performed','verified'].includes(step.state??'')){pending.delete(id);continue;}
    const state=step.state==='failed'?'failed':'action_required';
    const recovery=carried?'agent-recheck':step.issue?.recovery??step.recovery??'agent-recheck';
    pending.set(id,{id,state,...(id==='clone-reference'&&typeof step.destination==='string'?{destination:step.destination}:{}),...(id==='own-reference'&&typeof step.repository==='string'?{repository:step.repository}:{}),recovery:['human-authentication','human-permission','agent-setup','agent-retry','agent-repair','agent-recheck'].includes(recovery)?recovery:'agent-recheck'});
  }
  if(typeof session?.unacknowledgedUpload?.id==='string'&&Object.hasOwn(recipe.operations,session.unacknowledgedUpload.id)){
    const id=session.unacknowledgedUpload.id;
    pending.set(id,{id,state:'action_required',recovery:'agent-recheck'});
  }
  return [...pending.values()];
}

/** @param {unknown} value */
function receiptTime(value){
  return typeof value==='string'?Date.parse(value):NaN;
}

/** @param {InspectionSession} session */
export function inspectReadiness(session,now=Date.now()) {
  const expiry=receiptTime(session.expiresAt);
  const expired=session.state==='verified'&&(!Number.isFinite(expiry)||expiry<=now);
  const state=expired?'stale':session.state;
  /** @param {string} id */
  const current=id=>{const timestamp=receiptTime(session.checks[id]?.verifiedAt);return session.checks[id]?.state==='verified'&&Number.isFinite(timestamp)&&timestamp<=now&&timestamp+3600000>now&&!expired&&state!=='cancelled';};
  const upload=session.pendingRelease;
  const reportedUpload=state!=='cancelled'&&upload?.state==='performed'&&session.context&&
    referenceReleaseDetails(session.context,upload) ? upload.id : null;
  const pending=unfinishedOperations(session).filter(step=>!reportedUpload||!referenceReleaseOperation(step.id));
  if(reportedUpload)pending.push({id:reportedUpload,state:'action_required',recovery:'agent-recheck'});
  const prepared=state==='action_required'&&session.operation?.state==='performed'&&session.operation.id&&['own-reference','prepare-reference-target','configure-owned-reference'].includes(session.operation.id)&&session.operation.action?[{operation:session.operation.id,state:'prepared',recovery:'agent-recheck',action:session.operation.action}]:[];
  const nextOperations=pending.map(({id,state:stepState,recovery})=>({
    operation:id,state:stepState,recovery,
    action:id===reportedUpload
      ? 'The upload reported a Worker version. Verify the same saved target through a read-only check.'
      : id===session.unacknowledgedUpload?.id
        ? 'Get Ready recorded an upload attempt without a saved Worker version. Inspect the same target and deployment history before clearing the attempt.'
        : recovery==='agent-recheck'&&referenceReleaseOperation(id)
          ? 'Ask your agent for a read-only check of the same deployment target.'
          : id==='prepare-site-skills'&&stepState==='prepared'
            ? 'Inspect preserved copies and verify discovery/use in the selected agent task. This review remains pending; check/resume does not install or certify skills. Cancel only to discard this intent, never as proof of capability.'
            : 'The reference operation is unfinished. Recheck its prerequisites and explicitly retry the authorised operation, or cancel this intent. No retry is automatic.',
  }));
  return {version:session.version,recipe:session.recipe,state,ready:state==='verified'&&recipe.checks.every(current)&&!pending.length,attempt:session.attempt,capabilities:Object.fromEntries(recipe.checks.map(id=>[id,current(id)])),next:[...recipe.checks.filter(id=>!current(id)).map(id=>{const stale=expired||session.checks[id]?.state==='verified';return {check:id,state:stale?'stale':session.checks[id]?.state??'not_started',recovery:stale?'agent-recheck':session.checks[id]?.issue?.recovery??'agent-setup',action:stale?'The agent must recheck this capability.':session.checks[id]?.action??'Run this supported check in the authorised workspace.'};}),...nextOperations,...prepared]};
}

// The same bounded, offline observation is used by Setup and the portable CLI.
export const catalogueLimit=512*1024;
/** @param {string} text */
export function inspectCatalogue(text,now=Date.now()){
 return readCatalogue(text,now).summary;
}
/** @param {string} text @param {number} now */
function readCatalogue(text,now){
 if(typeof text!=='string'||text.length>catalogueLimit||new TextEncoder().encode(text).length>catalogueLimit)throw Error();
 const {version,source,operator,freshness,lastAttempt,recipe:record,selected}=JSON.parse(text);
 if(version!=='composer.models-dev-summary/1'||source?.id!=='models.dev'||
    source.url!=='https://models.dev/api.json'||source.adapter!=='models-dev-adapter/1'||
    !['fixture','live'].includes(operator?.mode)||!Array.isArray(operator.selectedProviders)||
    operator.selectedProviders.length>32||!['fresh','degraded','stale','never-checked'].includes(freshness?.state))throw Error();
 const checked=freshness.checkedAt;
 const time=Date.parse(checked);
 if(checked!==null&&(!Number.isFinite(time)||new Date(time).toISOString()!==checked||time>now))throw Error();
 /** @type {{id:string, retainedModels:number|null, label:string}[]} */
 const providers=operator.selectedProviders.map(/** @param {{id:unknown, retainedModels:unknown}} row */ ({id,retainedModels:n})=>{
  if(typeof id!=='string'||!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)||
     !(n===null||(typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)))throw Error();
  return {id, retainedModels:n, label:id+' · '+(n===null?'absent':n+' model'+(n===1?'':'s'))};
 });
 let current=false;
 const lines=[operator.mode==='fixture'?'Practice report · models.dev':'Imported report · models.dev'];
 if(record?.id!==recipe.id||record?.version!==recipe.version)lines.push('This report covers a different recipe.');
 else lines.push(recipe.id+' · version '+recipe.version);
 if(freshness.state==='degraded'||(lastAttempt&&!['changed','unchanged'].includes(lastAttempt.outcome)))
  lines.push('The last check failed. Wait for a successful retry.');
 else if(!checked||!freshness.retained||lastAttempt?.at!==checked||freshness.state==='never-checked')
  lines.push('No confirmed check for this catalogue.');
 else if(freshness.state==='stale'||now-time>48*3600000)lines.push('This check is older than 48 hours. Refresh the catalogue.');
 else {current=true;lines.push('Checked within 48 hours.');}
 if(checked)lines.push('Last successful check · '+checked);
 return {current,mode:operator.mode,providers,selected,summary:[...lines,...providers.map(p=>p.label),'A listing does not confirm support, account access or deployment readiness. Treat untested integrations as unsupported.'].join('\n')};
}

// Only literal, shell-safe public IDs from the selected report can become arguments.
/** @param {string} text */
export function catalogueChoices(text,now=Date.now()){
 const {current,mode,providers,selected}=readCatalogue(text,now);
 if(mode!=='live'||!current||!Array.isArray(selected))return [];
 const choices=[];
 for(const row of selected){
  if(!row||!['openai','anthropic'].includes(row.id)||!Array.isArray(row.models)||
    !providers.some(p=>p.id===row.id&&p.retainedModels===row.models.length))continue;
  for(const model of row.models){
   if(model?.status!=='stable'||typeof model.id!=='string'||model.id.length>128||model.id.includes('..')||
     !(row.id==='openai'?/^(?:gpt-|o[1-9]|text-embedding-)[a-z0-9._-]+$/:/^claude-[a-z0-9._-]+$/).test(model.id))continue;
   const context=Number.isSafeInteger(model.context)&&model.context>0?'Context window · '+model.context.toLocaleString('en-US')+' tokens':'';
   choices.push({value:row.id+' '+model.id,context});
   if(choices.length===256)return choices;
  }
 }
 return choices;
}
