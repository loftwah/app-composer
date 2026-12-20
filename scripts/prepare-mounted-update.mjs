// Convert a confirmed public revision pair to a reviewable, atomic git patch.
// Runtime settings, source copies, owner data and device claims are never inferred.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkSourceUpdates} from './check-source-updates.mjs';
import {compositionServices} from './deployment-target.mjs';
import {verifyRevisionPair} from './stage-mounted-composition.mjs';

const json=value=>JSON.stringify(value,null,2)+'\n';
const paths=['src/vendor/workbench/sources.json','docs/portfolio/woodhouse-inventory-20261116.json',
 'docs/portfolio/blueprints.md','tests/fixtures/injection/baseline-spec.json'];
const lines=(sign,input)=>{
 const text=input.endsWith('\n')?input.slice(0,-1):input;
 const rows=text.split('\n');
 return {length:rows.length,body:rows.map(row=>sign+row+'\n').join('')+(input.endsWith('\n')?'':'\\ No newline at end of file\n')};
};
function patch(path,before,after){
 const old=lines('-',before),next=lines('+',after);
 return '--- a/'+path+'\n+++ b/'+path+'\n@@ -1,'+old.length+' +1,'+next.length+' @@\n'+old.body+next.body;
}

export function revisionPatch(review,read,blob,day){
 const original=read('composition.lock.json'),previous=JSON.parse(original);
 if(review.status!=='review'||previous.id!==review.base||review.target===review.base)throw Error('Expected an outstanding review on this base.');
 const lock=structuredClone(previous);
 lock.id=review.target;
 lock.reviewed=day;
 const files=new Map(paths.map(path=>[path,read(path)]));
 const adapters=JSON.parse(files.get(paths[0])).apps;
 for(const app of lock.apps){
  const source=review.sources.find(s=>s.id===app.id);
  if(source?.installed!==app.commit||source.repository!==app.repository||!/^([a-f0-9]{40})$/.test(source.head))throw Error('Unexpected revision pair.');
  const adapter=adapters.find(a=>a.id===app.id);
  if(!adapter||adapter.commit!==app.commit||!/^src\/[a-z-]+\.ts$/.test(adapter.source)||
     createHash('sha256').update(blob(app.id,source.head,adapter.source)).digest('hex')!==adapter.sha256)
   throw Error('Review the changed app-owned adapter separately.');
  if(app.commit===source.head)continue;
  for(const [path,text] of files){
   if(!text.includes(app.commit))throw Error('Missing previous pin in '+path);
   files.set(path,text.replaceAll(app.commit,source.head));
  }
  app.commit=source.head;
 }
 const raw=read('wrangler.jsonc'),config=JSON.parse(raw);
 const candidate={...config,services:compositionServices(lock)};
 verifyRevisionPair(candidate,config,lock,previous);
 files.set('composition.lock.json',json(lock));
 files.set('wrangler.jsonc',json(candidate));
 return [...files].map(([path,text])=>patch(path,read(path),text)).join('');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const expect=process.argv[2];
 if(process.argv.length!==3||!/^[a-f0-9]{64}$/.test(expect))throw Error('Supply the exact review ID.');
 const locals=Object.fromEntries(['guestbook','showcase'].map(id=>[id,resolve('../app-composer-'+id)]));
 const git=(dir,...args)=>execFileSync('git',['-C',dir,'--no-replace-objects',...args],{timeout:10000});
 const base=git('.','rev-parse','HEAD').toString().trim();
 const read=path=>git('.','show',base+':'+path).toString();
 if(read('composition.lock.json')!==readFileSync('composition.lock.json','utf8'))throw Error('Commit or preserve the existing lock edit first.');
 const review=await checkSourceUpdates({locals,expect});
 const diff=revisionPatch(review,read,(id,head,path)=>git(locals[id],'show',head+':'+path),new Date().toISOString().slice(0,10));
 if(git('.','rev-parse','HEAD').toString().trim()!==base)throw Error('Composer moved during preparation.');
 execFileSync('git',['apply','--index','--check','--whitespace=nowarn'],{input:diff});
 process.stdout.write(diff);
}
