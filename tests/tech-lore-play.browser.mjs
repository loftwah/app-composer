import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const width of [1440,390,320]){
 const browser=await (width===390?webkit:chromium).launch();
 try{
  const p=await browser.newPage({viewport:{width,height:850},hasTouch:width<500,colorScheme:width===390?'dark':'light'});
  p.setDefaultTimeout(12500);
  if(width===1440)await p.context().grantPermissions(['clipboard-read','clipboard-write']);
  await p.goto(process.argv[2]+'/share/tech-lore',{waitUntil:'domcontentloaded'});
  await p.click('a[href$="#pack=tech-lore"]');
  const invite=p.url();
  await p.locator('[data-tq-answer]:enabled').waitFor();
  assert.match(await p.innerText('[data-tq-prompt]'),/old system/);
  await p.fill('[data-tq-answer]','A private memory');
  await p.click('[data-tq-next]');
  await p.fill('[data-tq-answer]','The sample config');
  await p.click('[data-tq-stage] [data-tq-finish]');
  await p.locator('[data-tq-list] input').first().uncheck();
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-tq-save-answers]')]);
  const saved=await readFile(await dl.path(),'utf8');
  assert.match(saved,/The sample config/);
  assert.doesNotMatch(saved,/private memory/);
  await p.click('[data-tq-blank-copy]');
  if(width===1440)assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),invite);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await p.locator('[data-tq-summary]').screenshot({path:process.env.REVIEW+width+'.png'});
  const friend=await browser.newPage();
  await friend.goto(invite,{waitUntil:'domcontentloaded'});
  await friend.locator('[data-tq-answer]:enabled').waitFor();
  assert.equal(await friend.inputValue('[data-tq-answer]'),'');
  assert.match(await friend.innerText('[data-tq-prompt]'),/old system/);
  console.log(width,'private export and clean invitation passed');
 }finally{await browser.close()}
}
