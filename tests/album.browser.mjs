import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {unzip} from '../lib/launch-kit/archive.mjs';
import {sleeveWave} from '../src/lib/sleeve-wave.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const buffer=await readFile(process.argv[3]);
const full=sleeveWave(buffer);
assert.ok(full);
for(const width of [1440,390,320]){
 const b=await(width===390?webkit:chromium).launch();
 try{
  const p=await b.newPage({viewport:{width,height:890},hasTouch:width<500,isMobile:width<500,colorScheme:width===390?'dark':'light'});
  p.setDefaultTimeout(15000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text().slice(0,130))});
  await p.goto(process.argv[2]+'/play',{waitUntil:'domcontentloaded'});
  await p.click('[data-play=album]');
  const save=async selector=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
   return readFile(await d.path());
  };
  await p.waitForFunction(()=>document.querySelector('.proof canvas')?.getAttribute('aria-label')?.includes('fictional'));
  if(process.env.REVIEW)await p.screenshot({path:process.env.REVIEW+width+'.png'});
  const initial=unzip(await save('#bundle'));
  assert.equal(initial.size,3);
  assert.equal(Buffer.from(initial.get('poster.png')).readUInt32BE(20),1920);
  for(let i=1;i<10;i++)await p.selectOption('#demo',String(i));
  await p.fill('#artist','Test act');
  await p.click('.press summary');
  await p.setInputFiles('#sound',{name:'private-name.wav',mimeType:'audio/wav',buffer});
  await p.waitForSelector('.clip audio:visible');
  if(full.maxStart>=2)await p.fill('#offset','2');
  await p.waitForFunction(()=>document.querySelector('.clip audio').readyState>=1);
  await p.click('#bundle');
  assert.match(await p.innerText('#report'),/Credit/);
  await p.fill('#credit','Fictional test tone');
  await p.setInputFiles('#sound',{name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
  await p.locator('#error').filter({hasText:'16-bit'}).waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const result=unzip(await save('#bundle'));
  assert.equal(result.size,4);
  const credits=new TextDecoder().decode(result.get('credits.txt'));
  assert.match(credits,/Fictional test tone/);
  assert.doesNotMatch(credits,/private-name/);
  const clip=full.excerpt(full.maxStart>=2?2:0);
  assert.deepEqual(Buffer.from(result.get('excerpt.wav')),Buffer.from(clip.wav));
  await p.click('#vertical');
  const poster=await save('#save');
  assert.deepEqual(poster,Buffer.from(result.get('poster.png')));
  if(process.env.REVIEW)await writeFile(process.env.REVIEW+width+'poster.png',poster);
  await p.click('#remove');
  const muted=unzip(await save('#bundle'));
  assert.equal(muted.size,3);
  assert.notDeepEqual(muted.get('sleeve.png'),result.get('sleeve.png'));
  assert.deepEqual(errors,[]);
  console.log(width,clip.seconds,credits.split('\n')[1],poster.length,'passed');
 }finally{await b.close()}
}
