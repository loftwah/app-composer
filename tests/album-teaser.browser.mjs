import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const width of [1440,390]){
 const b=await(width===390?webkit:chromium).launch();
 try{
  const p=await b.newPage({viewport:{width,height:880},hasTouch:width<500,isMobile:width<500});
  p.setDefaultTimeout(22000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.argv[2]+'/play/album',{waitUntil:'domcontentloaded'});
  await p.click('.press summary');
  await p.waitForSelector("#sound:enabled");
  await p.setInputFiles('#sound',process.argv[3]);
  await p.fill('#credit','Fictional studio test');
  if(await p.isHidden('.movie')){
   console.log(width,'no video codec',await p.evaluate(()=>typeof MediaRecorder));
   assert.ok(await p.isEnabled('#bundle'));continue;
  }
  await p.click('#make-film');
  await p.click('#make-film');
  assert.ok(await p.isHidden('#get-film'));
  await p.click('#make-film');
  await p.locator('#progress').filter({hasText:/Play the video|couldn’t finish/}).waitFor();
  console.log(width,await p.innerText('#progress'),errors);
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#get-film')]);
  await d.saveAs(process.argv[4]+width+'-'+d.suggestedFilename());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.fill('#artist','changed');
  assert.ok(await p.isHidden('#get-film'));
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
