// Isolate the real editor control. No owner session or delivery requests.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const js=execFileSync(process.env.ESBUILD_BINARY_PATH || "esbuild",
  ["--bundle","--loader=tsx","--jsx=automatic","--minify"],{encoding:"utf8",input:`
import {createRoot} from "react-dom/client";
import {MelbourneSchedule,useMelbourneSchedule} from "./src/plugins/melbourne-schedule";
function Editor(){
  const field=useMelbourneSchedule();
  return <div className="composer-share-calendar sc-form">
    <button onClick={()=>field.change("2027-04-04T02:30","2027-04-03T15:30:12.000Z")}>Reopen</button>
    <MelbourneSchedule field={field} disabled={false}/>
    <output>{field.instant}</output>
  </div>
}
createRoot(document.querySelector("main")).render(<Editor/>);
`});
for (const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:750},timezoneId:"America/New_York",isMobile:width<500,hasTouch:width<500});
    await page.setContent('<meta name="viewport" content="width=device-width"><main></main>');
    await page.addStyleTag({content:"*{box-sizing:border-box}body{font-family:system-ui}"+readFileSync("src/plugins/share-calendar-page.css","utf8").replace(/^@import[^;]*;/,"")});
    await page.addScriptTag({content:js});
    await page.getByText("Reopen").click({timeout:4000});
    const value=page.locator("output");
    assert.equal(await value.textContent(),"2027-04-03T15:30:12.000Z");
    const select=page.locator("select");
    assert.equal(await select.inputValue(),"2027-04-03T15:30:00.000Z");
    await select.selectOption({index:1});
    assert.equal(await value.textContent(),"2027-04-03T16:30:00.000Z");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.REVIEW) await page.screenshot({path:process.env.REVIEW+width+".png"});
    await page.locator("input").fill("2027-10-03T02:30");
    assert.equal(await value.textContent(),"");
    assert.equal(await select.count(),0);
    assert.match(await page.locator("#sc-time-preview").innerText(),/skip/);
    await page.locator("input").fill("2027-10-03T03:30");
    assert.equal(await value.textContent(),"2027-10-02T16:30:00.000Z");
    console.log(width,"reopen, repeated hour, skipped hour and recovery passed");
  } finally {await browser.close();}
}
