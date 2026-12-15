import {githubRepository,requireVerifiedReadiness} from './readiness-state.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {validateComposition,validateManifest,guardPromotion} from './contracts.mjs';import {validateSourceLocator,validateSourceSet,parseSourceArgument} from './source-locator.mjs';import {validateSpec} from '../src/lib/spec.mjs';
import {query} from './records.mjs';
import {configurationPlan,applyConfiguration,verifyConfigurationTarget} from './app-configuration.mjs';
import {appConfigurationPatch} from '../src/lib/app-settings.mjs';
import {parseArgs} from 'node:util';
import {stageMountedComposition} from './stage-mounted-composition.mjs';
// One reviewed date for this pin authoring run, recorded on both the sources and the lock.
const REVIEWED=new Date().toISOString().slice(0,10);
const {values: options, tokens} = parseArgs({
 args: process.argv.slice(2),
 options: {
  spec: {type: 'string'},
  candidate: {type: 'string'},
  source: {type: 'string', multiple: true},
  origin: {type: 'string', multiple: true},
  apply: {type: 'boolean'},
  'apply-settings': {type: 'boolean'},
  'plan-only': {type: 'boolean'},
  'stage-revisions': {type:'boolean'},
  'stage-mounted-record': {type: 'boolean'},
 },
 strict: true,
 allowPositionals: false,
 tokens: true,
});
if (options['stage-mounted-record'] || options['stage-revisions']) {
 if (tokens.length !== 1) throw new Error('Staging runs separately from source and settings changes.');
 await stageMountedComposition(options['stage-revisions'] === true);
 process.exit(0);
}
for (const name of ['spec', 'candidate']) {
 if (tokens.filter(token => token.kind === 'option' && token.name === name).length > 1) {
  throw new Error(`Pass --${name} once.`);
 }
}
const {apply, 'apply-settings': settingsOnly, 'plan-only': planOnly} = options;
if (settingsOnly && apply) throw new Error('Choose settings-only or composition apply, separately.');
const applying = settingsOnly || apply;
if (planOnly && (applying || options.source?.length || options.candidate !== undefined || options.origin?.length)) {
 throw new Error('--plan-only runs separately from apply and uses the checked-in source pins and app origins.');
}
const override = options.candidate?.match(/^(guestbook|showcase):([a-f0-9]{40})$/);
if (options.candidate !== undefined && !override) throw new Error('Candidate must be a known app namespace and exact commit SHA');
// An explicit source accepts an exact revision and an optional mini-app directory.
const explicit = (options.source ?? []).map(parseSourceArgument);
const origins = {};
for (const origin of options.origin ?? []) {
 const match = /^([a-z][a-z0-9-]{0,40})=(https:\/\/[a-z0-9.-]+)$/.exec(origin);
 if (!match) throw new Error('An --origin value is id=https://host');
 origins[match[1]] = match[2];
}
const spec = options.spec === undefined ? null : validateSpec(JSON.parse(readFileSync(options.spec, 'utf8')));
if (planOnly && !spec?.sources.length) throw new Error('--plan-only requires a blueprint for the pinned composition.');
if(applying){
 if(!spec)throw new Error('--apply requires a validated --spec');if(settingsOnly&&spec.cards.length)throw new Error('Settings-only preserves all cards. Apply a card specification through the separate composition path.');if(spec.preset==='hello')throw new Error('Use the independently owned Hello reference config and deployment command; this pair apply command cannot report a no-op as success.');if(spec.deployment.mode==='preview')throw new Error('Preview intent does not authorise production writes. Prepare and verify isolated app targets before applying a preview spec.');if(spec.deployment.mode==='new-domain')throw new Error('A purchase requires explicit MP authority; exploration cannot approve it');if(spec.deployment.mode==='existing-domain'&&spec.deployment.hostname!=='composer.loftwah.com')throw new Error('This operator target has not been verified');
 await currentGuard();
}
async function currentGuard(app=null){
 const git=argv=>execFileSync('git',argv,{encoding:'utf8'}).trim();
 const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'));
 const context=()=>({workspace:git(['rev-parse','--show-toplevel']),repo:githubRepository(git(['remote','get-url','origin'])),source:git(['rev-parse','HEAD']),dirty:!!git(['status','--porcelain']),account:config.account_id});
 const initial=context();requireVerifiedReadiness(JSON.parse(readFileSync('.private/readiness.json','utf8')),initial);
 if(settingsOnly){
  if(initial.repo!=='loftwah/app-composer'||git(['branch','--show-current'])!=='main'||git(['rev-parse','origin/main'])!==initial.source)throw new Error('Settings-only requires clean pushed Composer main.');
  const response=await fetch('https://composer.loftwah.com/build.json',{redirect:'error',headers:{'User-Agent':'Mozilla/5.0 (AppComposer verification)'},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('The live Composer identity could not be checked.');const live=await response.json();
  if(live.app!=='app-composer'||live.commit!==initial.source)throw new Error('Deploy and verify the selected Composer main before applying settings.');
  if(app)await verifyConfigurationTarget(app);
  const current=context();if(current.source!==initial.source||git(['branch','--show-current'])!=='main'||git(['rev-parse','origin/main'])!==initial.source)throw new Error('Composer source changed during settings verification.');
  requireVerifiedReadiness(JSON.parse(readFileSync('.private/readiness.json','utf8')),current);
 }
}
const credential=id=>{const env=process.env['COMPOSER_OWNER_TOKEN_'+id.toUpperCase().replace(/-/g,'_')];if(env?.trim())return env.trim();return readFileSync('../app-composer-'+id+'/.private/OWNER_API_TOKEN','utf8').trim();};
const pinnedLock=existsSync('composition.lock.json')?JSON.parse(readFileSync('composition.lock.json','utf8')):null;
const pinnedCommit=id=>pinnedLock?.apps?.find(value=>value.id===id)?.commit??null;
if (planOnly && spec.sources.some(source => !pinnedLock?.apps?.some(app =>
 source.id === app.id && source.repository === app.repository && source.commit === app.commit && source.manifestDigest === app.manifestDigest,
))) throw new Error('This blueprint does not match the pinned composition. Use a current composition blueprint or the standalone app guide.');
const sources=explicit.length?explicit:[{id:'guestbook',repository:'https://github.com/loftwah/app-composer-guestbook',commit:pinnedCommit('guestbook'),path:'',url:'https://guestbook.loftwah.com'},{id:'showcase',repository:'https://github.com/loftwah/app-composer-showcase',commit:pinnedCommit('showcase'),path:'',url:'https://showcase.loftwah.com'}];const apps=[];
for(const source of sources){const id=source.id;const repository=source.repository.replace('https://github.com/','');const locator=validateSourceLocator({repository:source.repository,commit:override?.[1]===id?override[2]:source.commit??execFileSync('gh',['api','repos/'+repository+'/commits/main','--hostname','github.com','--jq','.sha'],{encoding:'utf8'}).trim(),path:source.path});const commit=locator.commit;const manifestPath=locator.path?locator.path+'/app.manifest.json':'app.manifest.json';const result=execFileSync('gh',['api','repos/'+repository+'/contents/'+manifestPath+'?ref='+commit,'--hostname','github.com'],{encoding:'utf8'});const blob=JSON.parse(result);if(blob.type!=='file'||blob.encoding!=='base64')throw new Error('The selected source did not return a readable manifest');const manifest=validateManifest(JSON.parse(Buffer.from(blob.content.replace(/\n/g,''),'base64').toString()));if(manifest.id!==id||manifest.repository!==locator.repository)throw new Error('Repository identity does not match its contract');const url=origins[id]??source.url??'';const mountedResponse=await fetch('https://composer.loftwah.com/'+id+'/build.json',{headers:{'User-Agent':'Mozilla/5.0 (AppComposer verification)'},signal:AbortSignal.timeout(10000)});if(!mountedResponse.ok)throw new Error(id+' mounted source identity is unavailable');const mounted=await mountedResponse.json();if(mounted.revision!==commit)throw new Error(id+' mounted source differs from the selected composition pin');apps.push({id,repository:locator.repository,commit,url,manifest,manifestDigest:'sha256:'+createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),...(locator.path?{path:locator.path}:{})});}
validateSourceSet(apps);
if(apps.some(app=>!app.url))throw new Error('Every composed app needs its own deployed origin; pass --origin id=https://host');
validateComposition(apps.map(a=>a.manifest));
const plan = spec ? configurationPlan(spec, apps) : [];
if (planOnly) {
 const report = { state: 'plan-only', deployment: spec.deployment, applications: plan };
 writeFileSync(process.stdout.fd, JSON.stringify(report, null, 2) + '\n');
 process.exit(0);
}
if(settingsOnly){const active=JSON.parse(readFileSync('composition.lock.json','utf8'));for(const app of apps){const pinned=active.apps.find(value=>value.id===app.id);if(!pinned||['commit','manifestDigest','path'].some(key=>pinned[key]!==app[key]))throw new Error('Settings-only requires the currently pinned composition.');const mounted=await(await fetch('https://composer.loftwah.com/'+app.id+'/build.json',{headers:{'User-Agent':'Mozilla/5.0 (AppComposer verification)'},signal:AbortSignal.timeout(10000)})).json();if(mounted.revision!==app.commit)throw new Error('Mounted source differs from the selected settings contract.');}const result=await applyConfiguration(plan,{credential,beforeWrite:currentGuard});console.log('Verified configuration responses for '+result.configured.join(' + ')+'. Source pins, cards and deployment were unchanged; verify the live views.');process.exit(0);}const input={contract:1,apps,spec};const digest=createHash('sha256').update(JSON.stringify(input)).digest('hex');mkdirSync('.private/candidates',{recursive:true,mode:0o700});const file='.private/candidates/'+digest+'.json';if(!existsSync(file))writeFileSync(file,JSON.stringify({id:digest,state:'staged',...input},null,2),{mode:0o600});const active=existsSync('composition.lock.json')?JSON.parse(readFileSync('composition.lock.json','utf8')):null;if(active)guardPromotion(active,{apps},active.id);for(const a of apps)await query('INSERT INTO composer_sources(id,repository,commit_sha,manifest_json,reviewed) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET commit_sha=excluded.commit_sha,manifest_json=excluded.manifest_json,reviewed=excluded.reviewed',[a.id,a.repository,a.commit,JSON.stringify(a.manifest),REVIEWED]);await query("INSERT INTO composer_releases(id,state,manifest_json) VALUES(?,'staged',?) ON CONFLICT(id) DO NOTHING",[digest,JSON.stringify(input)]);writeFileSync('composition.lock.json',JSON.stringify({id:digest,reviewed:REVIEWED,apps},null,2));
if(apply){for(const app of apps.filter(a=>spec.apps.includes(a.id))){const token=credential(app.id);const res=await fetch(app.url+'/api/config',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'User-Agent':'Mozilla/5.0 (AppComposer verification)'},body:JSON.stringify(appConfigurationPatch(spec,app.id))});if(!res.ok)throw new Error('Configuration failed for '+app.id+': '+res.status);if(app.id==='showcase'){const previous=await fetch(app.url+'/api/export',{headers:{'Authorization':'Bearer '+token,'User-Agent':'Mozilla/5.0 (AppComposer verification)'}});if(!previous.ok)throw new Error('Could not inspect existing cards');const cards=(await previous.json()).cards;for(const c of spec.cards){if(cards.some(old=>old.title===c.title&&old.url===c.url))continue;const add=await fetch(app.url+'/api/cards',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'User-Agent':'Mozilla/5.0 (AppComposer verification)'},body:JSON.stringify({...c,description:'',status:'published'})});if(!add.ok)throw new Error('Configured card could not be published: '+add.status);}}}}
console.log('Validated pinned composition '+digest+'. No source code downloaded from the registry was executed. '+(apply?'Approved configuration applied; verify live views before claiming completion.':'Candidate staged; nothing deployed.'));
