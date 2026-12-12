import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '/Users/deanlofts/gits/app-composer-ldraw/node_modules/playwright/index.mjs';

const sourceDirectory=dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) throw new Error('Pass a directory for captures and measurements.');
const output=resolve(process.argv[2]);
await mkdir(output,{recursive:true});
const config=JSON.parse(await readFile(join(sourceDirectory,'palette-roles.json'),'utf8'));
const css=await readFile(join(sourceDirectory,'palette-preview.css'),'utf8');
const origin='https://maestro.loftwah.com';
const live=await fetch(origin+'/build.json',{cache:'no-store'}).then(r=>r.json());
assert.equal(live.commit,config.source);
const brand=await fetch(origin+'/brand/composer-icon-tile-20261022b.svg').then(r=>r.text());
assert.match(brand,/#fc5b05/);
const diffPath='/discover';
const academyPath='/maestro-academy/';
const source=await fetch(origin+academyPath+'publication.json').then(r=>r.json());
assert.deepEqual(source.items,[]);

function channels(value) {
  if(value.startsWith('#')) return value.slice(1).match(/../g).map(channel=>parseInt(channel,16));
  const result=value.match(/\d+(?:\.\d+)?/g);
  assert.ok(result?.length>=3,value);
  return result.slice(0,3).map(Number);
}
function luminance(value) {
  return channels(value).map(val=>{
    const normal=val/255;
    return normal<=.04045?normal/12.92:((normal+.055)/1.055)**2.4;
  }).reduce((sum,channel,index)=>sum+channel*[.2126,.7152,.0722][index],0);
}
function contrast(one,two) {
  const [l,d]=[luminance(one),luminance(two)].sort((a,b)=>b-a);
  return Number(((l+.05)/(d+.05)).toFixed(2));
}
const browser=await chromium.launch({channel:'chrome'});
const results=[];
try{
 for(const [theme,width] of [['light',390],['dark',390],['light',1440],['dark',1440]]){
  const geometry=new Map();
  for(const [variant,entry] of Object.entries(config.variants)){
   const palette=entry[theme];
   const base=config.neutral[theme];
   assert.ok(contrast(palette.accent,base.surface)>=4.5);
   assert.ok(contrast(palette.hover,base.surface)>=4.5);
   assert.ok(contrast(palette.pressed,base.surface)>=4.5);
   const context=await browser.newContext({viewport:{width,height:844},colorScheme:theme,reducedMotion:'reduce'});
   await context.addInitScript(scheme=>localStorage.setItem('composer-theme',scheme),theme);
   await context.route('**/brand/composer-icon-tile-20261022b.svg',route=>route.fulfill({
      contentType:'image/svg+xml',
      body:brand.replaceAll('#fc5b05',palette.accent).replaceAll(/#fff(?=")/g,palette.onAction),
   }));
   const page=await context.newPage();
   const apply=async screen=>{
    await page.evaluate(({screen,css,palette,base})=>{
      const root=document.documentElement;
      root.dataset.palettePreview='true';
      const roles={
        'palette-paper':base.paper,
        'palette-accent':palette.accent,
        'palette-hover':palette.hover,
        'palette-pressed':palette.pressed,
        'color-background':base.paper,
        'color-brand':palette.accent,
        'color-accent':palette.accent,
        'color-accent-hover':palette.hover,
        'color-action':palette.accent,
        'color-action-hover':palette.hover,
        'color-action-pressed':palette.pressed,
        'color-on-action':palette.onAction,
        'color-focus':palette.accent,
        'color-selected':palette.selected,
        'composer-brand':palette.accent,
        'composer-accent':palette.accent,
        'composer-accent-hover':palette.hover,
        'composer-action':palette.accent,
        'composer-action-hover':palette.hover,
        'composer-action-pressed':palette.pressed,
        'composer-on-action':palette.onAction,
        'composer-focus':palette.accent,
        'composer-selected':palette.selected,
      };
      for(const [role,value] of Object.entries(roles)) root.style.setProperty('--'+role,value);
      if(screen==='academy') document.querySelector('nav a').classList.add('palette-academy-return');
      const sheet=new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,sheet];
    },{screen,css,palette,base});
   };
   const record=async(surface,action)=>{
    await page.evaluate(()=>document.fonts.ready);
    await action.focus();
    const observed=await action.evaluate(el=>({
      rectangle:{width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height},
      focusVisible:el.matches(':focus-visible'),
      outline:getComputedStyle(el).outlineColor,
      foreground:getComputedStyle(el).color,
      focusStyle:getComputedStyle(el).outlineStyle,
      paper:getComputedStyle(document.body).backgroundColor,
      viewport:innerWidth,
      horizontalOverflow:document.documentElement.scrollWidth>innerWidth
    }));
    assert.equal(observed.horizontalOverflow,false);
    assert.equal(observed.focusVisible,true);
    assert.equal(observed.focusStyle,'solid');
    assert.deepEqual(channels(observed.outline),channels(palette.accent));
    const focusContrast=contrast(observed.outline,observed.paper);
    assert.ok(focusContrast>=3);
    const surfaceKey=theme+'/'+width+'/'+surface;
    if(geometry.has(surfaceKey)) assert.deepEqual(geometry.get(surfaceKey),observed.rectangle);
    else geometry.set(surfaceKey,observed.rectangle);
    await page.screenshot({path:join(output,`${variant}-${surface}-${width}-${theme}.png`)});
    return {...observed,focusContrast};
   };
   try{
    await page.goto(origin+diffPath);
    await apply('maestro');
    const search=page.getByRole('button',{name:'Search Maestro',exact:true});
    const maestro=await record('maestro',search);
    await search.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Search Maestro',exact:true});
    await dialog.getByRole('searchbox').fill('Maestro Academy');
    await dialog.getByRole('link',{name:'Maestro Academy',exact:true}).click();
    await page.waitForURL(origin+academyPath);
    await apply('academy');
    const home=page.getByRole('link',{name:'Maestro',exact:true});
    const academy=await record('academy',home);
    assert.equal(await page.locator('main').innerText(),'Maestro Academy');
    assert.equal(await page.getByRole('link').count(),1);
    const session=await page.context().newCDPSession(page);
    await session.send('Emulation.setEmulatedMedia',{features:[
      {name:'prefers-color-scheme',value:theme},
      {name:'prefers-reduced-transparency',value:'reduce'},
    ]});
    const nav=await page.locator('nav').evaluate(el=>({
      blur:getComputedStyle(el).backdropFilter,
      background:getComputedStyle(el).backgroundColor,
      reduced:matchMedia('(prefers-reduced-transparency: reduce)').matches
    }));
    assert.equal(nav.reduced,true);
    assert.equal(nav.blur,'none');
    assert.deepEqual(channels(nav.background),channels(theme==='light'?'#f2f2f2':'#25272d'));
    await home.hover();
    const hover=await home.evaluate(el=>getComputedStyle(el).color);
    assert.deepEqual(channels(hover),channels(palette.hover));
    const box=await home.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    const pressed=await home.evaluate(el=>getComputedStyle(el).color);
    assert.deepEqual(channels(pressed),channels(palette.pressed));
    await page.mouse.up();
    await page.waitForURL(origin+'/');
    results.push({theme,width,variant,maestro,academy,nav,hoverContrast:contrast(hover,nav.background),
      pressedContrast:contrast(pressed,nav.background),launcherToAcademyToMaestro:true});
   }finally{await context.close();}
  }
 }
}finally{await browser.close();}
await writeFile(join(output,'variant-browser-evidence.json'),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify({browser:'Chromium',rows:results.length,minFocus:Math.min(...results.flatMap(r=>[r.maestro.focusContrast,r.academy.focusContrast])),minHover:Math.min(...results.map(r=>r.hoverContrast)),minPressed:Math.min(...results.map(r=>r.pressedContrast))}));
