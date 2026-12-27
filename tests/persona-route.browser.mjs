import assert from 'node:assert/strict';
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
   if(process.argv[2].startsWith("http://127."))await p.routeWebSocket("**/*",()=>{});
   await p.goto(process.argv[2]+pack.path+'#remix',{waitUntil:'domcontentloaded'});
   await p.click('[data-persona-draft-names] summary');
   const label='Rain on the tin roof';
   const name=p.locator('[data-persona-draft-outcome]').first();
   await name.fill('W'.repeat(56));
   await p.click('[data-quiz-route] summary');
   const choices=p.locator('[data-route-choice]');
   await choices.first().waitFor();
   assert.ok((await p.locator("[data-route-result]").boundingBox()).height>=44);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await name.fill(label);
   assert.ok((await p.locator('.persona-remix-map').allTextContents()).some(t=>t.includes(label)));
   let path;
   for(const id of [...pack.ids].reverse()){
    await p.selectOption('[data-route-result]',id);
    path=await choices.evaluateAll(items=>items.map(b=>Number(b.dataset.routeChoice)));
    assert.equal(pack.resolve(path),id);
   }
   if(process.env.REVIEW){
    await p.locator('[data-quiz-route]').evaluate(el=>el.scrollIntoView());
    await p.screenshot({path:process.env.REVIEW+width+pack.game+'.png'});
   }
   await choices.last().click();
   const edited=p.locator('[data-persona-draft-option]:focus');
   await edited.fill('Check the waveforms');
   await p.click('[data-route-back]:visible');
   assert.match(await choices.last().innerText(),/Check the waveforms/);
   await p.click('[data-persona-draft-play]');
   for(const i of path)await p.click('[data-persona-choice="'+i+'"]');
   assert.equal(await p.innerText('[data-persona-archetype]'),label);
   assert.equal(await p.inputValue('[data-persona-link]'),'');
   assert.deepEqual(errors,[]);
   console.log(width,pack.game,'all outcomes verified, draft replayed');
   await p.close();
  }
 }finally{await b.close()}
}
