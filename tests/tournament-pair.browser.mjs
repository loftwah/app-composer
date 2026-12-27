import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const width of [1440,390,320]){
 const b=await (width===390?webkit:chromium).launch();
 try{
  const p=await b.newPage({viewport:{width,height:855},hasTouch:width!==1440,colorScheme:width===390?'dark':'light'});
  p.setDefaultTimeout(12000);
  if(width===1440)await p.context().grantPermissions(['clipboard-read','clipboard-write']);
  await p.goto(process.argv[2]+'/share/experiences/tech-tournament',{waitUntil:'domcontentloaded'});
  const pick=async(i,side)=>{
   const q=p.locator('[data-tt-pick="'+i+':'+side+'"]');
   if(width===1440){await q.focus();await q.press('Enter')}else await q.tap();
  };
  await p.waitForSelector('[data-tt-pick]:enabled');
  for(const side of [1,0]){
   for(let i=0;i<7;i++)await pick(i,0);
   assert.equal(await p.innerText('[data-tt-winner]'),'Terminal');
   await p.fill('[data-byline]','First player');
   await p.click('[data-tt-pass]');
   assert.equal(await p.inputValue('[data-byline]'),'');
   assert.equal(await p.textContent('[data-tt-winner]'),'');
   assert.equal(await p.locator('[data-tt-pick][aria-pressed=true]').count(),0);
   assert.ok(await p.isDisabled('[data-download]'));
   assert.ok(await p.isHidden('[data-tt-result]'));
   await p.click('[data-tt-copy]');
   if(width===1440)assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),p.url());
   for(let i=0;i<7;i++)await pick(i,side);
   assert.match(await p.innerText('[data-tt-verdict]'),side?/0 of 7/:/7 of 7/);
   assert.equal(await p.locator('[data-tt-history] li').count(),7);
   assert.equal(await p.innerText('[data-tt-winner]'),side?'Search':'Terminal');
   if(side&&process.env.REVIEW)await p.locator('[data-tt-result]').screenshot({path:process.env.REVIEW+width+'.png'});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.click('[data-tt-undo]');
   assert.equal(await p.locator('[data-tt-history] li').count(),0);
   await pick(6,side);
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-download]')]);
   const png=await readFile(await d.path());
   assert.equal(png.subarray(1,4).toString(),'PNG');
   console.log(width,side,png.length);
   await p.click('[data-tt-again]');
   assert.ok(await p.isDisabled('[data-tt-reset]'));
  }
 }finally{await b.close()}
}
