import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=process.argv[2];
function luminance(rgb){
 return rgb.slice(0,3).map(c=>c/255).reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0);
}
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const browser=await engine.launch();
 try{
 const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1});
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const button=page.locator('.campaign-copy a.home-button[href="/prompts"]');
 await button.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 for(const theme of ['dark','light']){
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await page.mouse.move(1,1);
   await button.evaluate(e=>e.blur());
   for(const state of ['rest','keyboard','hover','pressed']){
    if(state==='keyboard'){
      await page.keyboard.press('Tab');
      await button.focus();
      assert(await button.evaluate(e=>e.matches(':focus-visible')));
    }
    if(state==='hover'){
      await button.evaluate(e=>e.blur());
      await button.hover();
    }
    if(state==='pressed')await page.mouse.down();
    await page.waitForTimeout(280);
    const ink=await button.evaluate(e=>getComputedStyle(e).color.match(/\d+/g).map(Number));
    const bytes=await button.screenshot({animations:'disabled'});
    const png=PNG.sync.read(bytes);
    // Sample the painted gradient below the letters and clear of the arrow.
    const ratios=[.15,.28,.42,.55,.68].map(x=>{
      const index=4*(Math.floor(png.height*.83)*png.width+Math.floor(png.width*x));
      const levels=[luminance(ink),luminance([...png.data.slice(index,index+3)])];
      return (Math.max(...levels)+.05)/(Math.min(...levels)+.05);
    });
    const min=Math.min(...ratios);
    console.log(width,theme,state,min.toFixed(2));
    assert(min>=4.5,'Prompt button contrast fell below 4.5 to 1');
    if(state==='pressed'){await page.mouse.move(1,1);await page.mouse.up()}
   }
 }
 await button.click();
 await page.waitForURL(url=>url.pathname==='/prompts');
 }finally{await browser.close()}
}
