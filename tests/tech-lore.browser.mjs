import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||'http://localhost:4321';
const review=process.env.REVIEW;
for(const width of [1440,390,320]){
 const browser=await (width===390?webkit:chromium).launch();
 try{
 const p=await browser.newPage({viewport:{width,height:900},hasTouch:width<500,colorScheme:width===390?'dark':'light'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 if(width===1440) await p.context().grantPermissions(['clipboard-read','clipboard-write']);
 await p.addInitScript(()=>{
   Object.defineProperty(navigator,'canShare',{value:()=>true});
   Object.defineProperty(navigator,'share',{value:async ({files:[f]})=>{window.file=[f.name,f.type,f.size]}});
 });
 await p.goto(base+'/share/tech-lore#q21',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('[data-pick="20"] canvas:visible');
 assert.equal(await p.locator('.shelf canvas:visible').count(),21);
 assert.equal(await p.innerText('#position'),'21 / 21');
 assert.ok((await p.locator('#print-desk').boundingBox()).y<450);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(review)await p.screenshot({path:review+width+'.png'});
 await p.click('#next');
 const first=await p.inputValue('#words');
 await p.fill('#words','A private edit?');
 await p.click('#copy-original');
 await p.waitForFunction(()=>document.querySelector('#image-status').textContent.length);
 if(width===1440)assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),p.url());
 await p.click('#copy-question');
 if(width===1440){
   await p.waitForFunction(()=>document.querySelector('#image-status').textContent==='Question copied.');
   assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'A private edit?');
 }
 await p.click('#previous');await p.click('[data-pick="0"]');
 assert.equal(await p.inputValue('#words'),'A private edit?');
 await p.fill('#words',' ');
 assert.ok(await p.isDisabled('#download'));
 await p.click('#reset-question');
 assert.equal(await p.inputValue('#words'),first);
 await p.click('#send-card');await p.waitForFunction(()=>window.file);
 const [name,type,size]=await p.evaluate(()=>window.file);
 assert.equal(name,'tech-lore-1-post.png');assert.equal(type,'image/png');assert.ok(size>5000);
 for(const format of ['post','story']){
   await p.selectOption('#size',format);
   const height=format==='post'?1350:1920;
   if(review&&width===1440)await p.evaluate(h=>{
      window.sheet=document.createElement('canvas');sheet.width=3*216;sheet.height=7*h/5;
   },height);
   for(let i=0;i<(width===1440?21:1);i++){
     if(i>0)await new Promise(resolve=>setTimeout(resolve,550)); // Pace repeated downloads in Chrome.
     const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
     const file=await readFile(await dl.path());
     assert.equal(dl.suggestedFilename(),'tech-lore-'+(i+1)+'-'+format+'.png');
     assert.equal(file.readUInt32BE(16),1080);assert.equal(file.readUInt32BE(20),height);
     console.log(width,dl.suggestedFilename(),file.length,createHash('sha256').update(file).digest('hex'));
     if(review&&width===1440)await p.evaluate(([i,h])=>sheet.getContext('2d').drawImage(document.querySelector('.desk canvas'),216*(i%3),Math.floor(i/3)*h/5,216,h/5),[i,height]);
     if(width===1440)await p.click('#next');
   }
   if(review&&width===1440)await writeFile(review+format+'.png',Buffer.from(await p.evaluate(()=>sheet.toDataURL().split(',')[1]),'base64'));
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
