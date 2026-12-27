import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
const { chromium, webkit } = await loadPlaywright();
for (const browser of [chromium, webkit]) {
  const b = await browser.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let videos = 0;
    await p.context().route("https://www.youtube.com/**", (r) => {
      videos++;
      assert.match(r.request().url(), /embed\/H0CurEZ8Ylw\?enablejsapi=1/);
      return r.fulfill({
        contentType: "text/html",
        body: `<body><script>
onmessage=e=>{if(e.source!==parent)return; const m=JSON.parse(e.data);
if(m.event==="listening")parent.postMessage(JSON.stringify({event:"onReady"}),e.origin);
if(m.func==="setVolume")document.body.textContent=String(m.args[0])}
</script>`,
      });
    });
    await p.goto(
      (process.argv[2] || "http://127.0.0.1:4378/spin") + "?sp16=jam",
      { waitUntil: "networkidle" },
    );
    const fader = (k) => p.locator('[data-var="' + k + '"]');
    const mute = (k) => p.locator('[data-mix="' + k + '"]').click();
    const act = (k) => p.locator('#sp16 [data-do="' + k + '"]').click();
    const set = async (k, x) =>
      fader(k).evaluate((n, x) => {
        n.value = x;
        n.dispatchEvent(new Event("input", { bubbles: true }));
      }, x);
    for (const k of ["clickVolume", "drumVolume", "bandVolume"]) {
      await set(k, 0.4);
      await mute(k);
      assert.equal(await fader(k).inputValue(), "0");
      await mute(k);
      assert.equal(await fader(k).inputValue(), "0.4");
    }
    await set("volume", 0.5);
    assert.equal(videos, 0);
    await p.locator("#jam-video").selectOption("2");
    const popup = p.waitForEvent("popup");
    await p.locator("#jam-link").click();
    const w = await popup;
    w.setDefaultTimeout(7500);
    const verify = async (x) =>
      w.frameLocator("iframe").getByText(String(x), { exact: true }).waitFor();
    await verify(20);
    await mute("bandVolume");
    await verify(0);
    await mute("bandVolume");
    await verify(20);
    await set("bandVolume", 0.9);
    await verify(45);
    await set("drumVolume", 0.85);
    await verify(45);
    assert.match(await p.locator("#sp-lcd").innerText(), /105 BPM/);
    const closed = w.waitForEvent("close");
    await act("panic");
    await closed;
    assert.equal(videos, 1);
    const audio = await p.evaluate(async () => {
      const { Engine } = await import("/sp16/audio.js");
      const { fresh, validate } = await import("/sp16/project.js");
      const project = fresh();
      delete project.drumVolume;
      delete project.clickVolume;
      validate(project);
      const peaks = [];
      for (const test of ["drums", "silent", "click", "backing"]) {
        const engine = new Engine(() => project);
        project.drumVolume = +(test === "drums");
        project.clickVolume = +(test === "click");
        project.backing = 0;
        project.bandVolume = +(test === "backing");
        engine.ctx = new OfflineAudioContext(2, 22050, 44100);
        engine.ensure();
        engine.mixer.hit(project, 0, 1, 0.01);
        engine.mixer.click(0.25, true);
        engine.mixer.band.play(0.01, 0, 0.15);
        const out = (await engine.ctx.startRendering()).getChannelData(0);
        peaks.push(Math.max(...out.map(Math.abs)));
      }
      return peaks;
    });
    console.log(browser.name(), { audio, errors, videos });
    assert.equal(audio[1], 0);
    for (const i of [0, 2, 3]) assert(audio[i] > 0.001);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
