// Operator-initiated only. A review updates evidence, never deployment inputs.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile, rename, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import lock from '../composition.lock.json' with {type:'json'};
import {inspectMountedSource} from './inspect-mounted-sources.mjs';
import {validateComposition} from './contracts.mjs';
import {validateComposedSources} from './source-locator.mjs';

export async function reviewSources(composition, fetcher=fetch) {
  validateComposedSources(composition.apps);
  validateComposition(composition.apps.map(a=>a.manifest));
  const apps = await Promise.all(composition.apps.map(async app=>{
    const pin={id:app.id,repository:app.repository,commit:app.commit,manifestDigest:app.manifestDigest};
    try{
      const verified=await inspectMountedSource(app,fetcher);
      return {...pin,head:verified.main,result:'matched'};
    }catch(error){
      // Publish only bounded states. Do not copy response bodies or credential errors.
      const message=error instanceof Error ? error.message : '';
      const result=/rate limit/.test(message)?'limited':/Mounted identity differs/.test(message)?'different-build':
        /manifest.*(unreadable|does not match)/i.test(message)?'different-manifest':'unconfirmed';
      return {...pin,head:null,result};
    }
  }));
  return {version:1,composition:composition.id,checked:new Date().toISOString(),apps};
}

// Optional operator session for the installed pins only. Candidate lookups
// stay anonymous. The verifier rejects non-public metadata before reading files.
async function operatorRead(url, options) {
  const target = new URL(url);
  if(target.origin !== 'https://api.github.com') return fetch(url,options);
  const {stdout} = await promisify(execFile)('gh', [
    'api','--hostname','github.com',target.pathname.slice(1)+target.search
  ],{encoding:'utf8',timeout:12000,maxBuffer:2*1024*1024});
  return new Response(stdout);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(!['--record','--record --gh'].includes(process.argv.slice(2).join(' ')))throw Error('Use --record [--gh] to refresh the source review for the release page.');
  const report=await reviewSources(lock,process.argv.includes('--gh')?operatorRead:fetch);
  const path=new URL('../config/mounted-source-review.json',import.meta.url);
  const temporary=fileURLToPath(path)+'.'+process.pid+'.tmp';
  const current=JSON.parse(await readFile(new URL('../composition.lock.json',import.meta.url),'utf8'));
  if(JSON.stringify(current)!==JSON.stringify(lock))throw Error('The source pins changed during review. Check again.');
  await writeFile(temporary,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  await rename(temporary,path);
  for(const app of report.apps){
    console.log(app.id,app.result,app.head===app.commit?'at main':app.head?'main differs':'retry needed');
    if(app.result!=='matched')process.exitCode=1;
  }
}
