import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const [origin,path]=process.argv.slice(2);
const bytes=await fs.readFile(path);
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try{
 const page=await browser.newPage({viewport:{width,height:840},isMobile:width<500,hasTouch:width<500});
 page.setDefaultTimeout(9000);
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))}); page.on('pageerror',err=>console.error(err.message));
 await page.goto(origin+'/launch-kit#studio-card',{waitUntil:'load',timeout:30000});
 const input=page.locator('#studio-zip'),save=page.locator('#studio-save[href]');
 const uploads=[];
 page.on('request',r=>{if(r.postDataBuffer()?.includes(bytes.subarray(500,700)))uploads.push(r.url())});
 await input.setInputFiles(path);
 await save.waitFor().catch(async err=>{console.log(await page.locator('#studio-message').textContent());throw err});
 const image=()=>page.locator('#studio-crop').evaluate(c=>c.toDataURL());
 const original=await image();
 await page.locator('#studio-shift').press('End');
 await save.waitFor().catch(async err=>{console.log(await page.locator('#studio-message').textContent());throw err});
 const moved=await image();
 assert(moved!==original);
 await page.locator('#studio-output').scrollIntoViewIfNeeded();
 await page.screenshot({path:'/tmp/studio-card-'+width+'.jpg'});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const damaged=Buffer.from(bytes);damaged[400]^=1;
 await input.setInputFiles({name:'broken.zip',mimeType:'application/zip',buffer:damaged});
 await page.getByText(/previous crop/).waitFor();
 assert((await image())===moved);
 const [file]=await Promise.all([page.waitForEvent('download'),save.click()]);
 const png=await fs.readFile(await file.path());
 assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
 await page.locator('#studio-clear').click();
 assert(await page.locator('#studio-output').isHidden());
 assert.equal(await save.count(),0);
 assert.deepEqual(uploads,[]);
 console.log(width,'crop, damaged file recovery, PNG, clear passed');
 }finally{await browser.close()}
}
