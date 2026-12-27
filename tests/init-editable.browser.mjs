import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL('/init?assistance=easy',process.argv[2]).href;
const out=process.env.INIT_EVIDENCE;
const browsers=[];
async function open(engine,width) {
 const b=await engine.launch();
 browsers.push(b);
 const p=await b.newPage({viewport:{width,height:840},hasTouch:true,reducedMotion:'reduce',colorScheme:width===390?'dark':'light'});
 await p.goto(url,{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#init-form:not([inert])');
 return p;
}
async function get(p,id) {
 const [file]=await Promise.all([p.waitForEvent('download'),p.tap(id)]);
 return readFile(await file.path(),'utf8');
}
try{
 for(const [engine,w,second] of [[chromium,320,webkit],[webkit,390,chromium],[chromium,1366,webkit]]){
  const p=await open(engine,w);
  if(out && w===320){
   await p.setInputFiles('#import',out+'/../final320.html');
   await p.tap('#replace-import');
  }else{
   await p.selectOption('[name=preset]',w===390?'showcase':'hello');
   await p.tap('#page-activity summary');
   await p.fill('#page-trail','Where next? | To the workshop.\nWhat should I bring? | A sketchbook.');
  }
  await p.selectOption('[name=deviceTarget]','both');
  const title='Station '+w;
  await p.fill('[name=title]',title);
  const data=await get(p,'#download-editable');
  const copy=JSON.parse(data);
  assert.equal(copy.spec.deviceTarget,'both');
  assert(copy.trail);
  if(out && w===320)assert(copy.picture.alt.includes('board'));
  const q=await open(second,w);
  const load=payload=>q.setInputFiles('#import',{name:'copy.json',mimeType:'application/json',buffer:Buffer.from(payload)});
  await q.selectOption('[name=preset]','hello');
  await q.fill('[name=title]','Unfinished first project');
  await load(data);
  const original=JSON.parse(await get(q,'#backup-current'));
  assert.equal(original.spec.config.title,'Unfinished first project');
  assert(await q.locator('#import-review').isVisible());
  await q.tap('#cancel-import');
  assert.notEqual(await q.inputValue('[name=title]'),title);
  await load(data);
  await q.tap('#replace-import');
  assert.equal(await q.inputValue('[name=title]'),title);
  assert.equal(await q.inputValue('#page-trail'),copy.trail);
  assert.equal(await q.inputValue('[name=deviceTarget]'),'both');
  if(copy.picture)assert.equal(await q.inputValue('#page-alt'),copy.picture.alt);
  await load(data);
  const before=JSON.parse(await get(q,'#backup-current'));
  assert.equal(before.trail,copy.trail);
  assert.equal(before.picture?.alt,copy.picture?.alt);
  await q.tap('#cancel-import');
  await q.fill('[name=title]',title+' revised');
  for(const bad of [data.slice(0,-4),JSON.stringify({...copy,format:'init.editable/9'}),JSON.stringify({...copy,picture:{png:'broken',alt:''}}),JSON.stringify({...copy,trail:'no answer'})]){
   await load(bad);
   await q.waitForFunction(()=>!document.querySelector('#message').textContent.includes('Reading the selected'));
   assert(await q.locator('#import-review').isHidden());
   assert.equal(await q.inputValue('[name=title]'),title+' revised');
  }
  const html=await get(q,'#download-page');
  assert(html.includes(title+' revised'));
  assert(!/deviceTarget|init\.editable|verification-required/.test(html));
  const secondCopy=await get(q,'#download-editable');
  assert.equal(JSON.parse(secondCopy).spec.config.title,title+' revised');
  assert.equal(JSON.parse(secondCopy).trail,copy.trail);
  if(out){
   await writeFile(out+'/example'+w+'.json',secondCopy);
   await q.locator('#download-editable').scrollIntoViewIfNeeded();
   await q.screenshot({path:out+'/review'+w+'.png'});
  }
  assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log(new Date(),w,copy.spec.preset,data.length,'cross-browser edit and damaged replacement recovery passed');
  for (const b of browsers.splice(0))await b.close();
 }
} finally{for(const b of browsers)await b.close()}
