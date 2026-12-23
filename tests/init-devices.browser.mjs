import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try {
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<500,isMobile:width<500});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.argv[2]+'/init');
  await page.waitForSelector('#init-form:not([inert])');
  const target=page.locator('[name=deviceTarget]');
  for(const device of ['desktop','mobile','both']){
   await target.selectOption(device);
   assert.equal(await page.locator('[data-device-app]:visible').count(),2);
   for(const example of await page.locator('[data-device-app]:visible').all()){
    const notes=await example.locator('[data-check-target]:visible').allInnerTexts();
    assert(notes.length>0);
    assert.equal(notes.length,new Set(notes).size);
   }
   assert((await page.textContent('#prompt')).includes('deviceSupport.target to "'+device+'"'));
   assert.equal(JSON.parse(await page.textContent('#spec')).deviceTarget,device);
  }
  if(process.env.REVIEW)await page.locator('#device-choice').screenshot({path:process.env.REVIEW+width+'.png'});
  await page.selectOption('[name=preset]','hello');
  assert.equal(await target.inputValue(),'both');
  assert(await page.locator('[data-device-app=hello]').isVisible());
  await target.selectOption('mobile');
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
  const path=await download.path();
  assert.equal(JSON.parse(await readFile(path,'utf8')).deviceTarget,'mobile');
  await target.selectOption('desktop');
  await page.setInputFiles('#import',{name:'example.json',mimeType:'application/json',buffer:await readFile(path)});
  await page.click('#replace-import');
  assert.equal(await target.inputValue(),'mobile');
  await page.click('#save-draft');
  await page.reload();
  await page.waitForSelector('#init-form:not([inert])');
  assert.equal(await target.inputValue(),'mobile');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // Hello's config.json carries content only. It must never replace a saved draft on import.
  const greeting={title:'Wind <b>and</b> water',intro:'Across the bay',theme:'midnight'};
  const upload=async data=>{
   await page.locator('#import').scrollIntoViewIfNeeded();
   await page.setInputFiles('#import',{name:'config.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  };
  await upload(greeting);
  const review=page.locator('#import-review');
  await review.waitFor();
  assert(await review.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight}));
  assert.equal(await review.locator('b').count(),0);
  assert.match(await page.textContent('#import-summary'),/Wind <b>and<\/b> water.*Midnight.*Preview only.*Across the bay/);
  await page.click('#cancel-import');
  assert.equal(await target.inputValue(),'mobile');
  await upload({...greeting,deployment:{mode:'existing-domain',hostname:'example.org'}});
  await page.getByText(/containing only title, intro and theme/).waitFor();
  assert(await review.isHidden());
  await upload(greeting);
  await page.click('#replace-import');
  const loaded=JSON.parse(await page.textContent('#spec'));
  assert.equal(loaded.preset,'hello');
  assert.deepEqual(loaded.config,{...greeting,layout:'grid'});
  assert.deepEqual(loaded.deployment,{mode:'preview',hostname:'',approval:'verification-required'});
  assert.equal(loaded.delivery.profile,'local');
  await page.reload();
  await page.waitForSelector('#init-form:not([inert])');
  assert.equal(await target.inputValue(),'mobile');
  assert.deepEqual(errors,[]);
  console.log(width,'handoff, change starter, download, import and reload passed');
 }finally{await browser.close()}
}
