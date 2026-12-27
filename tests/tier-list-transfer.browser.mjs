import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const address = process.argv[2] + "/share/experiences/tier-list";
for (const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser = await engine.launch();
  const errors = [];
  const visit = async () => {
    const page = await browser.newPage({ viewport:{width,height:820}, hasTouch:width<500, isMobile:width<500 });
    page.setDefaultTimeout(10000);
    page.on("pageerror",e => errors.push(e.message));
    await page.goto(address);
    await page.waitForSelector("[data-tier-save]:enabled");
    return page;
  };
  const hit = async (page,key) => {
    const button = page.locator("[data-tier-"+key+"]").first();
    await button.waitFor({state:"visible"});
    return width < 500 ? button.tap() : button.press("Enter");
  };
  const download = async page => {
    const [file] = await Promise.all([page.waitForEvent("download"),hit(page,"save")]);
    return readFile(await file.path());
  };
  try {
    const author = await visit();
    await author.fill("[data-tier-title]","What goes in my bag?");
    await author.fill("[data-tier-add-text]","Unadded idea");
    await hit(author,"paste");
    assert(await author.locator("[data-tier-lines]:focus").count());
    await author.fill("[data-tier-lines]","1\tNotebook\tPencil\nWorth the space\tCamera\n4\tCharger\n3\tSpare socks");
    await hit(author,"preview");
    assert.equal(await author.locator("[data-tier-entry]").count(),0);
    assert.equal(await author.locator("#tier-review-title:focus").count(),1);
    if (process.env.REVIEW) await author.locator(".tier-stage").screenshot({path:process.env.REVIEW+width+"-paste.jpg"});
    await hit(author,"apply");
    await author.locator('[data-tier-order="later"]').first().press("Enter");
    assert.equal(await author.locator("[data-tier-entry]").first().inputValue(),"Pencil");
    assert(await author.locator("[data-tier-undo]").isHidden());
    await author.locator("[data-tier-move]").last().selectOption("1");
    assert.equal(await author.locator("[data-tier-entry]:focus").inputValue(),"Charger");
    const data = await download(author);
    const expected = {schema:"composer.tier-list/1",title:"What goes in my bag?", rows:[["Pencil","Notebook"],["Camera","Charger"],["Spare socks"],[]]};
    assert.deepEqual(JSON.parse(data),expected);
    assert.equal(await author.inputValue("[data-tier-add-text]"),"Unadded idea");

    const friend = await visit();
    await hit(friend,"starter");
    const before = await download(friend);
    const choose = async buffer => {
      const [picker] = await Promise.all([friend.waitForEvent("filechooser"),hit(friend,"open")]);
      await picker.setFiles({name:"tier-list.json",mimeType:"application/json",buffer});
    };
    await choose(Buffer.from(JSON.stringify({...expected,byline:"not allowed"})));
    await friend.getByText(/Choose a Tier List file/).waitFor();
    assert.deepEqual(await download(friend),before);
    await choose(data);
    await hit(friend,"cancel");
    assert.deepEqual(await download(friend),before);
    await choose(data);
    await friend.waitForSelector("[data-tier-review]");
    await friend.fill("[data-tier-title]","Still editing");
    assert(await friend.locator("[data-tier-review]").isHidden());
    await choose(data);
    await friend.waitForSelector("[data-tier-review]");
    if (process.env.REVIEW) await friend.locator("[data-tier-review]").screenshot({path:process.env.REVIEW+width+"-restore.jpg"});
    await hit(friend,"apply");
    assert.deepEqual(await download(friend),data);
    await hit(friend,"undo");
    assert.deepEqual(JSON.parse(await download(friend)),{...JSON.parse(before),title:"Still editing"});
    await choose(data);
    await friend.waitForSelector("[data-tier-review]");
    await hit(friend,"apply");
    assert.deepEqual(await download(friend),data);
    await hit(friend,"paste");
    await friend.fill("[data-tier-lines]","Water\nKeys");
    await hit(friend,"preview");
    await hit(friend,"apply");
    assert.equal(await friend.locator("[data-tier-entry]").count(),7);
    await hit(friend,"undo");
    assert.deepEqual(await download(friend),data);
    assert(await friend.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(new URL(friend.url()).hash,"");
    const [png] = await Promise.all([friend.waitForEvent("download"),friend.click("[data-download]")]);
    const image = await readFile(await png.path());
    assert.equal(image.readUInt32BE(16),1080);
    if (process.env.REVIEW) await png.saveAs(process.env.REVIEW+width+".png");
    assert.deepEqual(errors,[]);
    console.log(width,"spreadsheet, moves, cancel, stale preview, restore, undo and PNG passed");
  } finally { await browser.close(); }
}
