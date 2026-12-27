import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import composition from '../composition.lock.json' with {type:'json'};
import assessments from '../config/device-support.json' with {type:'json'};
import {deviceFilterTokens,releaseDeviceSupport} from '../src/lib/device-support.mjs';
const origin=process.argv[2];
// Earlier evidence must not follow a mounted app across revisions.
const mountedByFilter = token => composition.apps.filter(({id,commit,manifest})=>{
  const verified=releaseDeviceSupport(id,commit,manifest.deviceSupport,assessments);
  return deviceFilterTokens(verified).split(' ').includes(token);
}).map(app=>app.id);
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try {
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<500,isMobile:width<500});
  page.setDefaultTimeout(9000);
  await page.goto(origin+'/apps?device=limited',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('[data-library-controls]:visible').waitFor();
  const ids=()=>page.locator('[data-app]:visible').evaluateAll(items=>items.map(item=>item.id).sort());
  assert.deepEqual(await ids(),['launch-kit','ldraw','media-studio','paperwork','state',...mountedByFilter('limited')].sort());
  const limit=await page.locator('#ldraw .device-limit').innerText();
  assert.match(limit,/keyboard/);
  const expand=async el=>width<500?el.tap():el.press('Enter');
  await expand(page.locator('.directory-filters summary'));
  await page.selectOption('#app-device','phone');
  assert.deepEqual(await ids(),['dock-drop','hello','linkcheck',...mountedByFilter('phone')].sort());
  await page.selectOption('#app-device','tablet');
  assert.deepEqual(await ids(),mountedByFilter('tablet').sort());
  await page.selectOption('#app-device','unknown');
  assert.deepEqual((await ids()).filter(id=>composition.apps.some(app=>app.id===id)),mountedByFilter('unknown').sort());
  await page.locator('#app-reset').click();
  assert((await ids()).length>=10);
  if(width<500)await page.locator('[data-open-apps]:visible').first().tap();else await page.locator('[data-open-apps]:visible').first().press('Control+k');
  await page.locator('#app-navigation input[type=search]').fill('ldraw');
  const result=page.locator('#app-navigation .launcher-device:visible').filter({hasText:limit}).first();
  await result.waitFor();
  assert(await result.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.screenshot({path:'/tmp/device-menu-'+width+'.png'});
  for (const [search,note] of [['Play Dock Drop','Desktop and phone'],['Open a saved kit','reopen ZIP'],['Try a completed PDF','stylus']]) {
    await page.locator('#app-navigation input[type=search]').fill(search);
    const task=page.locator('#app-navigation li a:visible').filter({hasText:search}).first();
    await task.locator('.launcher-device').filter({hasText:note}).waitFor();
    assert(await task.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await page.keyboard.press('Escape');
  if(origin.startsWith('https://')){
    await page.goto(origin+'/catalogue/ldraw',{waitUntil:'domcontentloaded',timeout:45000});
    const line=page.locator('.device-limit').first();
    assert.equal(await line.innerText(),limit);
    assert(await line.evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.actions a.button'))&Node.DOCUMENT_POSITION_FOLLOWING)));
    await expand(page.locator('.device-support summary'));
    assert(await page.locator('.device-support details').evaluate(el=>el.open));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  console.log(width,'filters, launcher and keyboard passed');
 }finally{await browser.close()}
}
