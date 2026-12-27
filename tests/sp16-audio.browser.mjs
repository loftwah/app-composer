// Run with node tests/sp16-audio.browser.mjs [https://spin.loftwah.com]
// Set WEBKIT_PATH to a Playwright WebKit executable for the second engine.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const server = createServer(async (req, res) => {
  if (req.url === "/") return res.end("<button>Unlock</button>");
  if (
    !/^\/sp16\/(audio|backing|library|clock|project|midi|samples)\.js$/.test(
      req.url,
    )
  )
    return res.writeHead(404).end();
  const file = await readFile(new URL("../public" + req.url, import.meta.url));
  res.writeHead(200, { "Content-Type": "text/javascript" }).end(file);
});
const remote = process.argv[2];
if (!remote)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await launchLayoutBrowser();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(remote || "http://127.0.0.1:" + server.address().port);
  await page.evaluate(async () => {
    const { Engine } = await import("/sp16/audio.js");
    const { kits, presets } = await import("/sp16/library.js");
    const preset = presets.find((g) => g.genre === "Jungle");
    const project = {
      bpm: 120,
      swing: 0,
      volume: 0.75,
      pads: kits[preset.kit].pads.map((pad, i) => ({
        ...pad,
        group: i === 2 || i === 3 ? 1 : 0,
      })),
      pattern: 0,
      patterns: [
        {
          length: 16,
          hits: preset.hits.map(([pad, step, velocity]) => ({
            pad,
            step,
            velocity,
          })),
        },
        { length: 16, hits: [{ pad: 0, step: 0 }] },
      ],
    };
    const log = [],
      fail = [];
    const engine = new Engine(
      () => project,
      (step, n) => log.push([step, n, project.pattern, engine.next]),
      (error) => fail.push(String(error)),
    );
    window.audioTest = { engine, project, log, fail };
    const button = document.createElement("button");
    button.textContent = "Unlock test audio";
    Object.assign(button.style, {
      position: "fixed",
      top: 0,
      left: 0,
      zIndex: 2147483647,
    });
    button.onclick = () => engine.unlock();
    document.body.append(button);
  });
  await page.getByText("Unlock test audio", { exact: true }).click();
  const midiResult = await page.evaluate(async () => {
    const { midi } = await import("/sp16/midi.js");
    let requests = 0,
      changes = 0,
      releases = 0;
    const first = { id: "first", name: "Kit" },
      second = { id: "second", name: "Keys" };
    const access = { inputs: new Map([["first", first]]) };
    Object.defineProperty(navigator, "requestMIDIAccess", {
      configurable: true,
      value: async () => {
        requests++;
        return access;
      },
    });
    const panel = document.createElement("div");
    panel.innerHTML =
      '<button data-do="connect"></button><button data-do="learn"></button><select id="sp-device"></select>';
    const [connect, learn, device] = panel.children;
    const p = { midi: {} },
      hits = [],
      commands = [];
    midi(
      panel,
      () => p,
      (pad, v) => {
        hits.push([pad, v]);
        return () => releases++;
      },
      () => 8,
      () => changes++,
      () => {},
      (cmd) => commands.push(cmd.action),
    );
    const idle = requests;
    await connect.onclick();
    const send = (...data) => first.onmidimessage({ data });
    send(144, 36, 127);
    send(128, 36, 64);
    learn.click();
    send(148, 70, 64);
    send(148, 70, 0);
    send(176, 7, 63);
    send(176, 74, 91);
    send(250);
    send(252);
    first.state = "disconnected";
    access.onstatechange();
    const dropped = !first.onmidimessage;
    first.state = "connected";
    access.inputs.set("second", second);
    access.onstatechange();
    send(144, 70, 127);
    device.value = "second";
    device.onchange();
    const switched = !first.onmidimessage && !!second.onmidimessage;
    await connect.onclick();
    return {
      hits,
      p,
      idle,
      requests,
      changes,
      releases,
      commands,
      dropped,
      switched,
      closed: !second.onmidimessage,
    };
  });
  assert.deepEqual(midiResult, {
    hits: [
      [0, 1],
      [8, 64 / 127],
      [8, 1],
    ],
    p: { midi: { 70: 8 }, volume: 63 / 127, tone: 91 / 127 },
    idle: 0,
    requests: 1,
    changes: 3,
    releases: 3,
    commands: ["play", "stop"],
    dropped: true,
    switched: true,
    closed: true,
  });
  const stats = await page.evaluate(async () => {
    const { engine: e, project: p, log, fail } = window.audioTest;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const results = {};
    const render = async (stem) => {
      const bytes = await (await e.exportWav(stem)).arrayBuffer();
      const view = new DataView(bytes),
        frames = (bytes.byteLength - 44) / 4;
      let sum = 0,
        peak = 0,
        onset = -1,
        hash = 0;
      for (let i = 0; i < frames; i++) {
        const sample = view.getInt16(44 + 4 * i, true);
        hash = (Math.imul(hash, 31) + sample) | 0;
        if (onset === -1 && Math.abs(sample) > 10) onset = i;
        peak = Math.max(peak, Math.abs(sample));
        sum += sample * sample;
      }
      return {
        frames,
        peak,
        rms: Math.sqrt(sum / frames),
        onset,
        hash,
        seam: Math.abs(
          view.getInt16(44, true) - view.getInt16(bytes.byteLength - 4, true),
        ),
        bytes,
      };
    };
    const { bytes, ...full } = await render();
    results.full = full;
    const a = new Int16Array(bytes),
      b = new Int16Array((await render()).bytes);
    results.maxDelta = a.reduce(
      (v, n, i) => Math.max(v, Math.abs(n - b[i])),
      0,
    );
    results.stem = (await render(0)).hash;
    results.midi = String.fromCharCode(
      ...new Uint8Array(await e.exportMidi().arrayBuffer()).slice(0, 4),
    );
    p.wet = 0.7;
    results.fx = [];
    for (const fx of [
      "echo",
      "room",
      "dub",
      "drive",
      "crush",
      "filter",
      "phone",
      "flange",
    ]) {
      p.effect = fx;
      e.mix();
      results.fx.push((await render()).hash);
    }
    p.effect = "clean";
    e.mix();
    const custom = await e.addSample("user-test", bytes);
    results.sample = [
      custom.duration,
      e.peaks("user-test").length,
      custom.transients.length,
    ];
    p.pattern = 1;
    p.patterns[1].hits = [{ pad: 0, step: 1 }];
    p.swing = 30;
    results.onset = (await render()).onset;
    p.patterns[1].hits[0].chance = 0;
    results.silent = (await render()).peak;
    p.patterns[1].hits = [{ pad: 0, step: 0, repeat: 4 }];
    p.pads[0].id = "user-test";
    Object.assign(p.pads[0], {
      start: 0.1,
      end: 0.4,
      reverse: true,
      pitch: 3,
      normalise: true,
    });
    results.chop = (await render()).peak;
    e.hit(3);
    e.hit(2);
    results.choke = e.mixer.voices.at(-2).end - e.mixer.voices.at(-1).time;
    e.hit(0);
    e.hit(0);
    results.cut = e.mixer.voices.at(-2).end - e.mixer.voices.at(-1).time;
    p.layer = true;
    e.hit(0);
    e.hit(0);
    results.layer = e.mixer.voices.at(-2).end - e.mixer.voices.at(-1).time;
    for (let i = 0; i < 96; i++) e.hit(i % 16, 0.3);
    results.voices = e.mixer.voices.length;
    e.panic();
    await wait(80);
    p.chain = [1, 0];
    p.bpm = 240;
    e.play();
    const samples = new Float32Array(256);
    let livePeak = 0;
    for (let i = 0; i < 48; i++) {
      await wait(25);
      e.meter.getFloatTimeDomainData(samples);
      livePeak = Math.max(livePeak, ...samples);
    }
    results.livePeak = livePeak;
    results.chain = log.find((entry) => entry[1] === 16)?.[2];
    results.drift = Math.abs(
      log.at(-1)[3] - log[0][3] - log.at(-1)[1] * 0.0625,
    );
    results.ticks = log.length;
    results.fail = fail;
    e.panic();
    await e.ctx.close();
    return results;
  });
  console.log(browser.browserType().name(), stats);
  assert.deepEqual(errors, []);
  assert.deepEqual(stats.fail, []);
  assert.equal(stats.full.frames, 88200);
  assert(
    stats.full.peak < 32000 && stats.full.rms > 100 && stats.full.seam < 500,
  );
  assert(stats.maxDelta <= 1);
  assert.notEqual(stats.stem, stats.full.hash);
  assert.equal(stats.midi, "MThd");
  assert.equal(new Set([...stats.fx, stats.full.hash]).size, 9);
  assert(
    stats.sample[0] === 2 && stats.sample[1] === 256 && stats.sample[2] > 0,
  );
  assert(Math.abs(stats.onset - 44100 * 0.125 * 1.3) < 100);
  assert.equal(stats.silent, 0);
  assert(stats.chop > 0);
  assert.equal(stats.choke, 0);
  assert.equal(stats.cut, 0);
  assert(stats.layer > 0);
  assert(stats.voices <= 64);
  assert(stats.livePeak > 0 && stats.livePeak < 1);
  assert.equal(stats.chain, 0);
  assert(stats.drift < 0.001);
  const bundleResult = await page.evaluate(async () => {
    const { fresh, store } = await import("/sp16/project.js");
    const { bundle, hydrate, importProject } = await import("/sp16/samples.js");
    const { Engine } = await import("/sp16/audio.js");
    const p = fresh(),
      e = new Engine(() => p);
    const raw = await (await e.exportWav()).arrayBuffer();
    const id = "user-" + crypto.randomUUID();
    await store(id, raw);
    p.pads[0].id = id;
    p.bank = structuredClone(p.pads);
    const plain = await importProject(new Blob([JSON.stringify(p)]));
    const file = await bundle(p);
    const restored = await importProject(file);
    const restoredId = restored.pads[0].id;
    const loaded = new Map(),
      messages = [];
    await hydrate(restored, e, loaded, (m) => messages.push(m));
    await hydrate(restored, e, loaded, (m) => messages.push(m));
    const intact = (await store(id)).byteLength === raw.byteLength;
    const broken = JSON.parse(await file.text());
    broken.samples[id] = "*";
    let rejected = 0;
    for (const test of [
      new Blob([JSON.stringify(broken)]),
      new Blob(["{}"]),
      { size: 70000000 },
    ]) {
      try {
        await importProject(test);
      } catch {
        rejected++;
      }
    }
    await store(id, undefined, true);
    await store(restoredId, undefined, true);
    await hydrate(plain, e, loaded, (m) => messages.push(m));
    await e.ctx.close();
    return {
      intact,
      rejected,
      rekey: restoredId !== id && restoredId === restored.bank[0].id,
      loaded: loaded.size,
      missing: messages.length,
    };
  });
  assert.deepEqual(bundleResult, {
    intact: true,
    rejected: 3,
    rekey: true,
    loaded: 1,
    missing: 1,
  });
  if (process.env.SP16_RENDER) {
    const dir = process.env.SP16_RENDER;
    await mkdir(dir, { recursive: true });
    const count = await page.evaluate(async () => {
      const { presets } = await import("/sp16/library.js");
      return presets.length;
    });
    const report = [];
    for (let index = 0; index < count; index++) {
      const { wav, midi, ...row } = await page.evaluate(async (i) => {
        const { fresh, validate } = await import("/sp16/project.js");
        const { presets } = await import("/sp16/library.js");
        const { Engine } = await import("/sp16/audio.js");
        const project = validate(fresh(i));
        const engine = new Engine(() => project);
        const wav = await engine.exportWav();
        const data = new Int16Array(await wav.arrayBuffer(), 44);
        const frames = data.length / 2;
        let peak = 0,
          sum = 0;
        for (const value of data) {
          peak = Math.max(peak, Math.abs(value));
          sum += value * value;
        }
        const encode = (blob) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.readAsDataURL(blob);
          });
        const { name, bpm, steps, genre } = presets[i];
        const sample =
          ["Jungle", "Boom bap", "House"].includes(genre) && steps === 16;
        return {
          name,
          bpm,
          genre,
          steps,
          peak,
          frames,
          expected: Math.round((44100 * 15 * steps) / bpm),
          rms: Math.sqrt(sum / data.length),
          seam: Math.abs(data[0] - data[data.length - 2]),
          wav: sample ? await encode(wav) : null,
          midi: sample ? await encode(engine.exportMidi()) : null,
        };
      }, index);
      report.push(row);
      if (wav) {
        const base = dir + "/" + row.genre.replaceAll(" ", "-");
        await writeFile(base + ".wav", Buffer.from(wav, "base64"));
        await writeFile(base + ".mid", Buffer.from(midi, "base64"));
      }
    }
    await writeFile(dir + "/report.json", JSON.stringify(report, null, 2));
    assert(
      report.every(
        (r) => r.peak < 32000 && r.rms > 100 && r.frames === r.expected,
      ),
    );
    console.log("Rendered", count, "presets");
  }
} finally {
  await browser.close();
  server.close();
}
