import {agentWorkspaceInactive,releaseNeedsRecheck,validateReadinessReport,inspectReadinessReport,progressChecks,progressOperationLabels,progressStep,progressHelp,progressWorkspace,type ReadinessReport} from '../../lib/get-ready/report.mjs';
import {savedReportKey,savedReadyReport,announceReadyReport} from './ready-session';
import {handoffAgent, handoffAgentFromParams, handoffAgentParam, readyTaskHref, readyTasks} from './ready-handoff';
const container=document.querySelector<HTMLElement>('[data-ready-progress]')!;
const fileInput=container.querySelector<HTMLInputElement>('[data-progress-file]')!;
const paste=container.querySelector<HTMLDetailsElement>('[data-progress-paste]')!;
const pasted=paste.querySelector<HTMLTextAreaElement>('textarea')!;
const maxReportBytes=16_384;
const message=container.querySelector<HTMLElement>('[data-progress-message]')!;
const remember=container.querySelector<HTMLInputElement>('[data-remember-progress]')!;
const summary=container.querySelector<HTMLElement>('[data-ready-summary]')!;
const recheck=container.querySelector<HTMLAnchorElement>('[data-ready-recheck-task]')!;
const actions=container.querySelector<HTMLElement>('[data-progress-actions]')!;
const footer=container.querySelector<HTMLElement>('[data-progress-footer]')!;
const initLink=footer.querySelector<HTMLAnchorElement>('[data-ready-init]')!;
const initLabel=initLink.querySelector('[data-ready-init-label]')!;
let report:ReadinessReport|null=null,generation=0,timer:ReturnType<typeof setTimeout>|undefined;
// A return visit should start with the same scoped evidence as the report below.
const heading=document.querySelector<HTMLElement>('[data-ready-heading]');
const introduction=document.querySelector<HTMLElement>('[data-ready-introduction]');
const resume=document.querySelector<HTMLElement>('[data-ready-return]');
const resumeAction=document.querySelector<HTMLElement>('[data-ready-return-action]');
const openReportLink=document.querySelector<HTMLElement>('[data-ready-open-report]');
const firstAgent=document.querySelector<HTMLElement>('.agent-entry [data-ready-setup-guide]');
const firstHeading=heading?.textContent;
function showReturn(text?:string){
 if(!heading||!introduction||!resume||!resumeAction||!openReportLink||!firstAgent)return;
 heading.textContent=text?'Continue your setup':firstHeading??'';
 introduction.hidden=!!text;
 resume.hidden=!text;
 resume.textContent=text??'';
 resumeAction.hidden=!text;
 resumeAction.classList.toggle('button',!!text);
 openReportLink.hidden=!!text;
 firstAgent.classList.toggle('button',!text);
}
showReturn();
const toolNames:Record<string,string>={git:'Git',gh:'GitHub CLI',pnpm:'pnpm',agent:'Coding-agent session'};
const node=(tag:string,text:string,className='')=>{const element=document.createElement(tag);element.textContent=text;element.className=className;return element;};
function selectedAgent(){
 const picker=document.querySelector<HTMLSelectElement>('[data-ready-agent]');
 return picker?handoffAgent(picker.value):handoffAgentFromParams(new URL(location.href).searchParams);
}
function helpLink(step:Pick<ReadinessReport['checks'][number],'id'|'state'|'recovery'>,current=false){
 const help=progressHelp(step,current);if(!help)return null;
 const selected=selectedAgent();
 const target=new URL(help.href, location.origin);
 if(selected!=='any')target.searchParams.set(handoffAgentParam, selected);
 target.searchParams.set('view','report');
 const paragraph=node('p','','small'),link=document.createElement('a');
 link.textContent=`${help.label} (opens in a new tab)`;
 link.href=target.pathname+target.search+target.hash;
 link.target='_blank';
 link.rel='noopener';
 link.dataset.readyAgentLink='';
 link.className='underline ready-report-help';
 paragraph.append(link);
 return paragraph;
}
function refresh(){
 clearTimeout(timer);
 const list=container.querySelector('[data-progress-checks]')!;
 const operations=container.querySelector<HTMLElement>('[data-progress-operations]')!;
 const clear=container.querySelector<HTMLElement>('[data-progress-clear]')!;
 const disclaimer=container.querySelector<HTMLElement>('[data-progress-disclaimer]')!;
 operations.replaceChildren();operations.hidden=true;actions.hidden=!report;clear.hidden=!report;disclaimer.hidden=!report;
 const overview=container.querySelector('[data-progress-overview]')!;
 const workspace=container.querySelector<HTMLElement>('[data-progress-workspace]')!;workspace.hidden=!report;workspace.textContent=report?progressWorkspace(report):'';
 const inspection=report ? inspectReadinessReport(report).inspection : null;
 const initDestination=inspection?.ready?actions:footer;
 if(initLink.parentElement!==initDestination){
  const restoreFocus=document.activeElement===initLink;
  initDestination.prepend(initLink);
  if(restoreFocus)initLink.focus();
 }
 initLabel.textContent=inspection?.ready?'Continue to Init':'Explore app settings';
 if(!report||!inspection){showReturn();summary.textContent='Waiting for your agent’s report';container.querySelector('[data-ready-next]')!.textContent='Let your agent check the environment. Its report will identify the next action and who needs to take it.';overview.textContent='No report loaded.';list.replaceChildren(...Object.values(progressChecks).map(check=>{const row=document.createElement('li');row.append(node('h3',check.label),node('span','Not checked here','small'),node('p',check.help,'small'));return row;}));return;}
 const inactiveAgent=report.checks.find(agentWorkspaceInactive);
 const human=report.checks.find(check=>!inspection.capabilities[check.id]&&['human-authentication','human-permission'].includes(check.recovery??''))??report.operations.find(step=>step.state!=='prepared'&&['human-authentication','human-permission'].includes(step.recovery??''));
 const release=report.operations.find(releaseNeedsRecheck);
 const recoverRelease=release&&!inactiveAgent&&!human;
 const followup=inspection.ready?'check':'resume';
 recheck.dataset.readyRecheckTask=followup;
 recheck.href=readyTaskHref(followup,selectedAgent());
 recheck.classList.toggle('secondary',inspection.ready);
 recheck.querySelector('span')!.textContent=inspection.ready?'Check again with your agent'
  :!inactiveAgent&&human?.recovery==='human-authentication'?'Continue after sign-in'
  :recoverRelease?'Get the read-only recheck'
  :readyTasks.resume.label;
 const stale=report.checks.some(check=>check.state==='verified'&&!inspection.capabilities[check.id]);
 const immediateAction=inactiveAgent??human??release;
 summary.textContent=inspection.ready?'Ready in this report':inactiveAgent?'Reconnect your coding agent':human?'Your action is needed':release?'Recheck the Hello release':stale?'Recheck your environment':'Your agent has work to finish';
 container.querySelector('[data-ready-next]')!.textContent=inspection.ready?'All four checks are current. Your agent will check the account, source and destination again before deployment.':immediateAction?progressStep(immediateAction,false):stale?'The saved checks have expired or changed. Choose Recheck saved progress for a fresh result.':'Return to the same agent chat and ask it to inspect the saved workspace before retrying.';
 announceReadyReport(report);
 const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(report.exportedAt));
 const count=Object.values(inspection.capabilities).filter(Boolean).length;
 overview.textContent=`Report from ${date}. ${count} of 4 checks are current in this report.${report.operations.length?' Setup still needs review.':''}`;
 const reason=human&&!inactiveAgent?progressStep(human,false).split('.')[0]:summary.textContent;
 showReturn(reason+'. '+overview.textContent);
 list.replaceChildren(...report.checks.map(check=>{
  const current=inspection.capabilities[check.id];
  const label=current?'Verified in report':check.state==='verified'?'Check again':agentWorkspaceInactive(check)?'Workspace connection needed':check.recovery==='human-authentication'?'Sign-in needed':check.recovery==='human-permission'?'Permission needs review':check.recovery==='agent-retry'?'Agent retry needed':check.state==='not_started'?'Not checked':'Agent action needed';
  const row=document.createElement('li');row.append(node('h3',progressChecks[check.id].label),node('strong',label,current?'pass':'needs-attention'),node('p',progressStep(check,current),'small'));
  const help=helpLink(check,current);if(help)row.append(help);
  if(check.tools.length)row.append(node('p',check.tools.map(tool=>`${toolNames[tool.tool]}: ${tool.state==='inactive'?'no active session':tool.state==='missing'?'missing':'needs repair'}`).join(' · '),'small'));
  return row;
 }));
 if(report.operations.length){
  operations.hidden=false;operations.append(node('h3','Unfinished setup'));
  for(const operation of report.operations){
   if(releaseNeedsRecheck(operation)){
    operations.append(node('p','Verify the selected Hello release.','small'));
    operations.append(node('p',progressStep(operation,false),'small'));
    continue;
   }
   const status=operation.state==='prepared'?'prepared for review':operation.recovery==='human-authentication'?'sign-in needed':operation.recovery==='human-permission'?'permission needs review':'needs agent inspection';
   operations.append(node('p',`${progressOperationLabels[operation.id]}: ${status}. This operation will not retry automatically.`,'small'));
   if(operation.state!=='prepared'){operations.append(node('p',progressStep(operation,false),'small'));const help=helpLink(operation);if(help)operations.append(help);}
  }
 }
 const boundaries=report.checks.filter(check=>inspection.capabilities[check.id]&&check.verifiedAt).map(check=>Date.parse(check.verifiedAt!)+3600000);
 if(report.expiresAt&&Date.parse(report.expiresAt)>Date.now())boundaries.push(Date.parse(report.expiresAt));
 const next=Math.min(...boundaries);if(Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,next-Date.now()+1));
}
function openReport(text: string) {
 if (text.length > maxReportBytes || new TextEncoder().encode(text).byteLength > maxReportBytes) {
  throw Error('Use a Get Ready progress report under 16 KB.');
 }
 const selected = validateReadinessReport(JSON.parse(text));
 report = selected;
 refresh();
 message.textContent = 'Report opened on this device. No setup action was run.';
 if (remember.checked) {
  try {
   localStorage.setItem(savedReportKey, JSON.stringify(selected));
   message.textContent += ' Remembered for your next visit.';
  } catch {
   remember.checked = false;
   message.textContent += ' This browser could not remember it; the report remains open here.';
  }
 }
}

function showOpenError(error: unknown) {
 const detail = error instanceof SyntaxError ? 'This is not a JSON progress report. Ask your agent for the redacted export.'
  : error instanceof Error ? error.message : 'The report could not be read.';
 message.textContent = detail + (report ? ' Your previous report is still shown.' : '');
}

fileInput.addEventListener('change', async () => {
 const attempt = ++generation;
 const file = fileInput.files?.[0];
 fileInput.value = '';
 if (!file) return;
 try {
  if (file.size > maxReportBytes) throw Error('Use a Get Ready progress report under 16 KB.');
  const text = await file.text();
  if (attempt === generation) {
   openReport(text);
   summary.focus();
  }
 } catch (error) {
  if (attempt === generation) showOpenError(error);
 }
});

paste.querySelector('[data-open-progress-paste]')!.addEventListener('click', () => {
 generation++;
 try {
  if (pasted.value.length > maxReportBytes + 32) throw Error('Use a Get Ready progress report under 16 KB.');
  const text = pasted.value.trim();
  const fenced = text.match(/^\x60{3}(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}$/i);
  openReport(fenced?.[1] ?? text);
  pasted.value = '';
  paste.open = false;
  summary.focus();
 } catch (error) {
  showOpenError(error);
 }
});
container.querySelector('[data-clear-progress]')!.addEventListener('click',()=>{const wasRemembered=remember.checked;generation++;report=null;remember.checked=false;fileInput.value='';pasted.value='';refresh();announceReadyReport(null);fileInput.focus();if(!wasRemembered){message.textContent='Report cleared from this tab.';return;}try{localStorage.removeItem(savedReportKey);message.textContent='Report cleared from this page and device.';}catch{message.textContent='Report cleared from this page. Browser storage could not be changed; an older saved report may return on another visit. Check this browser’s storage settings.';}});
remember.addEventListener('change',()=>{try{if(remember.checked&&report){localStorage.setItem(savedReportKey,JSON.stringify(report));message.textContent='Redacted report saved on this device. It still expires and grants no permissions.';}else{localStorage.removeItem(savedReportKey);message.textContent=remember.checked?'Your next report will be remembered on this device.':'Saved report removed; the open report stays on this page.';}}catch{remember.checked=false;message.textContent='The browser could not change its saved report. Check storage permissions; this page still works without remembering it.';}});
try{const saved=savedReadyReport();if(saved){report=saved;remember.checked=true;refresh();message.textContent='Redacted report restored from this device. Its freshness is rechecked.';}}catch{message.textContent='The saved report could not be read and has not been changed. Open a current redacted export to replace it.';}
remember.disabled=false;
function syncRememberedReport(){
 // Tabs with a private, unsaved report never adopt another tab's report.
 if(!remember.checked)return;
 try{
  const saved=savedReadyReport();
  if(JSON.stringify(saved)===JSON.stringify(report))return;
  generation++;
  report=saved;
  remember.checked=!!saved;
  refresh();
  if(!saved)announceReadyReport(null);
  message.textContent=saved?'Another tab saved a report. The checks below now show that report.':'Another tab cleared the saved report.';
 }catch{
  generation++;
  report=null;
  remember.checked=false;
  refresh();
  announceReadyReport(null);
  message.textContent='The saved report changed and could not be read. Open a fresh export from your agent.';
 }
}
window.addEventListener('storage', event=>{
 if(event.key===savedReportKey||event.key===null)syncRememberedReport();
});
window.addEventListener('pageshow',event=>{
 if(event.persisted)syncRememberedReport();
 if(report)refresh();
});


fileInput.disabled=false;
paste.hidden=false;
