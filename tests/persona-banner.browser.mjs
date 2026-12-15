import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {personaPacks} from '../src/lib/persona-packs.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const width of [1440,390,320]){
 const b=await(width===390?webkit:chromium).launch();
 try{
  for(const pack of Object.values(personaPacks)){
   const p=await b.newPage({viewport:{width,height:852},hasTouch:width<500,isMobile:width<500,colorScheme:width===390?'dark':'light'});
   p.setDefaultTimeout(14000);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(process.argv[2]+pack.path,{waitUntil:'domcontentloaded'});
   for(let i=0;i<pack.questionCount;i++)await p.click('[data-persona-choice="0"]');
   const link=await p.inputValue('[data-persona-link]');
   const file=p.locator('[data-card-banner] input[type=file]');
   const save=async()=>{
    await p.click('[data-download]');
    const target=p.locator('[data-persona-preview] a[download]');
    const [d]=await Promise.all([p.waitForEvent('download'),target.click()]);
    return readFile(await d.path());
   };
   await p.selectOption('[data-format]','square');
   const blank=await save();
   const site=p.locator('[data-card-website]');
   const outbound=[];
   p.on('request',r=>{if(r.url().includes('example.com'))outbound.push(r.url())});
   await site.fill('https://example.com/?token=private');
   await p.click('[data-download]');
   assert.equal(await site.getAttribute('aria-invalid'),'true');
   assert.ok(await p.isHidden('[data-persona-preview]'));
   const url='https://example.com/studio';
   await site.fill(url);
   const linked=await save();
   assert.notDeepEqual(linked,blank);
   assert.equal(await p.locator('[data-persona-preview] a[target="_blank"]').first().getAttribute('href'),url);
   assert.equal(await p.inputValue('[data-persona-link]'),link);
   if(width===1440)await p.waitForTimeout(100);
   assert.deepEqual(outbound,[]);
   await file.setInputFiles('public/launch-kit/example/social-1200x630.png');
   await p.waitForSelector('.persona-crop canvas:visible');
   const crop=()=>p.locator('.persona-crop canvas').evaluate(c=>c.toDataURL());
   const before=await crop();
   await p.locator('.persona-crop input[type=range]').last().fill('175');
   await p.locator('.persona-crop input[type=range]').nth(1).fill('65');
   const after=await crop();
   assert.notEqual(after,before);
   await file.setInputFiles({name:'wrong.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
   await p.locator('[data-banner-status]').filter({hasText:/readable/}).waitFor();
   assert.equal(await crop(),after);
   assert.ok(await p.isHidden('[data-persona-preview]'));
   await p.check('[data-banner-fit]');
   assert.notEqual(await crop(),after);
   assert.ok(await p.locator('.persona-crop input[type=range]').last().isDisabled());
   await p.setInputFiles('[data-persona-avatar-file]','public/launch-kit/example/apple-touch-icon.png');
   await p.waitForSelector('[data-persona-avatar-preview]:visible');
   await p.fill('[data-byline]','@sample');
   for(const [format,h] of [['square',1080],['portrait',1350],['story',1920]]){
    await p.selectOption('[data-format]',format);
    const png=await save();
    assert.equal(png.readUInt32BE(16),1080);
    assert.equal(png.readUInt32BE(20),h);
    assert.notDeepEqual(png,blank);
    if(process.env.REVIEW)await writeFile(process.env.REVIEW+width+pack.game+format+'.png',png);
    assert.equal(await p.inputValue('[data-persona-link]'),link);
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.env.REVIEW)await p.locator('[data-card-banner]').screenshot({path:process.env.REVIEW+width+'controls.png'});
   assert.deepEqual(outbound,[]);
   await site.fill('');
   await p.click('[data-banner-remove]');
   await p.click('[data-persona-avatar-remove]');
   await p.fill('[data-byline]','');
   await p.selectOption('[data-format]','square');
   assert.deepEqual(await save(),blank);
   assert.deepEqual(errors,[]);
   console.log(width,pack.game,'clean removal, unchanged link, 3 formats');
   await p.close();
  }
 }finally{await b.close()}
}
