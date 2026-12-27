import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import lock from '../composition.lock.json' with {type:'json'};
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=new URL(process.argv[2]).origin;
const report={version:1,base:lock.id,target:lock.id,status:'unchanged',issues:[],
  sources:lock.apps.map(({id,repository,commit})=>({id,repository,head:commit,installed:commit}))};
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const browser=await engine.launch();
 try{
  const p=await browser.newPage({viewport:{width,height:830},isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(10000);
  await p.goto(origin+'/release#sources',{waitUntil:'domcontentloaded'});
  const box=p.locator('#update-review');
  await box.locator('summary').click();
  const open=async(data,pattern)=>{
    await box.locator('input').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await box.getByRole('status').filter({hasText:pattern}).waitFor();
  };
  if(process.env.PREVIOUS_REVIEW)await open(JSON.parse(readFileSync(process.env.PREVIOUS_REVIEW)),/already installed/);
  const proposed=structuredClone(report);
  proposed.sources[0].head='a'.repeat(40);
  proposed.status='review';proposed.target='b'.repeat(64);
  await open(proposed,/proposes/);
  const app=lock.apps[0];
  assert.equal(await box.locator('li a').getAttribute('href'),app.repository+'/compare/'+app.commit+'...'+'a'.repeat(40));
  await open({...proposed,status:'blocked',issues:[{app:app.id,reason:'Upstream overlaps local edits. hidden-marker'}]},/blocked/);
  assert.doesNotMatch(await box.innerText(),/hidden-marker/);
  assert.match(await box.innerText(),/Resolve overlapping/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await open({...proposed,base:'c'.repeat(64)},/different installation/);
  proposed.sources[0].repository='https://example.test';
  await open(proposed,/valid review/);
  assert.equal(await box.locator('li a').count(),0);
  await open(report,/already installed/);
  await box.getByRole('button',{name:'Clear comparison'}).click();
  assert.equal(await box.locator('li').count(),0);
  console.log(width,'review, changed, blocked, stale, foreign, installed and clear passed');
 }finally{await browser.close();}
}
