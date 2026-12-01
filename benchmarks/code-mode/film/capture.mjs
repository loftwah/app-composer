import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(resolve(process.env.FILM_PLAYWRIGHT, 'index.mjs')));
const dest = resolve(process.argv[2]);
const url = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  await mkdir(dest, { recursive: true });
  for (const [cut, viewport] of [['feature', { width: 1120, height: 860 }], ['portrait', { width: 430, height: 850 }]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, colorScheme: 'dark' });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-race][data-interactive]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const save = async (selector, name) => page.locator(selector).first().screenshot({ path: resolve(dest, cut+'-'+name+'.png'), timeout: 10000 });
    await save('.race-intro', 'intro');
    await save('.race-console', 'console');
    await save('.race-section:has(table)', 'answers');
    for (const [group, direct, native] of [['opening','role-packs-1-direct','role-packs-2-native'],['recovery','role-packs-4-direct','role-packs-3-native']]) {
      await page.locator('[data-select="direct"]').selectOption(direct);
      await page.locator('[data-select="native"]').selectOption(native);
      const times=group==='opening'?[0,9668,11000,22500,22900,49692]:[0,7950,8094,12250,16963,32370];
      for (const [i,ms] of times.entries()) {
        await page.locator('#race-seek').evaluate((e,t)=>{e.value=String(t);e.dispatchEvent(new Event('input',{bubbles:true}));},ms);
        await save('.race-lanes',group+'-lanes-'+i);
        if(group==='opening' && i===3) await save('.race-lane.native','native-first');
        if(group==='recovery' && i===5) await save('.race-lane.direct','fastest');
        await save('.race-lane.'+(group==='opening'?'direct':'native'),group+'-lane-'+i);
      }
    }
    await page.locator('[data-reset]').click();
    await page.locator('[data-speed]').selectOption('8');
    await page.locator('[data-play]').click();
    const offsets=[];
    const start=performance.now();
    for(let i=0;i<24;i++){
      const target=start+i*160;
      await new Promise(ok=>setTimeout(ok,Math.max(0,target-performance.now())));
      await save(cut==='feature'?'.race-lanes':'.race-lane.native','play-'+String(i).padStart(2,'0'));
      offsets.push({frame:i,elapsedMs:Math.round(performance.now()-start),clock:await page.locator('#race-clock').innerText()});
    }
    await writeFile(resolve(dest,cut+'-capture.json'),JSON.stringify({url,viewport,offsets},null,2));
    await page.close();
  }
} finally { await browser.close(); }
