import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { createPlayer } from "../labs/tinnitus-audio/player.mjs";
import { audioBenchServer } from "../labs/tinnitus-audio/serve.mjs";
import { makeTexture, peakCeiling, preferenceNote, previewSeconds, textures } from "../labs/tinnitus-audio/signal.mjs";

test("textures are finite, bounded, distinct and tapered at both ends", () => {
  for (const sampleRate of [44100, 48000, 96000]) {
    const fingerprints = new Set();
    for (const key of Object.keys(textures)) {
      const samples = makeTexture(key, sampleRate);
      assert.equal(samples.length, sampleRate * previewSeconds);
      assert.equal(Math.abs(samples[0]), 0);
      assert.equal(Math.abs(samples.at(-1)), 0);
      assert.ok(samples.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= peakCeiling));
      assert.ok(samples.slice(0, 120).every((sample) => Math.abs(sample) < peakCeiling / 50));
      assert.ok(samples.slice(-120).every((sample) => Math.abs(sample) < peakCeiling / 50));
      const middle = samples.slice(sampleRate, sampleRate + 8);
      fingerprints.add(middle.join(","));
      assert.deepEqual(middle, makeTexture(key, sampleRate).slice(sampleRate, sampleRate + 8));
    }
    assert.equal(fingerprints.size, Object.keys(textures).length);
  }
  assert.throws(() => makeTexture("constructor", 48000));
  assert.throws(() => makeTexture("rain", 480000));
});

function playbackHarness({ route = null, sinkId, invisible = false } = {}) {
  const events = [];
  class Context extends EventTarget {
    state = "running";
    sampleRate = 8000;
    destination = {};
    sinkId = null;
    async resume() { events.push("resume"); }
    async setSinkId(selected) {
      await route;
      this.sinkId = sinkId ?? selected;
      events.push("routed");
    }
    createBuffer(channels, length) {
      assert.equal(channels, 1);
      assert.equal(length, this.sampleRate * previewSeconds);
      return { copyToChannel: () => events.push("buffer") };
    }
    createBufferSource() {
      const source = {
        connect: () => events.push("connect"),
        disconnect: () => events.push("disconnect"),
        start: () => events.push("start"),
        stop: () => events.push("stop"),
      };
      this.source = source;
      return source;
    }
    async close() { events.push("close"); }
  }
  const context = new Context();
  const player = createPlayer({
    createContext: () => context,
    visible: () => !invisible,
    notify: (message, active) => events.push(active ? "active" : "idle"),
    invalidate: () => events.push("disarmed"),
  });
  return { player, events, context };
}

test("a finite preview connects after route verification and reported changes disarm playback", async () => {
  const { player, events, context } = playbackHarness();
  assert.deepEqual(events, []);
  await player.play("rain", "silent");
  assert.deepEqual(context.sinkId, { type: "none" });
  assert.ok(events.indexOf("routed") < events.indexOf("connect"));
  await player.play("fan", "silent");
  assert.equal(events.filter((event) => event === "start").length, 1);
  context.dispatchEvent(new Event("sinkchange"));
  assert.equal(events.includes("stop"), false);
  context.sinkId = "changed";
  context.dispatchEvent(new Event("sinkchange"));
  assert.deepEqual(events.slice(-5), ["disconnect", "stop", "close", "idle", "disarmed"]);
});

test("an inaccessible or changed route cannot start physical playback", async () => {
  const { player, events } = playbackHarness({ sinkId: "default" });
  await player.play("rain", "bench-endpoint");
  await player.play("rain", "default");
  assert.ok(!events.includes("connect"));
  assert.ok(events.includes("disarmed"));
  const hidden = playbackHarness({ invisible: true });
  await hidden.player.play("rain", "silent");
  assert.deepEqual(hidden.events, []);
});

test("Stop cancels route preparation even when it completes later", async () => {
  const pending = Promise.withResolvers();
  const { player, events } = playbackHarness({ route: pending.promise });
  const playing = player.play("rain", "silent");
  player.stop();
  pending.resolve();
  await playing;
  assert.ok(events.includes("close"));
  assert.ok(!events.includes("connect"));
});

test("a note labels preferences and never grades hearing", () => {
  assert.match(preferenceNote("rain", "fan", "neither"), /Neither felt suitable/);
  assert.match(preferenceNote("rain", "fan", "skip"), /Skipped/);
  assert.throws(() => preferenceNote("unknown", "fan", "a"));
});

test("loopback server allows only its bench routes and refuses cross-site requests", async (t) => {
  const server = audioBenchServer();
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const { port, address } = server.address();
  assert.equal(address, "127.0.0.1");
  const origin = `http://127.0.0.1:${port}`;
  const home = await fetch(origin);
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-security-policy"), /default-src 'none'/);
  assert.match(home.headers.get("permissions-policy"), /microphone=\(\)/);
  assert.equal((await fetch(origin + "/README.md")).status, 404);
  assert.equal((await fetch(origin + "/?details=example")).status, 404);
  assert.equal((await fetch(origin, { method: "POST" })).status, 405);
  assert.equal((await fetch(origin, { headers: { "Sec-Fetch-Site": "cross-site" } })).status, 403);
  const forged = await new Promise((resolve, reject) => {
    const check = request(origin, { headers: { Host: "example.test:" + port } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    check.on("error", reject);
    check.end();
  });
  assert.equal(forged, 403);
});
