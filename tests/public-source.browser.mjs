import assert from "node:assert/strict";
import lock from "../composition.lock.json" with { type: "json" };
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
for (const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width,height:830},isMobile:width<500,hasTouch:width<500});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(navigator,"clipboard",{value:{writeText:async value=>window.copied=value}}));
    await page.goto(process.argv[2]+"/release#inspect-source");
    const panel = page.locator("#inspect-source");
    await panel.locator("summary").press("Enter");
    const sent = [];
    page.on("request", request => {
      const url = new URL(request.url());
      const body = request.postData() || "";
      // Cloudflare may finish its first-party browser check after page load.
      // Still fail for any request carrying fixture or file content.
      if (/user:secret|demo.program|Changed copy|app.manifest.json|app-composer-guestbook|app-composer-showcase/i.test(body + url.href)) {
        sent.push("fixture");
      } else if (!(url.origin === new URL(process.argv[2]).origin &&
          url.pathname.startsWith("/cdn-cgi/challenge-platform/") && request.method() === "POST") &&
          (url.hostname.endsWith("github.com") || request.method() !== "GET")) {
        sent.push(request.method());
      }
    });
    const choose = buffer => panel.locator("[data-file]").setInputFiles({name:"app.manifest.json",mimeType:"application/json",buffer});
    const status = panel.locator("[data-preview]");
    const pin = lock.apps[0];
    const repo = panel.locator("[data-repo]");
    await repo.fill("https://user:secret@github.com/demo/program");
    await panel.locator("[data-commit]").fill(pin.commit);
    await panel.locator("[type=submit]").click();
    assert.match(await panel.locator("[data-error]").innerText(), /owner\/repository/);
    assert(await panel.locator("[data-review]").isHidden());
    await repo.fill(pin.repository.replace("https://github.com/",""));
    await panel.locator("[data-commit]").press("Enter");
    await choose(Buffer.alloc(65537));
    await status.filter({hasText:"64 KB"}).waitFor();
    await choose(Buffer.from(JSON.stringify({...pin.manifest, name:"Changed copy"})));
    await status.filter({hasText:"differs"}).waitFor();
    for (const app of lock.apps) {
      await panel.locator('[data-example="'+app.id+'"]').click();
      assert.equal(await panel.locator("[data-github]").getAttribute("href"),app.repository+"/commit/"+app.commit);
      await panel.locator("[data-copy-check]").click();
      assert.equal(await page.evaluate(()=>window.copied),"node scripts/inspect-mounted-sources.mjs "+app.repository.slice(19)+" "+app.commit);
      await choose(Buffer.from(JSON.stringify(app.manifest)));
      await status.filter({hasText:"Matches the pinned manifest."}).waitFor();
      assert((await status.innerText()).includes(app.manifestDigest));
    }
    if (process.env.REVIEW) await panel.screenshot({path:process.env.REVIEW+width+".jpg"});
    await repo.fill("other/app");
    assert(await panel.locator("[data-review]").isHidden());
    assert.equal(await status.textContent(),"");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(sent,[]);
    assert.deepEqual(errors,[]);
    console.log(width,"repository entry, copy, local manifest checks and stale state passed");
  } finally { await browser.close(); }
}
