import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { campaignCodes, shareCampaigns } from '../src/lib/share-campaigns.ts';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = process.env.QR_PROOF;
if (out) await mkdir(out,{recursive:true});
for (const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser=await engine.launch();
  try {
    const decoder=await browser.newPage();
    const page=await browser.newPage({viewport:{width,height:860},hasTouch:width<500,isMobile:width<500});
    page.setDefaultTimeout(9500);
    for(const plan of shareCampaigns) {
      if(width<500 && plan.id!=='top-nine')continue;
      await page.goto(process.argv[2]+'/share/campaigns/'+plan.id);
      await page.locator('[data-campaign-codes] > summary').press('Enter');
      const revision=await page.locator("[data-campaign-codes]").getAttribute("data-revision");
      const codes=campaignCodes(plan,revision);
      const [record]=await Promise.all([page.waitForEvent('download'),page.locator('[download$="-qr-links.json"]').click()]);
      const saved=JSON.parse(await readFile(await record.path(),'utf8'));
      assert.equal(saved.revision,revision);
      assert.deepEqual(saved.placements.map(p=>p.link),codes.map(c=>c.link));
      for(const code of codes){
        const block=page.locator('[data-placement="'+code.kind+'"]');
        await block.locator('summary').click();
        assert.equal(await block.locator('.address').getAttribute('href'),code.link);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        for(const ext of ['svg','png']){
          const button=block.getByText('Save '+ext.toUpperCase(),{exact:true});
          const [file]=await Promise.all([page.waitForEvent('download'),button.click()]);
          assert.equal(file.suggestedFilename(),code.name+'.'+ext);
          const bytes=await readFile(await file.path());
          if(ext==='svg')assert.equal(bytes.toString(),code.svg);
          const png=await decoder.evaluate(async ({ext,data})=>{
            const img=new Image();
            img.src='data:image/'+(ext==='svg'?'svg+xml':'png')+';base64,'+data;
            await img.decode();
            const canvas=document.createElement('canvas');
            canvas.width=img.width;canvas.height=img.height;
            if(img.width<1200 || img.width!==img.height)throw Error("Wrong dimensions");
            canvas.getContext('2d').drawImage(img,0,0);
            return canvas.toDataURL().split(',')[1];
          },{ext,data:bytes.toString('base64')});
          if(out){
            const path=out+'/'+width+'-'+code.name+'-'+ext;
            await writeFile(path+'.png',Buffer.from(png,'base64'));
            await writeFile(path+'.txt',code.link);
          }
        }
      }
      if(out)await page.locator('[data-campaign-codes]').screenshot({path:out+'/preview-'+width+'.jpg'});
      console.log(width,plan.id,'passed');
    }
  } finally {await browser.close()}
}
