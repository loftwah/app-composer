import { exact, reportTime } from "./input-fields.mjs";
import {recipe,inspectReadiness} from './inspect.mjs';
import {referenceReleaseOperation} from './state.mjs';

/** @type {typeof import('./report.mjs').progressChecks} */
export const progressChecks=Object.freeze({
 agent:{label:'Agent and tools',help:'Git, GitHub CLI, pnpm and the active coding-agent workspace.'},
 github:{label:'GitHub workspace',help:'The actual repository, source and required access.'},
 cloudflare:{label:'Cloudflare connection',help:'The selected account and deployment tools.'},
 https:{label:'Live HTTPS app',help:'The intended app, exact source and selected address.'},
});
export const progressOperationLabels=Object.freeze({...Object.fromEntries(Object.entries(recipe.operations).map(([id,operation])=>[id,operation.label])),'reference-operation':'Earlier reference setup'});
const states=['verified','action_required','failed','verifying','cancelled','not_started'];
const recoveries=['human-authentication','human-permission','agent-setup','agent-retry','agent-repair','agent-recheck'];
const tools=['git','gh','pnpm','agent'];
/** @param {unknown} value @param {string[]} allowed @returns {value is string} */
const member=(value,allowed)=>typeof value==='string'&&allowed.includes(value);
const invalid=()=>Error('Use a redacted Get Ready progress report from the current agent command. Private receipts and unrelated files are not supported.');

/**
 * A report is display data, never proof or authority to execute an operation.
 * @param {unknown} input
 * @returns {import('./report.mjs').ReadinessReport}
 */
export function validateReadinessReport(input,now=Date.now()){
 const keys=['schema','version','recipe','exportedAt','state','expiresAt','checks','operations'];
 if(input&&typeof input==='object'&&'version' in input&&input.version===2)keys.push('workingTree');
 if(!Number.isFinite(now)||!exact(input,keys)||input.schema!=='app-composer.readiness-report'||
    (input.version!==1&&input.version!==2)||input.recipe!==recipe.id||
    !reportTime(input.exportedAt)||Date.parse(input.exportedAt)>now+300000||
    !member(input.state,states)||!Array.isArray(input.checks)||input.checks.length!==recipe.checks.length||
    !Array.isArray(input.operations)||input.operations.length>Object.keys(progressOperationLabels).length)throw invalid();
 const {expiresAt,exportedAt}=input;
 if(input.state==='verified'){
  if(!reportTime(expiresAt)||Date.parse(expiresAt)>Date.parse(exportedAt)+3600000)throw invalid();
 }else if(expiresAt!==null)throw invalid();

 /** @type {Map<string,import('./report.mjs').ProgressCheck>} */
 const byId=new Map();
 for(const check of input.checks){
  if(!exact(check,['id','state','verifiedAt','recovery','tools'])||!member(check.id,recipe.checks)||
     byId.has(check.id)||!member(check.state,states)||!Array.isArray(check.tools)||check.tools.length>4)throw invalid();
  const {id,state,verifiedAt,recovery}=check;
  if(state==='verified'){
   if(!reportTime(verifiedAt)||Date.parse(verifiedAt)>Date.parse(exportedAt)||recovery!==null||check.tools.length!==0)throw invalid();
  }else if(input.state==='verified'||verifiedAt!==null||!member(recovery,recoveries))throw invalid();
  const selected=new Set();
  const cleanTools=check.tools.map(/** @param {unknown} tool */ tool=>{
   if(!exact(tool,['tool','state'])||!member(tool.tool,tools)||selected.has(tool.tool)||typeof tool.state!=='string'||
      (tool.tool==='agent'?id!=='agent'||tool.state!=='inactive':!member(tool.state,['missing','broken'])))throw invalid();
   selected.add(tool.tool);return {tool:tool.tool,state:tool.state};
  });
  byId.set(id,{id,state,verifiedAt,recovery,tools:cleanTools});
 }
 const checks=recipe.checks.map(id=>{
  const check=byId.get(id);
  if(!check)throw invalid();
  return check;
 });
 const operationIds=new Set();
 const operations=input.operations.map(/** @param {unknown} operation */ operation=>{
  if(!exact(operation,['id','state','recovery'])||typeof operation.id!=='string'||
    !Object.hasOwn(progressOperationLabels,operation.id)||operationIds.has(operation.id)||
    !member(operation.state,['action_required','failed','prepared'])||!member(operation.recovery,recoveries))throw invalid();
  operationIds.add(operation.id);return {id:operation.id,state:operation.state,recovery:operation.recovery};
 });
 const common={recipe:input.recipe,exportedAt,state:input.state,expiresAt,checks,operations};
 if(input.version===1)return {schema:input.schema,version:1,...common};
 const tree=input.workingTree;
 if(tree!=='clean'&&tree!=='changed'&&tree!=='unknown')throw invalid();
 return {schema:input.schema,version:2,workingTree:tree,...common};
}

/** @param {import('./inspect.mjs').InspectionSession} session */
export function readinessReport(session,now=Date.now()){
 const inspected=inspectReadiness(session,now);
 const checks=recipe.checks.map(id=>{
  const check=session.checks[id];
  const verified=check?.state==='verified';
  return {id,state:check?.state??'not_started',verifiedAt:verified?check.verifiedAt:null,recovery:verified?null:check?.issue?.recovery??'agent-setup',tools:verified?[]:(check?.issue?.tools??[]).map(tool=>({tool:tool.tool,state:tool.state}))};
 });
 const operations=inspected.next.flatMap(step=>'operation' in step&&step.operation?[{id:step.operation,state:step.state,recovery:step.recovery}]:[]);
 return validateReadinessReport({schema:'app-composer.readiness-report',version:2,workingTree:session.context?.dirty===true?'changed':session.context?.dirty===false?'clean':'unknown',recipe:session.recipe,exportedAt:new Date(now).toISOString(),state:session.state,expiresAt:session.expiresAt??null,checks,operations},now);
}

/** @param {unknown} input */
export function inspectReadinessReport(input,now=Date.now()){
 const report=validateReadinessReport(input,now);
 // The same inspector handles expiry and independent capability freshness.
 const inspected=inspectReadiness({version:2,recipe:report.recipe,state:report.state,expiresAt:report.expiresAt,checks:Object.fromEntries(report.checks.map(check=>[check.id,{state:check.state,verifiedAt:check.verifiedAt,issue:{recovery:check.recovery}}])),pendingOperations:report.operations},now);
 return {report,inspection:inspected};
}

/** @param {Parameters<typeof import('./report.mjs').agentWorkspaceInactive>[0]} check */
export function agentWorkspaceInactive(check){
 return check.id==='agent' && Boolean(check.tools?.some(tool=>tool.tool==='agent' && tool.state==='inactive'));
}

/** @param {Parameters<typeof import('./report.mjs').releaseNeedsRecheck>[0]} step */
export function releaseNeedsRecheck(step){
 return step?.recovery==='agent-recheck'&&referenceReleaseOperation(step.id);
}

/** @param {Parameters<typeof import('./report.mjs').progressStep>[0]} check @param {boolean} current */
export function progressStep(check,current){
 if(current)return progressChecks[check.id]?.help??'Verified in this agent report.';
 if(check.state==='verified')return 'This saved result is not current. Ask your agent to check this step again.';
 if(agentWorkspaceInactive(check))return 'Reopen the same authorised workspace in your coding agent, then recheck saved progress from the original conversation. Leave the task pending if you cannot reconnect.';
 if(releaseNeedsRecheck(check))return 'Return to the original agent chat and ask for a read-only check of the same deployment target.';
 if(check.recovery==='human-authentication'){
  if(['github','clone-reference','own-reference'].includes(check.id))return 'Your agent needs GitHub sign-in in its workspace. Complete the official GitHub browser or device verification for your intended account, review the requested access, then tell the agent to recheck.';
  if(check.id==='cloudflare')return 'Your agent needs a Cloudflare connection. Let it identify the selected account and official sign-in step, complete any verification there, then tell the agent to recheck.';
  return 'Have your agent identify which account connection failed. Complete its official sign-in step, then ask the agent to recheck.';
 }
 if(check.recovery==='human-permission')return 'Have your agent explain the required access. You approve any expanded permission.';
 if(check.recovery==='agent-retry')return 'The agent should retry the check after the service recovers. Another login is not established.';
 if(check.recovery==='agent-repair')return 'The agent should inspect and repair this check. No new human permission is established.';
 if(check.recovery==='agent-recheck')return 'Ask your agent to check the current environment before another setup attempt.';
 return 'The agent should prepare the missing pieces, then check this step again.';
}

// Help destinations come from this source, never from a report's URLs or text.
/** @param {Parameters<typeof import('./report.mjs').progressHelp>[0]} step */
export function progressHelp(step,current=false){
 if(current||step.state==='verified'||step.recovery!=='human-authentication')return null;
 if(['github','clone-reference','own-reference'].includes(step.id))return {href:'/ready/guide#github-sign-in',label:'GitHub sign-in, step by step'};
 if(step.id==='cloudflare')return {href:'/ready/guide#cloudflare-sign-in',label:'Cloudflare sign-in, step by step'};
 return {href:'/ready/guide#account-sign-in',label:'Get help with account sign-in'};
}


// A dated observation of local work is neither source approval nor a capability.
/** @param {import('./report.mjs').ReadinessReport} report */
export function progressWorkspace(report){
 const state=report.version===2?report.workingTree:'unknown';
 return state==='changed'?'The report noted local changes. Your agent must preserve them and review the intended source before deployment.':state==='clean'?'No local changes were reported when checked. Your agent rechecks before changing or deploying the app.':'This report does not establish whether local changes exist. Your agent checks the selected folder before making changes.';
}
