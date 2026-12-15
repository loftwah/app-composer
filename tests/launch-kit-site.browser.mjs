import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {unzip} from "../lib/launch-kit/archive.mjs";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const base=new URL(process.argv[2]).origin;
const fixture="tests/fixtures/launch-kit/night-signal-v1.zip";
const original=readFileSync(fixture);
const source=unzip(new Uint8Array(original));
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const browser=await engine.launch();
 try{
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  const leaks=[];
  page.on("console", message=>{
    if(/violates.*content security policy/i.test(message.text()))leaks.push(message.text().slice(0,100));
  });
  page.on("request",r=>{if(r.method()==="POST"&&r.postData()?.includes("Night Signal"))leaks.push("post");});
  const download=async selector=>{
   const [item]=await Promise.all([page.waitForEvent("download"),page.locator(selector).click()]);
   return readFileSync(await item.path());
  };
  // Pick the ZIP while the editor module is still in transit.
  let resume;
  const gate=new Promise(resolve=>{resume=resolve});
  const hold=async route=>{
    if(route.request().url().includes("launch-kit.astro") && route.request().url().includes("script"))await gate;
    await route.continue();
  };
  await page.route("**/*",hold);
  await page.goto(base+"/init/launch-kit",{waitUntil:"commit"});
  await page.locator("#kit-file").setInputFiles(fixture);
  resume();
  await page.locator("#kit-adopt").click();
  await page.locator("#kit-preview").click();
  const startImmediately=async view=>{
    const button=view.locator("#start");
    if(width<500)await button.tap();
    else await button.click();
    assert.match(await button.innerText(),/Pause/);
    await view.locator("#reset").click();
  };
  const exercise=async view=>{
    await startImmediately(view);
    assert.equal(await view.locator("h1").innerText(),"Night Signal");
    await view.locator(".icon").evaluate(icon=>icon.decode());
    assert.equal(await view.locator("body").evaluate(body=>getComputedStyle(body).margin),"0px");
    await view.locator("#minutes").selectOption("5");
    await view.locator("#start").click();
    assert.match(await view.locator("#start").innerText(),/Pause/);
    await view.locator("#start").click();
    assert.match(await view.locator("#start").innerText(),/Resume/);
    await view.locator("#reset").click();
    assert.match(await view.locator("#clock").innerText(),/^0?5:00$/);
    await view.locator("#minutes").selectOption("custom");
    const field=view.locator("#custom");
    for(const invalid of ["","0","1.5","181"]){
      await field.fill(invalid);
      assert(await view.locator("#start").isDisabled());
      assert.match(await view.locator("#state").innerText(),/whole number/);
    }
    await field.fill("73");
    assert.equal(await view.locator("#clock").innerText(),"73:00");
    await view.locator("#start").click();
    assert(await field.isDisabled());
    await view.locator("#progress").evaluate(bar=>{
      const scope=bar.ownerDocument.defaultView;
      const now=scope.Date.now;
      scope.Date.now=()=>now()+74000;
      bar.ownerDocument.dispatchEvent(new scope.Event("visibilitychange"));
      scope.Date.now=now;
    });
    assert.match(await view.locator("#clock").innerText(),/^71:4/);
    assert(await view.locator("#progress").evaluate(bar=>bar.value>=74000));
    await view.locator("#reset").click();
    assert.equal(await view.locator("#progress").evaluate(bar=>bar.value),0);
    assert(await view.locator("body").evaluate(body=>body.scrollWidth<=innerWidth+1));
  };
  await exercise(page.frameLocator("#kit-frame"));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await page.locator("#kit-frame").screenshot({path:process.env.REVIEW+width+".png"});
  await page.reload();
  assert.deepEqual(await download("#kit-original"),original);
  await page.fill("#kit-site-url","https://example.test/listen/?key=example");
  await page.locator("#kit-site-form button").click();
  await page.locator("#kit-site-status").filter({hasText:"HTTPS"}).waitFor();
  await page.fill("#kit-site-url","https://example.test/listen");
  const site=unzip(new Uint8Array(await download("#kit-site-form button")));
  for(const [name,bytes] of source)if(name.endsWith(".png"))assert.deepEqual(site.get(name),bytes);
  assert(!site.has("head.html")&&!site.has("launch-kit.json"));
  assert.equal(JSON.parse(new TextDecoder().decode(site.get("site.webmanifest"))).scope,"/listen/");
  const app=await page.context().newPage();
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  await app.route("**/*",async route=>{
    const url=new URL(route.request().url());
    assert.equal(url.origin,"https://example.test");
    const name=url.pathname.slice("/listen/".length)||"index.html";
    if(name==="app.js")await pending;
    const type={"index.html":"text/html","app.css":"text/css","app.js":"text/javascript","site.webmanifest":"application/manifest+json"}[name]||"image/png";
    return site.has(name)?route.fulfill({body:Buffer.from(site.get(name)),contentType:type}):route.fulfill({status:404});
  });
  await app.goto("https://example.test/listen/",{waitUntil:"commit"});
  await app.locator("#start").waitFor();
  assert(await app.locator("#start").isDisabled());
  assert(await app.locator("#minutes").isDisabled());
  release();
  await app.waitForLoadState();
  await exercise(app);
  assert.equal(await app.title(),"Night Signal");
  await app.locator("#start").click();
  assert.match(await app.title(),/ · Night Signal$/);
  await app.evaluate(()=>{
    const now=Date.now;
    Date.now=()=>now()+74*60000;
    document.dispatchEvent(new Event("visibilitychange"));
    Date.now=now;
  });
  assert.equal(await app.locator("#start").innerText(),"Start again");
  assert.equal(await app.title(),"Night Signal");
  assert.equal(await app.locator("#progress").evaluate(bar=>bar.position),1);
  await startImmediately(app);
  assert.equal(await app.locator('meta[property="og:image"]').getAttribute("content"),"https://example.test/listen/social-1200x630.png");
  await page.click("#kit-forget");
  await page.locator("#kit-adopted").waitFor({state:"hidden"});
  await page.reload();
  await page.locator("#kit-file").setInputFiles(fixture);
  await page.locator('input[name="icons"]').uncheck();
  await page.locator('input[name="social"]').uncheck();
  await page.click("#kit-adopt");
  await page.fill("#kit-site-url","https://example.test");
  const minimal=unzip(new Uint8Array(await download("#kit-site-form button")));
  assert.deepEqual([...minimal.keys()].sort(),["app.css","app.js","index.html"]);
  assert.deepEqual(leaks,[]);
  // Request interception disables browser caching. Reopen the saved draft
  // twice without it and start the preview before any other interaction.
  const warm=await context.newPage();
  for(let pass=0;pass<2;pass++){
    await warm.goto(base+"/init/launch-kit");
    await warm.locator("#kit-preview").click();
    await startImmediately(warm.frameLocator("#kit-frame"));
  }
  console.log(width,"preview, timer, retained ZIP, site replay, clear and selective export passed");
 }finally{await browser.close()}
}
