import assert from 'node:assert/strict';
const {chromium, webkit} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.argv[2] || 'http://127.0.0.1:4521';
for (const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width,height:890},isMobile:width < 500,hasTouch:width < 500});
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.goto(origin + '/top-nine');
    const grid = page.locator('[data-nine-preview]');
    await grid.waitFor();
    const files = await page.evaluate(() => Array.from({length:10},(_,i) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'hsl(' + (i*36) + ' 74% 50%)';
      ctx.fillRect(0,0,300,150);
      return canvas.toDataURL().split(',')[1];
    }));
    const photos = files.map((data,i) => ({name:'private-photo-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}));
    const labels = () => page.locator('[data-object]').evaluateAll(inputs=>inputs.map(input=>input.value));
    const upload = async list => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser',{timeout:6000}),page.locator('[data-add-photos]').click()]);
      assert(chooser.isMultiple());
      await chooser.setFiles(list);
      await page.waitForFunction(()=>!document.querySelector('[data-add-photos]').disabled);
    };
    await page.locator('[data-nine-paste-shortcut]').click();
    await page.locator('[data-list-text]').fill('Mango\nPeach');
    await page.locator('[data-list-fill]').click();
    await upload([photos[0], {...photos[1],buffer:Buffer.from('invalid')},photos[2]]);
    assert.deepEqual((await labels()).slice(0,3),['Mango','Peach','Photo 3']);
    assert.equal(await grid.locator('[data-covered]').count(),2);
    const first = await grid.locator('img').first().getAttribute('src');
    await upload(photos);
    assert.equal(await grid.locator('[data-covered]').count(),9);
    assert.equal(await grid.locator('img').first().getAttribute('src'),first);
    assert(!(await labels()).join(' ').includes('private'));
    assert.match(await page.locator('[data-photo-note]').innerText(),/3 skipped/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.APP_PROOF) await page.screenshot({path:process.env.APP_PROOF+width+'.png'});
    const [download] = await Promise.all([page.waitForEvent('download',{timeout:15000}),page.locator('[data-download]').first().click()]);
    assert.match(download.suggestedFilename(),/\.png$/i);
    await page.locator('[data-undo-photos]').click();
    assert.equal(await grid.locator('[data-covered]').count(),2);
    assert.deepEqual(await labels(),['Mango','Peach','Photo 3','','','','','','']);
    assert.deepEqual(errors,[]);
    console.log(width,'partial import, preserved artwork, overflow, download and undo passed');
  } finally { await browser.close(); }
}
