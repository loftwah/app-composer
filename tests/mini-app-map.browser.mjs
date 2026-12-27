import assert from 'node:assert/strict';
import {projectMapInventory} from '../src/lib/project-map-inventory.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const expected=projectMapInventory.filter(project=>project.role==='mini-app').map(project=>project.catalogueId).sort();
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<500,isMobile:width<500,
      reducedMotion:'reduce',colorScheme:width===320?'light':'dark'});
    page.setDefaultTimeout(10000);
    await page.goto(new URL('/apps',process.argv[2]).href,{waitUntil:'domcontentloaded'});
    const filters=page.locator('.directory-filters summary');
    if(width<500)await filters.tap();
    else await filters.press('Enter');
    const ids=()=>page.locator('[data-app]:visible').evaluateAll(items=>items.map(item=>item.id).sort());
    const all=await ids();
    await page.selectOption('#app-category','mini-app');
    assert.deepEqual(await ids(),expected);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.fill('#app-search','Spin');
    assert.deepEqual(await ids(),['spin']);
    assert.equal(await page.locator('#spin h2 a').getAttribute('href'),'https://spin.loftwah.com/');
    await page.locator('#app-reset').click();
    assert.deepEqual(await ids(),all);
    await page.fill('#app-search','mini apps');
    assert.deepEqual(await ids(),expected);
    console.log(width,expected.length,'mini apps, Spin and reset passed');
  }finally{await browser.close()}
}
