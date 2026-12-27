import assert from "node:assert/strict";
import { connectSpin } from "../scripts/sp16-client.mjs";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.argv[2] || "http://127.0.0.1:4378/spin?sp16=1";
const origin = new URL(url).origin;
const fixture = process.argv.includes("--fixture");
const client = await connectSpin(origin);
const list = async () =>
  (await client.callTool({ name: "spin_list_sessions", arguments: {} }))
    .structuredContent.sessions;
const call = async (session, action, args = {}, id = crypto.randomUUID()) => {
  const reply = await client.callTool({
    name: "spin_command",
    arguments: { session, action, id, ...args },
  });
  return reply.structuredContent ?? { status: "invalid", error: reply.content };
};
async function until(test, label) {
  for (let i = 0; i < 60; i++) {
    const value = await test();
    if (value) return value;
    await wait(100);
  }
  throw Error("Timed out waiting for " + label);
}
async function connectPage(browser, allow) {
  const page = await browser.newPage();
  page.setDefaultTimeout(11000);
  page.on("pageerror", (err) => console.error(err.message));
  page.on("popup", (popup) =>
    popup.on("pageerror", (err) => console.error(err.message)),
  );
  if (fixture) {
    await page.route(url, (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<main></main><script type="module" src="/test.js"></script>',
      }),
    );
    await page.route(origin + "/test.js", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        body: `
      import {mountBridge} from '/sp16/bridge.js'
      let bpm=96
      const context = new AudioContext()
      document.addEventListener('click',()=>context.resume())
      mountBridge(document.querySelector("main"),cmd=>{
        if(cmd.action==="tempo") bpm=cmd.value
        if(cmd.action==="hit") {
          const oscillator=context.createOscillator()
          const gain=context.createGain()
          gain.gain.value=.03
          oscillator.connect(gain).connect(context.destination)
          oscillator.start()
          oscillator.stop(context.currentTime+.15)
        }
        return {bpm}
      })
    `,
      }),
    );
    await page.route(origin + "/sp16/*", async (r) => {
      const file = new URL(r.request().url()).pathname.split("/").pop();
      if (!["bridge.js", "bridge.css", "protocol.js"].includes(file))
        return r.abort();
      return r.fulfill({
        contentType: file.endsWith("css") ? "text/css" : "text/javascript",
        body: await readFile("public/sp16/" + file),
      });
    });
  }
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.peak = 0;
    window.sources = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.sources++;
      return start.apply(this, args);
    };
    AudioNode.prototype.connect = function (destination, ...args) {
      if (
        destination === this.context.destination &&
        this.context instanceof AudioContext
      ) {
        const analyser = this.context.createAnalyser();
        connect.call(this, analyser);
        const samples = new Float32Array(2048);
        const timer = setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          window.peak = Math.max(window.peak, ...samples);
        }, 15);
        setTimeout(() => clearInterval(timer), 30000);
      }
      return connect.call(this, destination, ...args);
    };
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!fixture) await page.locator("#sp16 [data-do=agent]").click();
  if (allow)
    for (const value of ["perform", "edit", "save", "wheel"])
      await page.locator(`fieldset input[value="${value}"]`).check();
  await page.locator("[data-pair]").click();
  await page.locator(".sp-agent-active").waitFor();
  const label = await page.locator(".sp-agent-active").textContent();
  const session = (await list()).find((s) =>
    label.includes(s.session.slice(0, 8)),
  )?.session;
  assert.ok(session);
  return { page, session };
}
try {
  assert.equal(
    (
      await fetch("http://127.0.0.1:47161/pair", {
        method: "POST",
        headers: { origin: "https://example.org" },
      })
    ).status,
    403,
  );
  for (const engine of (process.env.SP_BROWSER || "chromium,webkit").split(
    ",",
  )) {
    const browser = await pw[engine].launch();
    try {
      const { page, session } = await connectPage(browser, true);
      const second = await connectPage(browser, false);
      assert.equal((await list()).length, 2);
      assert.equal(
        (await call(second.session, "hit", { pad: 1, value: 1 })).status,
        "rejected",
      );
      assert.equal(
        (await call(session, "tempo", { value: 400 })).status,
        "rejected",
      );
      assert.equal(
        (await call(session, "hit", { pad: 200, value: 1 })).status,
        "invalid",
      );
      assert.equal(
        (await call(session, "tempo", { value: 174 })).status,
        "executed",
      );
      const { result } = await call(session, "state");
      assert.equal(result.bpm, 174);
      assert.notEqual((await call(second.session, "state")).result.bpm, 174);
      const hit = () => call(session, "hit", { pad: 0, value: 0.6 }, "retry");
      const response = await hit();
      assert.equal(response.status, "executed");
      assert.deepEqual(await hit(), response);
      const peak = await until(() => page.evaluate(() => window.peak), "audio");
      const sources = await page.evaluate(() => window.sources);
      if (!fixture) assert.equal(sources, 1);
      console.log(engine, { fixture, bpm: result.bpm, peak, sources });
      await page.locator("[data-pause]").click();
      assert.equal((await call(session, "play")).status, "rejected");
      await page.locator("[data-pause]").click();
      await second.page.locator(".sp-agent-active").click();
      await until(async () => (await list()).length === 1, "revocation");
      assert.equal((await call(second.session, "state")).status, "rejected");
      if (!fixture) {
        await page.locator("#sp16 [data-view=live]").click();
        const popup = page.waitForEvent("popup");
        await page.locator("#sp16 [data-do=overlay]").click();
        const view = await popup;
        await view.getByText(/174 BPM/).waitFor({ timeout: 6000 });
        const command = async (action, args = {}, status = "executed") => {
          const out = await call(session, action, args);
          assert.equal(out.status, status, JSON.stringify({ action, out }));
          return out.result;
        };
        await wait(1050);
        const tracks = await command("backings");
        assert.ok(tracks.length >= 24 && tracks[3].bpm === 93);
        await command("backing", { value: 3 });
        await command("band", { value: 0.44 });
        await command("click", { value: 0.18 });
        await command("count_in", { value: 2 });
        const readPeak = async () => {
          await page.evaluate(() => (window.peak = 0));
          await wait(1100);
          return page.evaluate(() => window.peak);
        };
        const loud = await readPeak();
        await command("talk", { value: 1 });
        await wait(450);
        const quiet = await readPeak();
        await command("talk", { value: 0 });
        await wait(450);
        const restored = await readPeak();
        console.log(engine, { loud, quiet, restored });
        assert.ok(quiet > 0 && quiet < loud * 0.6 && restored > quiet * 1.5);
        assert.equal(
          await page.locator('[data-var="bandVolume"]').inputValue(),
          "0.44",
        );
        await command("loop", { when: "bars", bars: 8, value: 1 }, "queued");
        await command("cancel");
        assert.equal((await command("state")).queued.length, 0);
        await command("backing", { value: -1 });
        await command("stop");
        await command("count_in", { value: 0 });
        await command("tempo", { value: 174 });
        await command("set_step", { pad: 2, step: 3, value: 0.54 });
        assert.ok(
          (await command("get_pattern")).hits.some(
            (h) => h.pad === 2 && h.step === 3 && h.velocity === 0.54,
          ),
        );
        await command("level", { pad: 2, value: 0.35 });
        assert.equal((await command("get_mix"))[2].volume, 0.35);
        assert.equal(
          (await call(session, "export", { value: "wav" })).status,
          "rejected",
        );
        await wait(1050);
        const kits = await command("kits");
        assert.ok(kits.length >= 50);
        assert.equal((await command("kit", { value: 3 })).kit, kits[3].name);
        assert.equal((await command("effect", { value: "dub" })).effect, "dub");
        await command("effect", { value: "clean" });
        await command("tap");
        assert.equal((await command("record")).recording, "REC");
        await command("stop");
        await command("undo");
        await command("redo");
        assert.equal((await command("overdub")).recording, "DUB");
        await command("stop");
        const jungle = (await command("presets")).find(
          (p) => p.genre === "Jungle",
        );
        assert.ok(jungle);
        const beat = await command("preset", { value: jungle.index });
        await view
          .getByText(beat.groove, { exact: true })
          .waitFor({ timeout: 5000 });
        assert.equal((await command("swing", { value: 12 })).swing, 12);
        assert.equal((await command("groove", { value: 1 })).kit, beat.kit);
        assert.ok((await command("play")).playing);
        await command("fill", { when: "bars", bars: 4 }, "queued");
        await command("pattern", { value: 1, when: "bar" }, "queued");
        await command("hide");
        await page.locator("#sp16").waitFor({ state: "hidden" });
        await command("volume", { value: 0.25 });
        await command("save", { value: "Friday Night Chaos" });
        assert.equal(
          await page.locator("#sp-saved").inputValue(),
          "Friday Night Chaos",
        );
        await wait(1700);
        const pending = await command("state");
        assert.equal(pending.pattern, 1);
        assert.equal(pending.playing, true);
        assert.equal(pending.queued.length, 1);
        const before = await page.evaluate(() => window.sources);
        await until(
          async () => (await page.evaluate(() => window.sources)) >= before + 6,
          "four-bar fill",
        );
        assert.equal((await command("state")).queued.length, 0);
        if (!new URL(url).pathname.startsWith("/sp16/")) {
          await command("winner", { value: 15 });
          await page.evaluate(() => {
            const pad = document.querySelector('[data-hit="15"]');
            new MutationObserver(() => {
              if (pad.classList.contains("hit")) window.winnerHit = true;
            }).observe(pad, { attributes: true });
          });
          await command(
            "effect",
            { value: "filter", when: "winner" },
            "queued",
          );
          await command("wheel");
          await page.waitForFunction(() => window.winnerHit, null, {
            timeout: 15000,
          });
          assert.equal((await command("state")).playing, true);
          assert.equal((await command("state")).effect, "filter");
        }
        await command("pattern", { value: 0 });
        assert.equal(
          (await command("fade", { value: 0, seconds: 8 })).volume,
          0,
        );
        await command("open");
        assert.equal((await command("panic")).playing, false);
        await view.close();
        console.log(
          engine,
          "MCP performance, edit, save, queue, overlay and panic passed",
          url,
        );
      }
      assert.equal((await call(session, "disconnect")).status, "executed");
      await until(async () => (await list()).length === 0, "disconnect");
    } finally {
      await browser.close();
    }
  }
} finally {
  await client.close();
}
