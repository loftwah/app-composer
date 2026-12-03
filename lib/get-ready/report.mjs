import {recipe,inspectReadiness} from './inspect.mjs';
import {referenceReleaseOperation} from './state.mjs';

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
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const time=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value));
const fail=()=>{throw Error('Use a redacted Get Ready progress report from the current agent command. Private receipts and unrelated files are not supported.');};

// A report is display data, never proof or authority to execute an operation.
export function validateReadinessReport(input,now=Date.now()){
 const keys=['schema','version','recipe','exportedAt','state','expiresAt','checks','operations'];
 if(input?.version===2)keys.push('workingTree');
 if(!exact(input,keys)||input.schema!=='app-composer.readiness-report'||![1,2].includes(input.version)||input.version===2&&!['clean','changed','unknown'].includes(input.workingTree)||input.recipe!==recipe.id||!time(input.exportedAt)||Date.parse(input.exportedAt)>now+300000||!states.includes(input.state)||!Array.isArray(input.checks)||input.checks.length!==recipe.checks.length||!Array.isArray(input.operations)||input.operations.length>Object.keys(progressOperationLabels).length)fail();
 if(input.state==='verified'? !time(input.expiresAt)||Date.parse(input.expiresAt)>Date.parse(input.exportedAt)+3600000 : input.expiresAt!==null)fail();
 const seen=new Set();
 const checks=input.checks.map(check=>{
  if(!exact(check,['id','state','verifiedAt','recovery','tools'])||!recipe.checks.includes(check.id)||seen.has(check.id)||!states.includes(check.state)||!Array.isArray(check.tools)||check.tools.length>4)fail();
  seen.add(check.id);
  if(check.state==='verified'? !time(check.verifiedAt)||Date.parse(check.verifiedAt)>Date.parse(input.exportedAt)||check.recovery!==null||check.tools.length!==0 : check.verifiedAt!==null||!recoveries.includes(check.recovery))fail();
  const selected=new Set();
  const cleanTools=check.tools.map(tool=>{
   if((tool.tool==='agent'&&check.id!=='agent')||!exact(tool,['tool','state'])||!tools.includes(tool.tool)||selected.has(tool.tool)||(tool.tool==='agent'?tool.state!=='inactive':!['missing','broken'].includes(tool.state)))fail();
   selected.add(tool.tool);return {tool:tool.tool,state:tool.state};
  });
  return {id:check.id,state:check.state,verifiedAt:check.verifiedAt,recovery:check.recovery,tools:cleanTools};
 });
 if(input.state==='verified'&&checks.some(check=>check.state!=='verified'))fail();
 const operationIds=new Set();
 const operations=input.operations.map(operation=>{
  if(!exact(operation,['id','state','recovery'])||!Object.hasOwn(progressOperationLabels,operation.id)||operationIds.has(operation.id)||!['action_required','failed','prepared'].includes(operation.state)||!recoveries.includes(operation.recovery))fail();
  operationIds.add(operation.id);return {id:operation.id,state:operation.state,recovery:operation.recovery};
 });
 return {schema:input.schema,version:input.version,...(input.version===2?{workingTree:input.workingTree}:{}),recipe:input.recipe,exportedAt:input.exportedAt,state:input.state,expiresAt:input.expiresAt,checks:recipe.checks.map(id=>checks.find(check=>check.id===id)),operations};
}

export function readinessReport(session,now=Date.now()){
 const inspected=inspectReadiness(session,now);
 const checks=recipe.checks.map(id=>{
  const check=session.checks[id];
  const verified=check?.state==='verified';
  return {id,state:check?.state??'not_started',verifiedAt:verified?check.verifiedAt:null,recovery:verified?null:check?.issue?.recovery??'agent-setup',tools:verified?[]:(check?.issue?.tools??[]).map(tool=>({tool:tool.tool,state:tool.state}))};
 });
 const operations=inspected.next.filter(step=>step.operation).map(step=>({id:step.operation,state:step.state,recovery:step.recovery}));
 return validateReadinessReport({schema:'app-composer.readiness-report',version:2,workingTree:session.context?.dirty===true?'changed':session.context?.dirty===false?'clean':'unknown',recipe:session.recipe,exportedAt:new Date(now).toISOString(),state:session.state,expiresAt:session.expiresAt??null,checks,operations},now);
}

export function inspectReadinessReport(input,now=Date.now()){
 const report=validateReadinessReport(input,now);
 // The same inspector handles expiry and independent capability freshness.
 const inspected=inspectReadiness({version:2,recipe:report.recipe,state:report.state,expiresAt:report.expiresAt,checks:Object.fromEntries(report.checks.map(check=>[check.id,{state:check.state,verifiedAt:check.verifiedAt,issue:{recovery:check.recovery}}])),pendingOperations:report.operations},now);
 return {report,inspection:inspected};
}

export function agentWorkspaceInactive(check){
 return check.id==='agent' && Boolean(check.tools?.some(tool=>tool.tool==='agent' && tool.state==='inactive'));
}

export function releaseNeedsRecheck(step){
 return step?.recovery==='agent-recheck'&&referenceReleaseOperation(step.id);
}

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
export function progressHelp(step,current=false){
 if(current||step.state==='verified'||step.recovery!=='human-authentication')return null;
 if(['github','clone-reference','own-reference'].includes(step.id))return {href:'/ready/guide#github-sign-in',label:'GitHub sign-in, step by step'};
 if(step.id==='cloudflare')return {href:'/ready/guide#cloudflare-sign-in',label:'Cloudflare sign-in, step by step'};
 return {href:'/ready/guide#account-sign-in',label:'Get help with account sign-in'};
}


// A dated observation of local work is neither source approval nor a capability.
export function progressWorkspace(report){
 const state=report.version===2?report.workingTree:'unknown';
 return state==='changed'?'The report noted local changes. Your agent must preserve them and review the intended source before deployment.':state==='clean'?'No local changes were reported when checked. Your agent rechecks before changing or deploying the app.':'This report does not establish whether local changes exist. Your agent checks the selected folder before making changes.';
}
