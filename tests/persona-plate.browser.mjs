import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { personaPacks } from "../src/lib/persona-packs.ts";
import { publicPageCanonical } from "../src/lib/public-pages.mjs";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.argv[2];

for (const [engine, width] of [[chromium,1440], [webkit,390], [chromium,320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width,height:850},hasTouch:width<500,isMobile:width<500});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const hit = async selector => {
      const target = page.locator(selector);
      await target.waitFor();
      return width < 500 ? target.tap() : target.press("Enter");
    };
    const play = async pack => {
      for(let i = 0; i < pack.questionCount; i++) await hit('[data-persona-choice="0"]');
      await page.waitForSelector("[data-persona-result]");
    };
    const images = new Set();
    for (const pack of Object.values(personaPacks)) {
      if(width === 1440) {
        for (const id of pack.ids) {
          const path = pack.path + "/types/" + id;
          const canonical = publicPageCanonical(path).href;
          const outcome = pack.outcome(id);
          const response = await page.request.get(base + path);
          assert.equal(response.status(),200,path);
          const html = await response.text();
          for(const value of [canonical, canonical+".png", outcome.archetype, outcome.href]) assert(html.includes(value),value);
          const png = await page.request.get(base + path + ".png");
          assert.equal(png.headers()["content-type"],"image/png",path);
          const bytes = await png.body();
          assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200,630]);
          images.add(createHash("sha256").update(bytes).digest("hex"));
        }
        const other = pack.game === "developer-type" ? "ruby" : "workers";
        for(const id of [other,"constructor","unknown.png"]) {
          assert.equal((await page.request.get(base + pack.path + "/types/" + id)).status(),404);
        }
      }
      const requested = [];
      const observe = request => { if(request.url().includes("/types/")) requested.push(request.url()); };
      page.on("request",observe);
      await page.goto(base+pack.path,{waitUntil:"domcontentloaded"});
      await page.waitForSelector("[data-persona-choice]:enabled");
      await play(pack);
      await page.fill("[data-byline]","Private example");
      const id = pack.resolve(Array(pack.questionCount).fill(0));
      const path = pack.path + "/types/" + id;
      assert.equal(await page.inputValue("[data-persona-link]"),base + pack.resultPath(id));
      assert.equal(await page.getAttribute("[data-persona-type-page]","href"),path);
      assert.deepEqual(requested,[]);
      page.off("request",observe);
      const [tab] = await Promise.all([page.waitForEvent("popup"),hit("[data-persona-type-page]")]);
      await tab.waitForSelector("article.guide");
      assert.equal(tab.url(),base+path);
      assert.equal(await tab.textContent("main h1"),pack.outcome(id).archetype);
      assert(!((await tab.content()).includes("Private example")));
      assert.equal(await tab.locator(".guide nav li").count(),8);
      assert.equal(await tab.getAttribute("meta[property='og:image']","content"),publicPageCanonical(path).href + ".png");
      assert.equal(await tab.getAttribute("meta[name='twitter:image']","content"),publicPageCanonical(path).href + ".png");
      assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(process.env.REVIEW)await tab.locator("article.guide").screenshot({path:process.env.REVIEW+width+pack.game+".jpg"});
      const [download] = await Promise.all([tab.waitForEvent("download"),tab.locator(".guide [download]").click()]);
      assert.equal((await readFile(await download.path())).readUInt32BE(16),1200);
      await tab.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
      await tab.locator("[data-copy-type]").click();
      await tab.waitForSelector("[data-type-url]");
      assert.equal(await tab.inputValue("[data-type-url]"), publicPageCanonical(path).href);
      await tab.locator("[data-take]").click();
      await tab.waitForSelector("[data-persona-question]");
      assert.equal(tab.url(),base+pack.path);
      await tab.close();
      await page.goto(base + path, {waitUntil:"domcontentloaded"});
      await hit("[data-remix]");
      await page.waitForSelector("[data-persona-remix][open]");
      await page.fill("[data-persona-draft-title]","Private draft");
      await hit("[data-persona-draft-play]");
      await play(pack);
      assert(await page.locator("[data-persona-type-page]").isHidden());
      assert.equal(await page.locator("[data-persona-type-page]").getAttribute("href"),null);
      assert.equal(await page.inputValue("[data-persona-link]"),"");
      console.log(width,pack.game,"quiz, guide, PNG, clipboard fallback, fresh quiz, private draft passed");
    }
    if(width === 1440) assert.equal(images.size,16);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
