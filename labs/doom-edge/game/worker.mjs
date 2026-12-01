import { DurableObject } from "cloudflare:workers";
import { createKernel } from "./vendor/web.mjs";
import { startDirect } from "./direct-host.mjs";
import { authorize, authorizedSocket } from "./ticket.mjs";
import kernel from "./unkernel-up.wasm";

const protocol = "doom-lab-v1";
const width = 320;
const height = 200;
const frameInterval = 100;
const sessionLimit = 65_000;
const reconnectWindow = 4_000;
const maxBoots = 12;
const keys = new Set([103, 108, 105, 106, 29, 57]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/authorize" && request.headers.get("Origin") === url.origin) {
      return authorize(request, env.LAB_KEY);
    }
    if (request.method === "GET" && request.headers.get("Upgrade") === "websocket" &&
        request.headers.get("Origin") === url.origin && request.headers.get("Sec-WebSocket-Protocol") === protocol &&
        (url.pathname === "/session" || url.pathname === "/direct") &&
        await authorizedSocket(request, env.LAB_KEY)) {
      return env.GAME.getByName("single-authorized-arcade").fetch(request);
    }
    if (request.method === "GET" && ["/", "/game.css", "/game.js"].includes(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function asset(env, url, name) {
  const response = await env.ASSETS.fetch(new Request(new URL(name, url)));
  if (!response.ok || !response.body) throw new Error(`Missing bundled asset ${name}`);
  return response.body;
}

export class DoomLab extends DurableObject {
  run = null;

  async fetch(request) {
    const url = new URL(request.url);
    const mode = url.pathname === "/direct" ? "direct" : "kernel";
    const resume = url.searchParams.get("resume");
    const pair = new WebSocketPair();
    const socket = pair[1];
    const current = this.run;

    if (current) {
      if (current.socket || current.finished || current.mode !== mode || current.id !== resume) return new Response("Lab occupied", { status: 409 });
      this.attach(current, socket, true);
    } else {
      if (resume) return new Response("Session ended", { status: 410 });
      const state = {
        id: crypto.randomUUID().slice(0, 8), mode, socket, finished: false, events: [], pressed: new Set(),
        started: Date.now(), disconnected: 0, frameCount: 0, payloadBytes: 0, highestInput: 0,
        version: this.env.VERSION?.id ?? "local-workerd",
        objectAgeMs: Date.now() - this.created,
      };
      this.run = state;
      this.attach(state, socket, false);
      this.ctx.waitUntil(this.play(state, request.url));
    }
    return new Response(null, { status: 101, webSocket: pair[0], headers: { "Sec-WebSocket-Protocol": protocol } });
  }

  created = Date.now();

  attach(state, socket, resumed) {
    state.socket = socket;
    socket.accept();
    const send = record => socket.send(JSON.stringify(record));
    send({ type: "hello", resumed, id: state.id, version: state.version, objectAgeMs: state.objectAgeMs });
    socket.addEventListener("message", event => {
      if (state.socket !== socket) return;
      if (typeof event.data !== "string" || event.data.length > 96) {
        socket.close(1008, "Input message exceeds limit");
        return;
      }
      let input;
      try { input = JSON.parse(event.data); } catch { return; }
      if (input?.type === "stop") {
        state.finished = true;
        return;
      }
      if (input?.type === "key" && keys.has(input.code) && typeof input.down === "boolean"
        && Number.isInteger(input.seq) && input.seq > state.highestInput && input.seq < 10_000
        && state.events.length < 16) {
        state.highestInput = input.seq;
        state.events.push(input);
      }
    });
    const disconnect = () => {
      if (state.socket !== socket) return;
      state.socket = null;
      state.disconnected = Date.now();
      state.events.length = 0;
      for (const code of state.pressed) state.events.push({ code, down: false, seq: 0 });
    };
    socket.addEventListener("close", disconnect);
    socket.addEventListener("error", disconnect);
  }

  async play(state, url) {
    let vm;
    let engine;
    let guestExit;
    let firstFrameMs = null;
    let applied = 0;
    let pendingAck = 0;
    const guestMarkers = [];
    const bootLog = [];
    const decoder = new TextDecoder();
    let serial = "";
    let drewFirstFrame = false;
    const controller = new AbortController();
    const bootTimer = setTimeout(() => controller.abort(), 13_000);
    const send = record => state.socket?.send(JSON.stringify(record));
    try {
      const boots = (await this.ctx.storage.get("boots")) ?? 0;
      if (boots >= maxBoots) throw new Error("This lab has used its deployment boot allowance");
      await this.ctx.storage.put("boots", boots + 1);

      const wadSource = asset(this.env, url, "/freedoom1.wad.gz")
        .then(body => new Response(body.pipeThrough(new DecompressionStream("gzip"))).bytes());
      let launchMs;
      if (state.mode === "direct") {
        send({ type: "stage", text: "Starting direct Wasm" });
        const wad = await wadSource;
        launchMs = Date.now() - state.started;
        engine = startDirect(wad);
        drewFirstFrame = true;
      } else {
        const [program, wad] = await Promise.all([
          asset(this.env, url, "/doom-arm64").then(body => new Response(body).bytes()),
          wadSource,
        ]);
        send({ type: "stage", text: "Booting single-core Linux" });
        vm = await createKernel({
          kernel, cpus: 1, memoryMiB: 48, memoryFallbackMiB: [], jit: false, net: false,
          display: { width, height }, signal: controller.signal,
          log: message => { if (bootLog.length < 10) bootLog.push(String(message).slice(0, 300)); },
          onOutput(bytes) {
            serial += decoder.decode(bytes, { stream: true });
            const lines = serial.split("\n");
            serial = lines.pop().slice(-4000);
            for (const line of lines) {
              if (line.startsWith("DOOM_GUEST_FIRST_DRAW")) drewFirstFrame = true;
              if (line.startsWith("DOOM_GUEST_") && guestMarkers.length < 18) guestMarkers.push(line.trim());
              if (!drewFirstFrame && bootLog.length < 90) bootLog.push(line.trim().slice(0, 300));
            }
          },
        });
        void vm.exited.then(exit => { guestExit = exit; });
        await vm.mount("/mnt/game", { "doom": program, "freedoom1.wad": wad }, { readOnly: true, timeout: 6000 });
        launchMs = Date.now() - state.started;
        send({ type: "stage", text: "Launching the ARM64 engine" });
        vm.write("cp /mnt/game/doom /tmp/doom && chmod 700 /tmp/doom && stty raw -echo && exec /tmp/doom -iwad /mnt/game/freedoom1.wad -warp 1 1 -skill 2 -nosound -nomusic -mb 8 -config /tmp/doom.cfg -extraconfig /tmp/doom-extra.cfg\n");
        engine = {
          key: (code, down) => vm.evdev?.key(code, down),
          step: ticks => vm.write(".".repeat(ticks)),
          frame: out => vm.frame(out)?.data,
          stats: () => ({ guestMiB: vm.memoryMiB, cpus: vm.stats().cpus, jit: vm.stats().jit.enabled }),
          stop: () => vm.stop(),
        };
      }

      let slice = 0;
      let previousFrame = new Uint8ClampedArray(width * height * 4);
      while (!state.finished && !controller.signal.aborted && Date.now() - state.started < sessionLimit) {
        if (!state.socket && Date.now() - state.disconnected > reconnectWindow) break;
        await wait(frameInterval);
        if (guestExit) throw new Error("Linux guest exited during gameplay");
        for (const input of state.events.splice(0)) {
          if (!engine.key(input.code, input.down)) continue;
          if (input.down) state.pressed.add(input.code);
          else state.pressed.delete(input.code);
          if (input.seq) pendingAck = input.seq;
          applied++;
        }
        if (!state.socket || !drewFirstFrame) continue;
        engine.step(++slice % 2 ? 3 : 4);
        if (vm) await wait(9);
        const frame = engine.frame(previousFrame);
        if (!frame) continue;
        previousFrame = frame;
        if (firstFrameMs === null) {
          firstFrameMs = Date.now() - state.started;
          clearTimeout(bootTimer);
          send({ type: "ready", firstFrameMs, launchMs, ...engine.stats(), width, height });
        }
        const body = new Blob([frame]).stream().pipeThrough(new CompressionStream("deflate"));
        const payload = await new Response(body).bytes();
        const packet = new Uint8Array(8 + payload.byteLength);
        const header = new DataView(packet.buffer);
        header.setUint32(0, ++state.frameCount);
        header.setUint32(4, pendingAck);
        packet.set(payload, 8);
        if (state.socket?.readyState === WebSocket.OPEN) {
          state.socket.send(packet);
          state.payloadBytes += packet.byteLength;
        }
      }
      if (firstFrameMs === null) throw new Error("Guest stopped before a rendered frame");
      send({ type: "done", frames: state.frameCount, bytes: state.payloadBytes });
    } catch (error) {
      console.log(JSON.stringify({ type: "doom-error", id: state.id, message: error.message, guestExit,
        cause: error.cause?.message, bootLog, serial: serial.slice(-1200), guestMarkers }));
      send({ type: "error", text: error.message, recent: bootLog.slice(-8) });
    } finally {
      clearTimeout(bootTimer);
      const runtimeStats = engine?.stats();
      if (engine) engine.stop();
      else vm?.stop();
      state.finished = true;
      console.log(JSON.stringify({ type: "doom-run", id: state.id, mode: state.mode, version: state.version, firstFrameMs, runtimeStats,
        frames: state.frameCount, payloadBytes: state.payloadBytes, applied, guestMarkers,
        elapsedMs: Date.now() - state.started, objectAgeMs: state.objectAgeMs }));
      if (state.socket?.readyState === WebSocket.OPEN) state.socket.close(1000, "Lab session ended");
      this.run = null;
    }
  }
}
