import {bindMigrationSummary} from "./init-migration";
import {bindVersions,type SavedVersion} from './init-versions';
import { reviewPairUpgrade } from './init-pair-recovery.mjs';
import {drawPicture} from './pocket-picture';
import {pocketPage,recoverPocketPage} from './pocket-page';
import {initMaintenance} from './init-maintenance';
import firstSignalStarter from '../../config/init-first-signal-v1.json';
import { creatorHubEventSpec, eventHubStart } from './creator-hub-event.mjs';
import { INIT_DRAFT_KEY as key, savedInitDraftTitle } from './init-resume.mjs';
import { HANDOFF_KEY } from './workbench';
import {renderAppPreview} from './app-preview';
import {currentAssistance} from './assistance';
import {handoffAgentFromParams, withHandoffAgent} from './ready-handoff';
import {presetRecommendation,recommendationSpec,assistedHandoff,initialRecommendation} from './init-recommendations.mjs';
import {setupPreferenceKey,validateSetupPreferences} from '../../lib/get-ready/preferences.mjs';
import {validateSpec,validText,presets,specVersion,maintenanceRevision,mediaStudioRevision,mediaVideoDurations,defaultMediaStudio,mediaStudioRecovery,deliveryModes,deliveryWorkflow,type DeliveryProfile} from './spec.mjs';
import {maxProjectReferences,projectDirectionVersion,validateProjectDirection,type ProjectDirection,type ProjectReference} from './project-direction.mjs';
import {bindReferenceEvidence} from './init-reference-evidence';
import {buildRecipe,humanOnlyActions} from './build-recipe.mjs';
import {globalAppSettings as appSettings,selectedSources,appConfiguration} from './app-settings.mjs';
const form=document.querySelector<HTMLFormElement>('#init-form')!;
const saveDraftButton = document.querySelector<HTMLButtonElement>('#save-draft')!;
const message=document.querySelector<HTMLElement>('#message')!;
const handoffStatus=document.querySelector<HTMLElement>('#handoff-status')!;
const prompt = document.querySelector<HTMLElement>('#prompt')!;
const shareButton = document.querySelector<HTMLButtonElement>('#share-handoff')!;
const copyButton = document.querySelector<HTMLButtonElement>('#copy')!;
const downloadButton = document.querySelector<HTMLButtonElement>('#download')!;
const pageButton = document.querySelector<HTMLButtonElement>('#download-page')!;
const editableButton = document.querySelector<HTMLButtonElement>('#download-editable')!;
const trail=document.querySelector<HTMLTextAreaElement>('#page-trail')!;
const activity=document.querySelector<HTMLDetailsElement>('#page-activity')!;
const tryPage=document.querySelector<HTMLButtonElement>('#page-try')!;
const pageError=document.querySelector<HTMLElement>('#page-error')!;
const dialog=document.querySelector<HTMLDialogElement>('#page-test')!;
const example=document.querySelector<HTMLButtonElement>('#trail-example')!;
let reviewedTrail = '';
function setTrail(text='') {
 trail.value=text;
 activity.open=!!text;
 example.hidden=!!text;
 pageError.textContent='';
}
trail.addEventListener('input',()=>{
 revision++;dismissImport();clearHandoffStatus();
 updateDraftStatus();
 example.hidden=!!trail.value;
 pageError.textContent='';
});
example.addEventListener('click',()=>{
 if(trail.value)return;
 setTrail('What has a face and two hands but no arms? | A clock.\nWhat runs around a garden without moving? | A fence.\nWhat gets wetter as it dries? | A towel.');
 trail.dispatchEvent(new Event('input'));
 trail.focus();
});
const canvas = document.querySelector<HTMLCanvasElement>('#page-canvas')!;
const alt = document.querySelector<HTMLInputElement>('#page-alt')!;
const pictureStatus = document.querySelector<HTMLElement>('#picture-status')!;
alt.addEventListener('input',()=>{revision++;dismissImport();clearHandoffStatus();});
let pictureId = 0, png = '', loadingPicture = false;
let reviewed: {canvas:HTMLCanvasElement,png:string,alt:string}|undefined;
function changePicture(next?:typeof reviewed) {
 pictureId++;
 loadingPicture = false;
 png = next?.png ?? '';
 alt.value = next?.alt ?? '';
 document.getElementById('picture-tools')!.hidden = !next;
 canvas.width = next?.canvas.width ?? 1;
 canvas.height = next?.canvas.height ?? 1;
 if(next) canvas.getContext('2d')!.drawImage(next.canvas,0,0);
 updateDraftStatus();
 pictureStatus.textContent = next ? 'Picture ready. Download an editable copy before leaving or changing drafts.' : '';
 clearHandoffStatus();
}
document.querySelector('#page-clear')!.addEventListener('click',()=>{
 revision++;dismissImport();changePicture();
 document.getElementById('page-file')!.focus();
});
document.querySelector<HTMLInputElement>('#page-file')!.addEventListener('change',async event=>{
 const input=event.target as HTMLInputElement;
 const file=input.files?.[0];
 if(!file)return;
 input.value='';
 revision++;dismissImport();
 const id=++pictureId;
 loadingPicture=true;
 pictureStatus.textContent='Preparing picture on this device…';
 try {
  const preview=document.createElement('canvas');
  const data=await drawPicture(file,preview);
  if(id===pictureId) changePicture({canvas:preview,png:data,alt:''});
 } catch {
  if(id===pictureId) {
   loadingPicture=false;
   pictureStatus.textContent='Could not use this picture. Choose a PNG, JPEG or WebP up to 8 MB.'+(png?' Your previous picture is still selected.':'');
  }
 }
});
const exportButtons = [shareButton, copyButton, downloadButton, pageButton, tryPage, editableButton];
const workflowPanel = document.querySelector<HTMLElement>('#delivery-workflow')!;
const workflowButton = document.querySelector<HTMLButtonElement>('#download-delivery-workflow')!;
shareButton.hidden = typeof navigator.share !== 'function';
copyButton.classList.toggle('secondary', !shareButton.hidden);
const selectedAgent = handoffAgentFromParams(new URLSearchParams(location.search));
const maintenancePrompt=initMaintenance(form,selectedAgent);
const migrationSummaryFor=bindMigrationSummary(()=>JSON.stringify([revision,read()]),()=>{
 exportAttempt++;
 clearHandoffStatus();
 show();
});
function initAgentHandoff(spec: ReturnType<typeof read>) {
 return withHandoffAgent(assistedHandoff(spec, currentAssistance()), selectedAgent)+migrationSummaryFor(JSON.stringify([revision,spec]));
}
let decisions:Record<string,string>={},displayedPreset='composition';
let importedStudioSource: ReturnType<typeof validateSpec>['sources'][number] | undefined;
const draftStatus=document.querySelector<HTMLElement>('#draft-status')!;
const validationMessage=document.querySelector<HTMLElement>('#validation-message')!;
const importReview=document.querySelector<HTMLElement>('#import-review')!;
const importInput=document.querySelector<HTMLInputElement>('#import')!;
const directionPanel = document.querySelector<HTMLDetailsElement>('#project-direction')!;
const projectVoice = document.querySelector<HTMLTextAreaElement>('#project-voice')!;
const projectVisual = document.querySelector<HTMLTextAreaElement>('#project-visual')!;
const referenceRows = document.querySelector<HTMLDivElement>('#project-reference-rows')!;
const referenceTemplate = document.querySelector<HTMLTemplateElement>('#project-reference-template')!;
const addReference = document.querySelector<HTMLButtonElement>('#add-project-reference')!;
const referenceEvidence = bindReferenceEvidence(() => { edited(); show(); previewRecommendation(); });
const recoverPair = document.querySelector<HTMLButtonElement>('#recover-pair')!;
const pairChanges = document.querySelector<HTMLElement>('#pair-changes')!;
let recoveringSavedPair = false;
let savedDraftUnreadable = false;
let storageFailure: 'read' | 'write' | null = null;
let loadedDraft: string | null = null;
const conflict = document.querySelector<HTMLElement>('#draft-conflict')!;
const keepEdits = document.querySelector<HTMLButtonElement>('#keep-edits')!;
const conflictDetail = document.querySelector<HTMLElement>('#conflict-detail')!;
keepEdits.addEventListener('click', () => downloadButton.click());

function checkDraft(focus = false) {
 const stored = localStorage.getItem(key);
 if (storageFailure === 'read') storageFailure = null;
 conflict.hidden = stored === loadedDraft;
 if (!conflict.hidden) {
  if (recoveringSavedPair) dismissImport();
  const title = savedInitDraftTitle(stored);
  conflictDetail.textContent = stored === null ? 'The saved copy was removed.' :
   title ? 'The saved copy is now “' + title + '”. Your edits are still here.' :
   'The saved copy could not be read. Your edits are still here.';
  if (focus) conflict.focus();
 }
 updateDraftStatus();
 return conflict.hidden;
}

function refreshDraft() {
 try { checkDraft(); } catch { if (!storageFailure) storageFailure = 'read'; updateDraftStatus(); }
}
window.addEventListener('storage', event => {
 if (event.key === key || event.key === null) refreshDraft();
});

// Read again inside the lock. Another tab may have saved before the storage event arrived.
async function changeDraft(change: () => void) {
 const expected = revision;
 const apply = () => {
  if (expected === revision && checkDraft(true)) change();
 };
 try {
  if (navigator.locks) await navigator.locks.request(key, apply);
  else apply();
 } catch {
  storageFailure = 'write';
  updateDraftStatus();
  message.textContent = 'Your edits are still here. Download the spec to keep a copy.';
 }
}
let observedSnapshot='',savedSnapshot:string|null=null,revision=0,pendingImport:ReturnType<typeof validateSpec>|null=null;
let pendingWorkbench: string | null = null;
function snapshot(){return JSON.stringify({fields:Array.from(form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input:not([type=file]),textarea:not(#reference-report-json):not(#maintenance-focus):not(#maintenance-period),select')).map(control=>[control.name,control.value,'checked' in control?control.checked:null]),decisions,importedStudioSource,referenceEvidence:referenceEvidence.snapshot()});}
function updateDraftStatus(){
 keepEdits.disabled = downloadButton.disabled;
 if (storageFailure && conflict.hidden) {
  draftStatus.textContent = 'Browser storage unavailable. Download your edits to keep them.';
  return;
 }
 draftStatus.textContent=!conflict.hidden?'Another tab changed the saved draft':savedDraftUnreadable?(recoverPair.hidden?'Saved draft could not be loaded':'Your saved draft uses earlier app versions'):savedSnapshot===null?'New draft · not saved yet':savedSnapshot===snapshot()?(png||trail.value?'Settings saved. Download an editable copy to keep the picture or clues.':'Saved on this device'):'Unsaved changes';}
// The handoff changes with the draft and the assistance level, so its feedback
// belongs beside the buttons that produce it and must not outlive that content.
function clearHandoffStatus(){handoffStatus.textContent='';delete handoffStatus.dataset.state;}
let exportAttempt = 0;
function beginHandoff(text: string) {
 clearHandoffStatus();
 prompt.textContent = text;
 const attemptId = ++exportAttempt;
 const startedAt = revision;
 return () => attemptId === exportAttempt && startedAt === revision && prompt.textContent === text;
}
function dismissImport() {
 reviewedTrail=''; reviewed = undefined;
 recoveringSavedPair = false;
 pairChanges.hidden = true;
 pairChanges.replaceChildren();
 pendingImport = null;
 importReview.hidden = true;
 if (pendingWorkbench === null) return;
 try {
  if (sessionStorage.getItem(HANDOFF_KEY) === pendingWorkbench) sessionStorage.removeItem(HANDOFF_KEY);
 } catch {
  // A browser storage restriction must not prevent using or dismissing the preview.
 }
 pendingWorkbench = null;
}
function reviewCandidate(candidate: ReturnType<typeof validateSpec>, status: string, loadLabel = 'Replace current draft', summary?: string) {
 pendingImport = candidate;
 const backup = document.querySelector<HTMLButtonElement>('#backup-current')!;
 const feedback = document.querySelector<HTMLElement>('#backup-status')!;
 const page = ['hello','showcase'].includes(value('preset'));
 backup.textContent = page ? 'Keep an editable copy first' : 'Download current spec first';
 feedback.textContent = 'Unsaved edits will be replaced. Keep a private copy before loading this file.';
 backup.onclick = () => {
   if (pendingImport !== candidate) return;
   if (page) exportPage(false,true);
   else downloadButton.click();
   feedback.textContent = !page && downloadButton.disabled
     ? 'Keep the current draft and fix its highlighted fields before downloading.'
     : handoffStatus.textContent;
 };

 const names = candidate.apps.map((id: string) => id === 'media-studio' ? 'Media Studio' : appSettings[id]?.name ?? 'Hello World reference');
 const count = candidate.cards.length;
 document.querySelector('#import-summary')!.textContent = summary ??
  `${candidate.config.title} · ${names.join(' + ')} · ${count} curated ${count === 1 ? 'link' : 'links'}${candidate.projectDirection ? ' · includes creative direction' : ''}${candidate.projectDirection?.evidence ? ' · includes a reference report' : ''}${candidate.maintenance ? ` · maintenance: ${candidate.maintenance.task}` : ''}`;
 document.querySelector('#replace-import')!.textContent = loadLabel;
 importReview.hidden = false;
 message.textContent = status;
 importReview.focus();
}

function offerPairUpgrade(input: unknown, saved: boolean) {
 const upgrade = reviewPairUpgrade(input);
 if (!upgrade) return false;
 dismissImport();
 recoveringSavedPair = saved;
 const { candidate, changes } = upgrade;
 reviewCandidate(candidate, 'Review the app versions before loading your settings.', 'Load with current versions');
 const explanation = document.createElement('p');
 explanation.textContent = 'Only the app versions change. Your settings and links stay the same. Loading replaces the form without changing a live site.';
 pairChanges.append(explanation);
 for (const {id,repository,from,commit} of changes) {
  const row = document.createElement('p');
  const name = appSettings[id].name;
  if (from === commit) row.textContent = name + ' · ' + commit.slice(0,12) + ' stays the same';
  else {
   const link = document.createElement('a');
   link.href = repository + '/compare/' + from + '...' + commit;
   link.textContent = 'Compare ' + name + ' on GitHub';
   link.target = '_blank';
   link.rel = 'noopener noreferrer';
   row.append(link, ' · ' + from.slice(0,12) + ' → ' + commit.slice(0,12));
  }
  pairChanges.append(row);
 }
 pairChanges.hidden = false;
 return true;
}
recoverPair.addEventListener('click', () => {
 try {
  if (loadedDraft && checkDraft(true)) offerPairUpgrade(JSON.parse(loadedDraft), true);
 } catch (error) { report(error); }
});

function edited(){const current=snapshot();if(current===observedSnapshot)return;observedSnapshot=current;revision++;dismissImport();message.textContent='';clearHandoffStatus();updateDraftStatus();}
function saveDraft(spec:ReturnType<typeof validateSpec>){
 if (savedDraftUnreadable) {
  message.textContent = 'Your original draft is still saved. Download the current edits first, or choose Start a fresh draft to explicitly discard the unreadable draft.';
  return;
 }
 void changeDraft(() => {
  const raw = JSON.stringify(spec);
  localStorage.setItem(key, raw);
  storageFailure = null;
  loadedDraft = raw;
  savedSnapshot = snapshot();
  revision++;
  dismissImport();
  updateDraftStatus();
  message.textContent = 'Draft saved on this device. Nothing was deployed.';
 });
}
function renderBuildPlan(s:ReturnType<typeof validateSpec>){
 document.dispatchEvent(new Event("init-destination-reset"));
 const section=document.querySelector<HTMLElement>('#build-plan-section');if(!section)return;
 const steps=buildRecipe(s);section.hidden=steps.length===0;if(!steps.length)return;
 const list=document.querySelector<HTMLElement>('#build-plan')!;list.replaceChildren();
 const pair=s.preset==='composition';
 document.querySelector<HTMLElement>('#pair-release-note')!.hidden=!pair;
 const plan=document.querySelector<HTMLElement>('#release-plan')!;
 const destination=pair?document.querySelector<HTMLDetailsElement>('#pair-release-steps')!:section;
 if(plan.parentElement!==destination)destination.append(plan);
 for(const step of steps){
  const item=document.createElement('li');item.dataset.actor=step.actor;
  const actor=document.createElement('span');actor.className='plan-actor';actor.textContent=step.actor==='human'?'You':'Your agent';
  const body=document.createElement('span');body.className='plan-step';
  const title=document.createElement('strong');title.textContent=step.title;
  body.append(title);
  // The agent already has the full detail in the copied handoff. A person only
  // needs the steps they have to take themselves.
  if(step.actor==='human'){const detail=document.createElement('span');detail.textContent=step.detail;body.append(detail);}
  item.append(actor,body);list.append(item);
 }
 const human=humanOnlyActions(s);
 document.querySelector('#build-plan-human')!.textContent=(pair?'For a separate release, only you can ':'Only you can ')+human.join('; ')+'. Your agent runs everything else and reports what actually reached production.';
}
function report(error:unknown){message.textContent=error instanceof Error?error.message:String(error);}
function row(title='',url=''){const wrap=document.createElement('div');wrap.className='repeat-row';const l1=document.createElement('label');l1.textContent='Card title';const a=document.createElement('input');a.name='card-title';a.maxLength=100;a.required=true;a.value=title;l1.append(a);const l2=document.createElement('label');l2.textContent='HTTPS destination';const b=document.createElement('input');b.name='card-url';b.type='url';b.required=true;b.value=url;l2.append(b);const remove=document.createElement('button');remove.type='button';remove.className='secondary';remove.textContent='Remove';remove.onclick=()=>{wrap.remove();edited();show();previewRecommendation();};wrap.append(l1,l2,remove);document.querySelector('#card-rows')!.append(wrap);}
function value(name:string){return (form.elements.namedItem(name) as HTMLInputElement).value;}
function referenceField(row: Element, key: keyof ProjectReference) {
 return row.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[data-reference="${key}"]`)!;
}

function readProjectDirection() {
 const direction = validateProjectDirection({
  version: projectDirectionVersion,
  voice: projectVoice.value,
  visual: projectVisual.value,
  references: Array.from(referenceRows.children, row => ({
   source: referenceField(row, 'source').value,
   status: referenceField(row, 'status').value,
   decision: referenceField(row, 'decision').value,
   usage: referenceField(row, 'usage').value,
  })),
 }, validText);
 if (!direction) return undefined;
 const evidence = referenceEvidence.forReferences(direction.references);
 return evidence ? {...direction, evidence} : direction;
}

function updateReferenceButton() {
 addReference.disabled = referenceRows.childElementCount >= maxProjectReferences;
}

function addReferenceRow(reference?: ProjectReference) {
 const row = referenceTemplate.content.firstElementChild!.cloneNode(true) as HTMLFieldSetElement;
 if (reference) {
  referenceField(row, 'source').value = reference.source;
  referenceField(row, 'status').value = reference.status;
  referenceField(row, 'decision').value = reference.decision;
  referenceField(row, 'usage').value = reference.usage ?? '';
 }
 row.querySelector('[data-remove-reference]')!.addEventListener('click', () => {
  const adjacent = row.nextElementSibling ?? row.previousElementSibling;
  row.remove();
  updateReferenceButton();
  (adjacent ? referenceField(adjacent, 'source') : addReference).focus();
  edited();
  show();
  previewRecommendation();
 });
 referenceRows.append(row);
 updateReferenceButton();
 return row;
}

function fillProjectDirection(direction?: ProjectDirection) {
 projectVoice.value = direction?.voice ?? '';
 projectVisual.value = direction?.visual ?? '';
 referenceRows.replaceChildren();
 direction?.references.forEach(addReferenceRow);
 directionPanel.open = Boolean(direction);
 referenceEvidence.replace(direction?.evidence, direction?.references ?? []);
 updateReferenceButton();
}

function renderProjectDirection(direction?: ProjectDirection) {
 const panel = document.querySelector<HTMLElement>('#project-direction-preview')!;
 const list = document.querySelector('#project-direction-summary')!;
 panel.hidden = !direction;
 list.replaceChildren();
 if (!direction) return;
 const rows: readonly (readonly [string, string | undefined])[] = [
  ['Writing voice', direction.voice],
  ['Visual direction', direction.visual],
  ['Reference report', direction.evidence ? `Attached · ${direction.evidence.agent.name} · ${direction.evidence.results.length} checked or attempted` : undefined],
  ...direction.references.map(reference => [
   reference.source,
   `${{selected: 'Selected', exploratory: 'Explore first', rejected: 'Leave out'}[reference.status]} · ${reference.decision}${reference.usage ? ` · ${reference.usage}` : ''}`,
  ] as const),
 ];
 for (const [label, text] of rows) {
  if (!text) continue;
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = text;
  list.append(term, detail);
 }
}

function read(preset=value('preset')){const selected=presets[preset].apps;const separate:Record<string,Record<string,string>>={};for(const id of selected){const toggle=form.querySelector<HTMLInputElement>(`[data-separate-settings="${id}"]`);if(toggle?.checked)separate[id]=Object.fromEntries(Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>(`[data-app-fields="${id}"] [data-app-field]`)).map(control=>[control.dataset.appField!,control.value]));}const cards=Array.from(document.querySelectorAll('.repeat-row')).map(el=>({title:el.querySelector<HTMLInputElement>('[name=card-title]')!.value,url:el.querySelector<HTMLInputElement>('[name=card-url]')!.value}));return validateSpec({version:specVersion,sources:preset==='media-studio'&&importedStudioSource?[importedStudioSource]:selectedSources(selected),appSettings:separate,projectDirection:readProjectDirection(),deviceTarget:value('deviceTarget'),preset,config:{title:value('title'),intro:value('intro'),theme:value('theme'),layout:value('layout')},privacy:'review-first',deployment:{mode:value('target'),hostname:value('hostname')},delivery:{profile:value('deliveryProfile'),runner:value('deliveryProfile')==='existing-runner'?value('deliveryRunner'):''},maintenance:value('maintenanceTask')?{task:value('maintenanceTask'),scope:value('maintenanceScope')||'assess',journey:value('maintenanceTask')==='health'?value('maintenanceJourney')||undefined:undefined,revision:maintenanceRevision}:undefined,mediaStudio:preset==='media-studio'?{version:mediaStudioRevision,focus:value('mediaFocus'),imageModel:value('mediaImageModel'),videoModel:value('mediaVideoModel'),audioModel:value('mediaAudioModel'),audioSeconds:Number(value('mediaAudioSeconds')||'15'),aspect:value('mediaAspect'),durationSeconds:Number(value('mediaDuration')||'6'),projectName:value('mediaProjectName')}:undefined,cards,decisions});}
function conditions(){
 const p=value('preset');const selected=presets[p].apps;const hasSettings=Object.keys(appSettings).some(id=>selected.includes(id));const media=p==='media-studio';const mediaField=document.querySelector<HTMLFieldSetElement>('#media-studio-field')!;mediaField.hidden=!media;for(const control of mediaField.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea'))control.disabled=!media;if(media){const video=form.elements.namedItem('mediaVideoModel') as HTMLSelectElement;const durations=(mediaVideoDurations[video.value]??[6,10]).map(String);const length=form.elements.namedItem('mediaDuration') as HTMLSelectElement;const previous=length.value;length.replaceChildren(...durations.map(value=>new Option(value+' seconds',value)));length.value=durations.includes(previous)?previous:durations[0];}document.querySelector<HTMLElement>('#app-settings')!.hidden=!hasSettings;for(const id of Object.keys(appSettings)){const group=form.querySelector<HTMLElement>(`[data-app-settings="${id}"]`)!;const toggle=form.querySelector<HTMLInputElement>(`[data-separate-settings="${id}"]`)!;const fields=form.querySelector<HTMLFieldSetElement>(`[data-app-fields="${id}"]`)!;group.hidden=!selected.includes(id);toggle.disabled=group.hidden;fields.hidden=group.hidden||!toggle.checked;fields.disabled=fields.hidden;}const hasCards=['composition','showcase'].includes(p),hasHostname=value('target')==='existing-domain';
 const device = value('deviceTarget');
 const guide = document.querySelector<HTMLElement>('[data-device-guide]')!;
 guide.textContent = device === 'unknown' ? 'Here’s what you can try in the current examples.' :
   device === 'both' ? 'Try the same task on a phone and a desktop. Check what you can take between them.' :
   device === 'desktop' ? 'Check keyboard and pointer controls. Give phone visitors a link they can open later.' :
   'Try the main task by touch, including saving and reopening your work.';
 for(const example of form.querySelectorAll<HTMLElement>('[data-device-app]')){
   example.hidden = !selected.includes(example.dataset.deviceApp!);
   for(const check of example.querySelectorAll<HTMLElement>('[data-check-target]')){
     check.hidden = device === 'unknown' || (device !== 'both' && check.dataset.checkTarget !== 'both' && device !== check.dataset.checkTarget);
   }
 }
 document.querySelector<HTMLElement>('#layout-label')!.hidden=p==='hello'||media;
 (form.elements.namedItem('layout') as HTMLSelectElement).disabled=p==='hello'||media;
 const cards=document.querySelector<HTMLFieldSetElement>('#cards-field')!;cards.hidden=!hasCards;cards.disabled=!hasCards;
 document.querySelector<HTMLElement>('#privacy')!.hidden=!['composition','guestbook'].includes(p);
 document.querySelector<HTMLElement>('#hostname-label')!.hidden=!hasHostname;
 const hostname=form.elements.namedItem('hostname') as HTMLInputElement;hostname.disabled=!hasHostname;hostname.required=hasHostname;
 document.querySelector('#target-help')!.textContent=value('target')==='new-domain'?'A new domain requires explicit owner purchase approval. This choice only explores that path.':'The agent verifies ownership, DNS and HTTPS before claiming readiness.';
 const existingRunner=value('deliveryProfile')==='existing-runner';
 document.querySelector<HTMLElement>('#delivery-runner-label')!.hidden=!existingRunner;
 const runner=form.elements.namedItem('deliveryRunner') as HTMLSelectElement;runner.disabled=!existingRunner;
 const profile = value('deliveryProfile') as DeliveryProfile;
 const workflow = deliveryWorkflow(profile);
 document.querySelector('#delivery-help')!.textContent = deliveryModes[profile].help;
 workflowPanel.hidden = !workflow;
 document.querySelector('#delivery-workflow-path')!.textContent = workflow?.path ?? '';
 const maintenance=value('maintenanceTask');
 document.querySelector<HTMLElement>('#maintenance-scope-label')!.hidden=!maintenance;
 (form.elements.namedItem('maintenanceScope') as HTMLSelectElement).disabled=!maintenance;
 maintenancePrompt.update();
}
function show(save=false){
 try {
  referenceEvidence.update(readProjectDirection()?.references ?? []);
 } catch {
  referenceEvidence.update([]);
 }
 try{conditions();const s=read();document.getElementById('init-identity')!.hidden=s.preset!=='showcase';document.getElementById('pocket-page')!.hidden = !['hello','showcase'].includes(s.preset);
 const estimate=document.querySelector<HTMLAnchorElement>('#estimate-cost');
 if(estimate)estimate.href='/cloudflare?recipe='+encodeURIComponent(s.preset==='media-studio'?'studio':s.preset==='hello'?'static':s.preset)+'#recipe';
 renderBuildPlan(s);renderAppPreview(s);renderProjectDirection(s.projectDirection);validationMessage.textContent='';document.querySelector('#preview-caption')!.textContent='Layout preview · sample content';for(const button of exportButtons)button.disabled=false;document.querySelector('#preview-title')!.textContent=s.config.title;document.querySelector('#preview-intro')!.textContent=s.config.intro;document.querySelector('#preview-apps')!.textContent=s.apps.map((id:string)=>id==='media-studio'?'Media Studio':appSettings[id]?.name??'Hello World reference').join(' + ');const preview=document.querySelector('#preview-settings')!;preview.replaceChildren();for(const id of s.apps.filter((id:string)=>Object.hasOwn(appSettings,id))){const c=appConfiguration(s,id),section=document.createElement('section'),heading=document.createElement('h3'),text=document.createElement('p'),appearance=document.createElement('p');heading.textContent=appSettings[id].name;text.textContent=c.title+(c.intro?' — '+c.intro:'');appearance.className='small';appearance.textContent=c.theme+' · '+c.layout+(s.appSettings[id]?' · separate settings':' · shared settings');section.append(heading,text,appearance);preview.append(section);}const deliveryNote=document.createElement('p');deliveryNote.className='small';deliveryNote.textContent='Project checks · '+(s.delivery.profile==='existing-runner'?deliveryModes['existing-runner'].label+' ('+s.delivery.runner+')':deliveryModes[s.delivery.profile].label);preview.append(deliveryNote);const maintenanceNote=document.createElement('p');maintenanceNote.className='small';maintenanceNote.textContent=s.maintenance?'Maintenance · '+s.maintenance.task+' · '+s.maintenance.scope+' · revision '+s.maintenance.revision:'Maintenance · no task selected';preview.append(maintenanceNote);if(s.mediaStudio){const mediaNote=document.createElement('p');mediaNote.className='small';mediaNote.textContent='Media Studio · '+s.mediaStudio.imageModel+' still · '+s.mediaStudio.videoModel+' video · '+s.mediaStudio.audioModel+' sound · '+s.mediaStudio.aspect+' · '+s.mediaStudio.durationSeconds+'s clips · '+s.mediaStudio.audioSeconds+'s sound · fal-backed generation and provider renders need the studio’s own funded fal.ai key; compatible browsers can render saved storyboards on-device';preview.append(mediaNote);}document.querySelector('#spec')!.textContent=JSON.stringify(s,null,2);document.querySelector('#prompt')!.textContent=initAgentHandoff(s);if(save)saveDraft(s);updateDraftStatus();}catch(e){document.querySelector('#spec')!.textContent='Complete the current fields before exporting.';document.querySelector('#prompt')!.textContent='Complete the current fields before copying a handoff.';for(const button of exportButtons)button.disabled=true;document.querySelector('#preview-caption')!.textContent='Preview paused · last valid draft';validationMessage.textContent=(e instanceof Error?e.message:String(e))+'. The last valid preview stays visible while you finish editing.';updateDraftStatus();}}

function fill(input:unknown){const recovery=mediaStudioRecovery(input);const s=validateSpec(input);maintenancePrompt.clear();importedStudioSource=s.sources.find(source=>source.id==='media-studio');fillProjectDirection(s.projectDirection);displayedPreset=s.preset;const media=s.mediaStudio??defaultMediaStudio(s.config);for(const [name,v] of Object.entries({...s.config,preset:s.preset,deviceTarget:s.deviceTarget??'unknown',target:s.deployment.mode,hostname:s.deployment.hostname,deliveryProfile:s.delivery.profile,deliveryRunner:s.delivery.runner||'jenkins',maintenanceTask:s.maintenance?.task??'',maintenanceScope:s.maintenance?.scope??'assess',maintenanceJourney:s.maintenance?.journey??'',mediaProjectName:media.projectName,mediaFocus:media.focus,mediaImageModel:media.imageModel,mediaVideoModel:media.videoModel,mediaAudioModel:media.audioModel,mediaAudioSeconds:String(media.audioSeconds),mediaAspect:media.aspect,mediaDuration:String(media.durationSeconds)}))(form.elements.namedItem(name) as HTMLInputElement).value=String(v);document.querySelector('#card-rows')!.replaceChildren();s.cards.forEach((c:any)=>row(c.title,c.url));for(const id of Object.keys(appSettings)){const toggle=form.querySelector<HTMLInputElement>(`[data-separate-settings="${id}"]`)!;toggle.checked=Object.hasOwn(s.appSettings,id);delete toggle.dataset.initialised;const fields=form.querySelector<HTMLFieldSetElement>(`[data-app-fields="${id}"]`)!;for(const control of fields.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('[data-app-field]'))control.value=s.appSettings[id]?.[control.dataset.appField!]??s.config[control.dataset.appField as keyof typeof s.config]??'';if(toggle.checked)toggle.dataset.initialised='true';}decisions=s.decisions;const recoveryNode=document.querySelector<HTMLElement>('#media-recovery');if(recoveryNode){recoveryNode.hidden=!recovery;recoveryNode.textContent=recovery;}if(decisions.target==='existing-domain'&&s.deployment.mode==='preview')(form.elements.namedItem('target') as HTMLInputElement).value='existing-domain';show();}
const recommendationRoot=document.querySelector<HTMLElement>('[data-init-recommendation]')!;
const goal=recommendationRoot.querySelector<HTMLSelectElement>('[data-recommendation-goal]')!;
const useGoal=recommendationRoot.querySelector<HTMLButtonElement>('[data-recommendation-use]')!;
function candidateStartingPoint(id:string){
 const next=recommendationSpec(read(),id),retained=read(id);
 return validateSpec({...next,appSettings:retained.appSettings,cards:retained.cards,config:{...next.config,layout:retained.config.layout}});
}
function previewRecommendation(){
 const meta=presetRecommendation(goal.value);recommendationRoot.querySelector('[data-recommendation-reason]')!.textContent=meta.reason;recommendationRoot.querySelector('[data-recommendation-limit]')!.textContent=meta.limitation;
 const sources=recommendationRoot.querySelector('[data-recommendation-sources]')!;sources.replaceChildren();
 if(!meta.sources.length){const p=document.createElement('p');p.className='small';p.textContent='The Hello adapter checks the actual maintained source and selected owned repository. The agent verifies that source and target before applying these three fields.';sources.append(p);}
 for(const source of meta.sources){const p=document.createElement('p'),a=document.createElement('a'),revision=document.createElement('code');a.href=source.repository+'/tree/'+source.commit;a.textContent=source.id;revision.textContent=source.commit;p.append(a,document.createElement('br'),revision);sources.append(p);}
 const preview=recommendationRoot.querySelector('[data-recommendation-preview]')!;preview.replaceChildren();
 try{renderAppPreview(candidateStartingPoint(goal.value),preview);useGoal.disabled=false;recommendationRoot.querySelector('[data-recommendation-message]')!.textContent='Preview only. Use this starting point to change the draft.';}
 catch{useGoal.disabled=true;recommendationRoot.querySelector('[data-recommendation-message]')!.textContent='Complete the current app fields before previewing or applying a different starting point. Your entries are preserved.';}
}
function applyStartingPoint(id:string){
 const next=candidateStartingPoint(id);(form.elements.namedItem('preset') as HTMLSelectElement).value=next.preset;
 (form.elements.namedItem('title') as HTMLInputElement).value=next.config.title;(form.elements.namedItem('intro') as HTMLTextAreaElement).value=next.config.intro;if(next.mediaStudio){const media=next.mediaStudio;for(const [name,value] of Object.entries({mediaProjectName:media.projectName,mediaFocus:media.focus,mediaImageModel:media.imageModel,mediaVideoModel:media.videoModel,mediaAudioModel:media.audioModel,mediaAudioSeconds:String(media.audioSeconds),mediaAspect:media.aspect,mediaDuration:String(media.durationSeconds)}))(form.elements.namedItem(name) as HTMLInputElement).value=value;}
 decisions=next.decisions;importedStudioSource=undefined;displayedPreset=next.preset;goal.value=next.preset;edited();show();previewRecommendation();message.textContent='Starting point changed. Your draft has not been saved or deployed.';
}
goal.disabled=false;goal.addEventListener('change',previewRecommendation);useGoal.addEventListener('click',()=>{try{applyStartingPoint(goal.value);}catch(e){report(e);}});
window.addEventListener('composer:assistance-choice',()=>{
 exportAttempt++;
 try { prompt.textContent = initAgentHandoff(read()); } catch {}
 clearHandoffStatus();
 previewRecommendation();
});
form.addEventListener('input',event=>{if(['reference-report-json','maintenance-focus','maintenance-period'].includes((event.target as HTMLElement).id))return;edited();show();previewRecommendation();});form.addEventListener('change',event=>{if(event.target===importInput||['maintenance-focus','maintenance-period'].includes((event.target as HTMLElement).id))return;edited();previewRecommendation();});
try{const saved=localStorage.getItem(key);loadedDraft=saved;if(saved!==null){savedDraftUnreadable=true;
 const stored=JSON.parse(saved);
 if (reviewPairUpgrade(stored)) recoverPair.hidden=false;
 else {fill(stored);savedSnapshot=snapshot();savedDraftUnreadable=false;}}else{const choice=localStorage.getItem(setupPreferenceKey);if(choice){const preference=validateSetupPreferences(JSON.parse(choice));(form.elements.namedItem('target') as HTMLSelectElement).value=preference.destination;(form.elements.namedItem('hostname') as HTMLInputElement).value=preference.hostname;}}}catch(e){report(e);}
window.addEventListener('pageshow',()=>{show();previewRecommendation();refreshDraft();});
for(const id of Object.keys(appSettings)){const toggle=form.querySelector<HTMLInputElement>(`[data-separate-settings="${id}"]`)!;toggle.addEventListener('change',()=>{if(toggle.checked&&!toggle.dataset.initialised){for(const control of form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>(`[data-app-fields="${id}"] [data-app-field]`))control.value=(form.elements.namedItem(control.dataset.appField!) as HTMLInputElement|null)?.value??appSettings[id].fields.find(field=>field.key===control.dataset.appField)?.default??'';toggle.dataset.initialised='true';}show();});form.querySelector(`[data-app-defaults="${id}"]`)!.addEventListener('click',()=>{for(const field of appSettings[id].fields)(form.elements.namedItem(id+'-'+field.key) as HTMLInputElement).value=field.default??value(field.key);edited();show();previewRecommendation();});}
addReference.addEventListener('click', () => {
 const row = addReferenceRow();
 referenceField(row, 'source').focus();
 edited();
 show();
 previewRecommendation();
});
form.addEventListener('submit',e=>{e.preventDefault();show(true);});form.addEventListener('change',()=>show());form.querySelector('[name=preset]')!.addEventListener('change',()=>{const next=value('preset');(form.elements.namedItem('preset') as HTMLSelectElement).value=displayedPreset;try{applyStartingPoint(next);}catch(e){report(e);}});document.querySelector('#add-card')!.addEventListener('click',()=>{if(document.querySelectorAll('.repeat-row').length<8){row();edited();show();previewRecommendation();}else report('Eight cards is the supported limit.');});document.querySelector('#reset')!.addEventListener('click',()=>{
 if (!conflict.hidden) { conflict.focus(); return; }
 if(!confirm('Discard the current and saved draft on this device?'))return;
 void changeDraft(() => {
 localStorage.removeItem(key);
 storageFailure = null;
 loadedDraft = null;
 revision++;dismissImport();savedDraftUnreadable=false;recoverPair.hidden=true;form.reset();setTrail();changePicture();fillProjectDirection();for(const toggle of form.querySelectorAll<HTMLInputElement>('[data-separate-settings]'))delete toggle.dataset.initialised;decisions={};importedStudioSource=undefined;savedSnapshot=null;document.querySelector('#card-rows')!.replaceChildren();displayedPreset=value('preset');goal.value=displayedPreset;edited();show();previewRecommendation();
 });
});
copyButton.addEventListener('click', async () => {
 let text:string;try{text=initAgentHandoff(read());}catch(e){handoffStatus.dataset.state='manual';handoffStatus.textContent=(e instanceof Error?e.message:String(e))+' Nothing was copied.';return;}
 // The visible handoff is the source of truth: what a person can select here is
 // exactly what this write puts on the clipboard. An edit or a newer copy while
 // the write is pending retires this result, so an old settlement cannot report
 // success for a handoff that is no longer shown.
 const current = beginHandoff(text);
 try{await navigator.clipboard.writeText(text);if(!current())return;handoffStatus.dataset.state='copied';handoffStatus.textContent='Handoff copied. Paste it into your coding agent in the authorised project.';}
 catch{if(!current())return;prompt.closest('details')!.open=true;prompt.focus();const range=document.createRange();range.selectNodeContents(prompt);const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);handoffStatus.dataset.state='manual';handoffStatus.textContent='Clipboard access failed. The handoff is selected below; copy it using your browser.';}
});
let sharing = false;
shareButton.addEventListener('click', async () => {
 if (shareButton.hidden || shareButton.disabled || sharing) return;
 let text: string;
 try { text = initAgentHandoff(read()); }
 catch { handoffStatus.textContent = 'Complete the current fields before sharing.'; return; }
 const current = beginHandoff(text);
 const data = { text };
 sharing = true;
 shareButton.setAttribute('aria-disabled', 'true');
 try {
  if (navigator.canShare && !navigator.canShare(data)) throw new Error('Text sharing is unavailable');
  await navigator.share(data);
  if (current()) handoffStatus.textContent = 'Check your agent conversation for the full handoff.';
 } catch (error) {
  if (current()) handoffStatus.textContent = error instanceof DOMException && error.name === 'AbortError'
   ? 'You can try sharing again, or copy the handoff.'
   : 'This device couldn’t share the handoff. Copy it instead.';
 } finally {
  sharing = false;
  shareButton.removeAttribute('aria-disabled');
 }
});
workflowButton.addEventListener('click', () => {
 const workflow = deliveryWorkflow(value('deliveryProfile'));
 if (!workflow) return;
 const link = document.createElement('a');
 const url = URL.createObjectURL(new Blob([workflow.yaml], { type: 'application/yaml' }));
 link.href = url;
 link.download = 'maestro-checks.yml';
 link.click();
 setTimeout(() => URL.revokeObjectURL(url), 0);
});
document.querySelector('#page-close')!.addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>dialog.querySelector('iframe')!.removeAttribute('srcdoc'));
const editableFormat='init.editable/1';
function pageCopy(spec:ReturnType<typeof read>,editable:boolean) {
 if(loadingPicture) throw Error('Wait for the picture preview.');
 const picture = png ? {png,alt:alt.value} : undefined;
 const html = spec.preset === 'hello'
   ? pocketPage(spec.config, [], picture, trail.value)
   : pocketPage(appConfiguration(spec, 'showcase'), spec.cards, picture, trail.value);
 if(html.length-(picture?.png.length??0)>65536)throw Error('Shorten the page links or clues before downloading.');
 const file=editable
   ? new Blob([JSON.stringify({format:editableFormat,spec,picture,trail:trail.value})],{type:'application/json'})
   : new Blob([html],{type:'text/html;charset=utf-8'});
 if(file.size>4900000 || (editable && new Blob([JSON.stringify(spec)]).size>65536))
   throw Error('Use a smaller picture or shorten your project notes.');
 return {file,html};
}
function exportPage(preview:boolean, editable=false) {
 pageError.textContent='';
 exportAttempt++;
 clearHandoffStatus();
 try {
  const spec = read();
  if (spec.preset !== 'hello' && spec.preset !== 'showcase') return;
  const {file,html}=pageCopy(spec,editable);
  if(preview){
   dialog.querySelector('iframe')!.srcdoc=html;
   dialog.showModal();
   return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = editable ? 'my-editable-page.json' : 'my-page.html';
  try {
   link.click();
   handoffStatus.textContent = editable ? 'Import my-editable-page.json in Init to resume. Keep it private.' : 'Open my-page.html in your browser to check it before sharing. Nothing was published.';
  } finally {
   window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
 } catch (error) {
  pageError.textContent = handoffStatus.textContent = 'Could not prepare the page. ' + (error instanceof Error ? error.message : String(error));
 }
}
editableButton.addEventListener('click',()=>exportPage(false,true));
pageButton.addEventListener('click',()=>exportPage(false));
tryPage.addEventListener('click',()=>exportPage(true));
downloadButton.addEventListener('click', () => {
 exportAttempt++;
 clearHandoffStatus();
 try {
  const spec = read();
  const url = URL.createObjectURL(new Blob([JSON.stringify(spec, null, 2)], {type: 'application/json'}));
  try {
   const link = document.createElement('a');
   link.href = url;
   link.download = 'app-composer-spec.json';
   link.click();
   handoffStatus.textContent = 'Download requested. Look for app-composer-spec.json in your browser’s downloads.';
  } finally {
   window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
 } catch (error) {
  handoffStatus.textContent = 'Could not prepare the download. ' + (error instanceof Error ? error.message : String(error));
 }
});
importInput.addEventListener('change',async()=>{
 const file=importInput.files?.[0];if(!file)return;importInput.value='';
 await reviewFile({kind:'upload',file});
});
bindVersions(()=>{
 const spec=read();
 const page=['hello','showcase'].includes(spec.preset);
 const file=page ? pageCopy(spec,true).file : new Blob([JSON.stringify(spec)],{type:'application/json'});
 if(!page && file.size>65536)throw Error('Shorten your project notes to fit a 64 KB spec.');
 return {title:spec.config.title,file};
},reviewFile);
type ReviewSource = {kind:'upload';file:Blob} | SavedVersion;
async function reviewFile(source:ReviewSource) {
 const selectedRevision=++revision;dismissImport();message.textContent='Reading the selected spec…';
 try{
  const file=source.kind==='upload' ? source.file : await source.read(()=>selectedRevision===revision);
  if(selectedRevision!==revision)return;
  if(!file){message.textContent='';return;}
  if(file.size>4900000)throw Error('Choose an Init file up to 4.9 MB.');
  const text=await file.text();
  if(selectedRevision!==revision)return;
  const isPage=text.startsWith('<!doctype html>');
  let copy;
  if(!isPage){
   try{copy=JSON.parse(text);}catch{throw Error('This file is not valid JSON. Choose an original download.');}
  }
  if (isPage || copy?.format!==undefined) {
   let project:ReturnType<typeof validateSpec>|undefined;
   if (!isPage) {
    if(copy.format!==editableFormat || typeof copy.trail!=='string' ||
       Object.keys(copy).some(k=>!['format','spec','picture','trail'].includes(k)) ||
       new Blob([JSON.stringify(copy.spec)]).size>65536 ||
       (copy.picture!==undefined && (typeof copy.picture?.png!=='string' || typeof copy.picture.alt!=='string')))
      throw Error('Choose the original editable copy from Init.');
    const checked=validateSpec(copy.spec);
    if(!['hello','showcase'].includes(checked.preset))throw Error('Choose a Hello or Linkarooie page.');
    project=checked;
   }
   // Rebuild from validated visitor fields. Never interpret imported markup as a document.
   const content=project ? pocketPage(
     project.preset==='hello' ? project.config : appConfiguration(project,'showcase'),
     project.preset==='hello' ? [] : project.cards,copy.picture,copy.trail) : text;
   const {config,cards,picture,trail:clues} = recoverPocketPage(content);
   if(picture) {
    const preview=document.createElement('canvas');
    const bytes=Uint8Array.from(atob(picture.png.split(',')[1]),c=>c.charCodeAt(0));
    const header=new DataView(bytes.buffer);
    if(bytes.length<24 || header.getUint32(16)>900 || header.getUint32(20)>900)
     throw Error('Choose the original HTML page downloaded from Init.');
    const data=await drawPicture(new Blob([bytes],{type:'image/png'}),preview);
    if(selectedRevision!==revision)return;
    reviewed={canvas:preview,png:data,alt:picture.alt};
   }
   reviewedTrail=project ? copy.trail : clues??'';
   const preset = cards.length ? 'showcase' : 'hello';
   const apps = presets[preset].apps;
   const restored = project ?? validateSpec({...firstSignalStarter, preset, apps, config:{...config,layout:'grid'}, cards,
    sources:selectedSources(apps), decisions:{goal:preset}});
   reviewCandidate(restored, 'Check this page before loading it.', project ? 'Load editable copy' : 'Load page',
    [config.title, config.intro, ...(clues ? [clues.split('\n').filter(Boolean).length + ' clues with answers'] : []), ...(picture ? [picture.alt || "Includes a decorative picture"] : []), ...cards.map(c=>c.title+' → '+c.url),
     project ? [project.preset==='hello'?'Hello':'Linkarooie',project.deployment.mode,project.deployment.hostname,project.delivery.profile,project.delivery.runner,project.projectDirection?'Includes creative direction':'',project.maintenance?.task,'Loading does not deploy or save.'].filter(Boolean).join(' · ') : 'Preview only. Project settings stay out of the HTML file.'].join(' · '));
   importReview.scrollIntoView({block:'center',behavior:'instant'});
   return;
  }
  if(file.size>65536)throw Error('Choose a spec up to 64 KB or an original Init download.');
  const spec:unknown=copy;
  // Hello exports only the three editable fields. Never inherit deployment or delivery from the file.
  if (spec && typeof spec === 'object' && !Array.isArray(spec) && !('version' in spec)) {
   if (!('title' in spec && 'intro' in spec && 'theme' in spec) || Object.keys(spec).length !== 3) {
    throw new Error('Choose a saved spec or a Hello config.json containing only title, intro and theme.');
   }
   const candidate = validateSpec({
    ...firstSignalStarter,
    config: {title: spec.title, intro: spec.intro, theme: spec.theme},
    deployment: {mode: 'preview', hostname: ''},
    delivery: {profile: 'local', runner: ''},
   });
   const {title, intro, theme} = candidate.config;
   reviewCandidate(candidate, 'Check your Hello greeting before loading it.', 'Load greeting',
    `${title} · Hello · ${theme === 'midnight' ? 'Midnight' : 'Daylight'} · Preview only. ${intro}`);
  } else {
   if (!offerPairUpgrade(spec,false)) reviewCandidate(validateSpec(spec), 'Spec checked. Review it before replacing your current draft.');
  }
  // WebKit can leave the file input in view even after focus moves to the review.
  importReview.scrollIntoView({block: 'center', behavior: 'instant'});
 }catch(e){if(selectedRevision===revision)report(e);}
}
document.querySelector('#replace-import')!.addEventListener('click',()=>{
 if(!pendingImport)return;
 if(recoveringSavedPair){
  try { if(!checkDraft(true))return; } catch(error){report(error);return;}
  savedDraftUnreadable=false;
  recoverPair.hidden=true;
 }
 const candidate=pendingImport;const photo=reviewed;const clues=reviewedTrail;revision++;dismissImport();fill(candidate);setTrail(clues);changePicture(photo);goal.value=value('preset');edited();show();previewRecommendation();message.textContent=clues||photo?'Download an editable copy to keep the settings, clues and picture.':'Draft loaded into the form. Choose Save draft to keep it on this device.';(form.elements.namedItem('title') as HTMLInputElement).focus();
});
document.querySelector('#cancel-import')!.addEventListener('click',()=>{revision++;dismissImport();message.textContent='Kept your current draft.';importInput.focus();});
show();
observedSnapshot=snapshot();
// A demo link selects the recommendation only. Saved work changes after Use.
goal.value=initialRecommendation(location.search,value('preset'));
previewRecommendation();

// A linked starting point is a candidate. Only Save draft writes to storage.
const starts = new URLSearchParams(location.search).getAll('start');
const start = starts.length === 1 ? starts[0] : undefined;
if (start === 'creator-hub') {
 const candidate = validateSpec({
  version: specVersion,
  preset: 'composition',
  sources: selectedSources(presets.composition.apps),
  config: {
   title: 'Mara Quinn Studio',
   intro: 'Ceramics, work in progress and notes from the people who stop by.',
   theme: 'daylight',
   layout: 'editorial',
  },
  privacy: 'review-first',
  projectDirection: {
   version: projectDirectionVersion,
   voice: 'Write as a working ceramicist. Use plain, warm captions and concrete details about materials.',
   visual: 'Lead with finished work, then show studio notes and approved postcards. Keep photos large and typography quiet.',
   references: [
    {
     source: 'https://creator-hub.loftwah.com/',
     decision: 'Lead with featured links to the artist’s work and keep postcards in a separate section.',
     status: 'selected',
     usage: 'Use the layout as a reference. Supply your own photos and writing.',
    },
    {
     source: 'https://creator-hub-guestbook.loftwah.com/contribute',
     decision: 'Keep the contribution form short and retain owner review before publication.',
     status: 'selected',
     usage: 'Use as a workflow example.',
    },
   ],
  },
  deployment: {mode: 'preview'},
 });
 reviewCandidate(candidate, 'Review the fictional Mara Quinn Studio example before loading it.');
} else if (start === eventHubStart) {
 reviewCandidate(creatorHubEventSpec(), 'Load the event setup and add your own event details and links.', 'Load event setup');
} else if (start === 'first-signal') {
 reviewCandidate(validateSpec(firstSignalStarter), 'First signal is ready to review.', 'Load First signal');
} else if (start === 'five-minute-startup') {
 try {
  const candidate = validateSpec(JSON.parse(sessionStorage.getItem('startup-spec-v1') || 'null'));
  if (candidate.deployment.mode !== 'preview') throw Error();
  reviewCandidate(candidate, 'Review the Five-Minute Startup preview before replacing your draft.');
 } catch {
  message.textContent = 'No valid startup preview in this tab. Import a downloaded spec or return to Five-Minute Startup.';
 }
} else if (start === 'workbench') {
 try{
  const raw=sessionStorage.getItem(HANDOFF_KEY);
  if(raw){
   const candidate = validateSpec(JSON.parse(raw));
   pendingWorkbench = raw;
   reviewCandidate(candidate, 'Workbench starting point ready to review.');
  }
 }catch{message.textContent='The workbench starting point could not be validated. Your current and saved drafts are unchanged.';}
}

refreshDraft();
document.getElementById('init-wait')?.remove();
form.inert = false;
saveDraftButton.disabled = false;
