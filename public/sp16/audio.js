import { Band, backing } from "./backing.js";
import { synth } from "./library.js";

const clamp = (v, min = 0, max = 1) =>
  Math.min(max, Math.max(min, Number(v) || 0));
const interval = (p) => 15 / clamp(p.bpm, 30, 300);
const privateSample = (id) => typeof id === "string" && id.startsWith("user-");
const size = (buffer) => buffer.length * buffer.numberOfChannels * 4;
const MiB = 1024 * 1024;

function inspect(buffer) {
  const peaks = Array(256).fill(0);
  const stride = Math.round(buffer.sampleRate / 100);
  const levels = new Float32Array(Math.ceil(buffer.length / stride));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const value = Math.abs(data[i]);
      const bin = Math.floor((256 * i) / data.length);
      peaks[bin] = Math.max(peaks[bin], value);
      const k = Math.floor(i / stride);
      levels[k] = Math.max(levels[k], value);
    }
  }
  const peak = Math.max(...peaks),
    transients = [];
  let floor = 0,
    last = -5;
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] > Math.max(peak * 0.1, floor * 2) && i - last >= 5) {
      transients.push((i * stride) / buffer.length);
      last = i;
    }
    floor = 0.7 * floor + 0.3 * levels[i];
  }
  const audible = (v) => v > peak * 0.01;
  const start =
    (Math.max(0, levels.findIndex(audible) - 1) * stride) / buffer.length;
  const end = peak
    ? Math.min(
        1,
        ((levels.findLastIndex(audible) + 2) * stride) / buffer.length,
      )
    : 1;
  return { peaks, peak, start, end, transients, duration: buffer.duration };
}

class Samples {
  cache = new Map();
  custom = new Map();
  stats = new WeakMap();
  bytes = 0;
  customBytes = 0;
  info(buffer) {
    if (!this.stats.has(buffer)) this.stats.set(buffer, inspect(buffer));
    return this.stats.get(buffer);
  }
  add(id, buffer) {
    const bytes =
      this.customBytes +
      size(buffer) -
      (this.custom.has(id) ? size(this.custom.get(id)) : 0);
    if (bytes > 96 * MiB)
      throw Error("Sample memory is full. Use a shorter recording.");
    this.custom.set(id, buffer);
    this.customBytes = bytes;
    if (this.cache.has(id + ":reverse")) this.remove(id + ":reverse");
    return this.info(buffer);
  }
  remove(key) {
    this.bytes -= size(this.cache.get(key));
    this.cache.delete(key);
  }
  get(ctx, id, reverse = false) {
    if (!id || id === "silent") return null;
    if (privateSample(id) && !reverse) return this.custom.get(id);
    const key = reverse ? id + ":reverse" : id;
    if (this.cache.has(key)) {
      const value = this.cache.get(key);
      this.cache.delete(key);
      this.cache.set(key, value);
      return value;
    }
    let buffer;
    if (reverse) {
      const original = this.get(ctx, id);
      if (!original) return null;
      buffer = ctx.createBuffer(
        original.numberOfChannels,
        original.length,
        original.sampleRate,
      );
      for (let i = 0; i < original.numberOfChannels; i++) {
        const channel = buffer.getChannelData(i);
        channel.set(original.getChannelData(i));
        channel.reverse();
      }
    } else buffer = synth(ctx, id);
    if (!buffer) return null;
    while (this.cache.size && this.bytes + size(buffer) > 48 * MiB)
      this.remove(this.cache.keys().next().value);
    if (size(buffer) <= 48 * MiB) {
      this.cache.set(key, buffer);
      this.bytes += size(buffer);
    }
    return buffer;
  }
}

// Schedule the same deterministic events for speakers, bounced audio and MIDI.
function roll(seed) {
  let x = seed | 0;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) | 0;
    return (x >>> 0) / 4294967296;
  };
}
// Microtiming in fractions of one sixteenth, repeated every beat.
export const feels = [
  ["Straight", 0, 0, 0, 0],
  ["Loose boom bap", 0, 0.06, 0.035, 0.08],
  ["Drunken swing", 0, 0.22, -0.055, 0.13],
  ["Shuffle", 0, 0.26, 0, 0.26],
  ["Triplet", 0, 1 / 3, 0, 1 / 3],
  ["UK garage", 0, 0.15, -0.02, 0.19],
  ["House", 0, 0.05, 0, 0.05],
  ["Broken beat", 0, -0.04, 0.085, 0.17],
  ["Jungle", 0, 0.023, -0.025, 0.035],
  ["Half-time", 0, 0.03, 0.065, 0.015],
  ["Footwork", 0, -0.045, 0.01, -0.03],
  ["Afro percussion", 0, 0.09, -0.025, 0.035],
  ["Latin percussion", 0, -0.022, 0.055, 0.01],
];
function events(p, step, absolute) {
  if (p.loopMute) return [];
  const out = [],
    dt = interval(p);
  const solo = p.pads.some((pad) => pad.solo);
  let n = 0;
  for (const h of p.patterns[p.pattern].hits) {
    if (h.step !== step) continue;
    const pad = p.pads[h.pad];
    if (!pad || pad.mute || (solo && !pad.solo)) continue;
    const random = roll(
      (Number(p.seed) || 3981) ^
        Math.imul(absolute + 1, 1580030173) ^
        Math.imul(++n, 761),
    );
    if (random() >= clamp(h.chance ?? 1)) continue;
    const groove = clamp(pad.groove ?? 1);
    const swing = p.swingDivision === 8 ? (step % 4 >= 2 ? 2 : 0) : step % 2;
    const offset =
      clamp(h.offset, -0.5, 0.5) +
      groove *
        ((feels[p.feel || 0]?.[1 + (step % 4)] || 0) +
          (swing * clamp(p.swing, 0, 50)) / 100 +
          ((random() - 0.5) * clamp(p.human, 0, 60) * 0.002) / dt);
    const count = Math.round(clamp(h.repeat ?? 1, 1, 8));
    for (let i = 0; i < count; i++) {
      const velocity = clamp(
        (h.velocity ?? 1) *
          (1 + (random() - 0.5) * 2 * clamp(p.variation) * groove),
      );
      if (velocity)
        out.push({ index: h.pad, velocity, delay: offset + i / count });
    }
  }
  return out.sort((a, b) => a.delay - b.delay);
}

export function sequence(p, withBand = false) {
  let order = p.chain?.length ? p.chain : [p.pattern];
  if (withBand) {
    // Reach a common downbeat between the song and the selected accompaniment.
    const length = order.reduce((n, i) => n + p.patterns[i].length, 0);
    let repeats = 1;
    const cycle = 16 * (p.bandBars || backing[p.backing].bars.length);
    while ((length * repeats) % cycle) repeats++;
    order = Array.from({ length: repeats }, () => order).flat();
  }
  const list = [];
  let length = 0;
  for (const pattern of order) {
    const part = { ...p, pattern };
    for (let i = 0; i < part.patterns[pattern].length; i++) {
      for (const hit of events(part, i, length)) {
        list.push({ ...hit, time: length + hit.delay });
        if (list.length > 8192)
          throw Error(
            "Too many hits to export at once. Shorten the arrangement.",
          );
      }
      length++;
    }
  }
  for (const hit of list) hit.time = (hit.time + length) % length;
  return { list: list.sort((a, b) => a.time - b.time), length };
}

const curve = (fn) =>
  Float32Array.from({ length: 4097 }, (_, i) => fn(i / 2048 - 1));
const ceiling = curve((x) => 0.94 * Math.tanh(x * 1.5));
const drive = curve((x) => 0.55 * Math.tanh(x * 5));
const crush = curve((x) => Math.round(x * 12) / 12);
function ramp(param, value, when, duration) {
  if (!duration) {
    param.setValueAtTime(value, when);
    return;
  }
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(when);
  else {
    const current = param.value;
    param.cancelScheduledValues(when);
    param.setValueAtTime(current, when);
  }
  param.linearRampToValueAtTime(value, when + duration);
}

class Mixer {
  voices = [];
  constructor(ctx, samples, p) {
    this.ctx = ctx;
    this.samples = samples;
    this.master = ctx.createGain();
    this.drums = ctx.createGain();
    this.clickBus = ctx.createGain();
    this.drums.connect(this.master);
    this.clickBus.connect(this.master);
    this.band = new Band(ctx, this.master);
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 2048;
    const guard = ctx.createWaveShaper();
    guard.curve = ceiling;
    this.master.connect(guard).connect(this.meter).connect(ctx.destination);
    this.input = ctx.createGain();
    this.dry = ctx.createGain();
    this.input.connect(this.dry).connect(this.drums);
    this.mix(p, 0, true);
  }
  newEffect(name) {
    const ctx = this.ctx,
      nodes = [];
    const node = (n) => {
      nodes.push(n);
      return n;
    };
    const wet = node(ctx.createGain());
    wet.gain.value = 0;
    wet.connect(this.drums);
    let adjust = () => {};
    if (name === "drive" || name === "crush") {
      const shaper = node(ctx.createWaveShaper());
      shaper.curve = name === "drive" ? drive : crush;
      this.input.connect(shaper).connect(wet);
    } else if (["echo", "room", "dub", "flange"].includes(name)) {
      const delay = node(ctx.createDelay(2));
      const feedback = node(ctx.createGain());
      const filter = node(ctx.createBiquadFilter());
      const flange = name === "flange",
        room = name === "room";
      feedback.gain.value = flange
        ? 0.2
        : room
          ? 0.52
          : name === "dub"
            ? 0.68
            : 0.35;
      this.input
        .connect(delay)
        .connect(filter)
        .connect(feedback)
        .connect(delay);
      filter.connect(wet);
      if (flange) {
        const lfo = node(ctx.createOscillator()),
          depth = node(ctx.createGain());
        depth.gain.value = 0.002;
        lfo.frequency.value = 0.4;
        lfo.connect(depth).connect(delay.delayTime);
        lfo.start();
      }
      adjust = (tone, p, t, d) => {
        ramp(filter.frequency, 500 + tone * 9500, t, d);
        ramp(
          delay.delayTime,
          flange
            ? 0.004
            : room
              ? 0.043
              : interval(p) * (name === "dub" ? 3 : 2),
          t,
          d,
        );
      };
    } else if (name === "filter" || name === "phone") {
      const filter = node(ctx.createBiquadFilter());
      filter.type = name === "phone" ? "bandpass" : "lowpass";
      this.input.connect(filter).connect(wet);
      adjust = (tone, p, t, d) =>
        ramp(filter.frequency, 80 * 200 ** tone, t, d);
    }
    this.fx = {
      name,
      wet,
      adjust,
      dispose: () => {
        for (const n of nodes) {
          if (n.stop) n.stop();
          n.disconnect();
        }
        if (nodes[1]) this.input.disconnect(nodes[1]);
      },
    };
  }
  mix(p, fade = 0, initial = false) {
    this.band.mix(p.backing, p.bandVolume ?? 0.55);
    const t = this.ctx.currentTime,
      d = initial ? 0 : 0.012;
    ramp(this.drums.gain, p.drumVolume ?? 1, t, d);
    ramp(this.clickBus.gain, p.clickVolume ?? 0.5, t, d);
    if (this.volume !== p.volume || initial || fade) {
      this.volume = p.volume;
      ramp(
        this.master.gain,
        clamp(p.volume ?? 0.75) * 0.76,
        t,
        clamp(fade, 0, 60) || d,
      );
    }
    const name = p.effect || "clean";
    if (this.fx?.name !== name) {
      const old = this.fx;
      if (old) {
        ramp(old.wet.gain, 0, t, d);
        setTimeout(old.dispose, 50);
      }
      this.newEffect(name);
    }
    const mix = name === "clean" ? 0 : clamp(p.wet ?? 0.5);
    ramp(
      this.dry.gain,
      1 - mix * (["room", "echo", "dub", "flange"].includes(name) ? 0.42 : 1),
      t,
      d,
    );
    ramp(this.fx.wet.gain, mix * 0.85, t, d);
    this.fx.adjust(clamp(p.tone ?? 0.5), p, t, d);
  }
  hit(p, index, velocity, time, live = false) {
    const pad = p.pads[index],
      ctx = this.ctx;
    if (
      (live && p.loopSolo) ||
      !pad ||
      pad.mute ||
      (!pad.solo && p.pads.some((v) => v.solo))
    )
      return;
    const buffer = this.samples.get(ctx, pad.id, pad.reverse);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain(),
      pan = ctx.createStereoPanner(),
      gate = ctx.createGain();
    pan.pan.value = clamp(pad.pan, -1, 1);
    // Keep recordings and tonal pads at exact pitch. Light strikes on
    // the stock snare and metal voices excite fewer high partials.
    const played = /^sp\d+-(1|2|3|4|5|9|10|11)$/.test(pad.id);
    let output = source;
    if (played && velocity < 0.8) {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = Math.min(
        ctx.sampleRate * 0.45,
        2600 + velocity ** 2 * 21800,
      );
      filter.Q.value = -3;
      output = source.connect(filter);
    }
    output
      .connect(gain)
      .connect(gate)
      .connect(pan)
      .connect(p.fxPad >= 0 && p.fxPad !== index ? this.drums : this.input);
    // Cycle tiny live detunes per pad. Programmed events derive their
    // articulation from saved velocity, so repeat exports stay identical.
    let cents = 0;
    if (played) {
      cents = 12 * (velocity - 0.8);
      if (live) {
        this.strikes ??= new Uint8Array(16);
        cents += [0, -8, 5, -3][this.strikes[index]++ % 4];
      }
    }
    const rate = 2 ** ((clamp(pad.pitch, -36, 36) + cents / 100) / 12);
    source.playbackRate.value = rate;
    const start = clamp(pad.start),
      end = clamp(pad.end ?? 1);
    const duration = ((end - start) * buffer.duration) / rate;
    if (duration < 0.0001) return;
    const attack = Math.min(duration * 0.5, clamp(pad.attack, 0.0003, 10));
    const decay = Math.min(duration - attack, clamp(pad.decay, 0.004, 30));
    const normalise = pad.normalise
      ? 0.8 / Math.max(0.02, this.samples.info(buffer).peak)
      : 1;
    const level = clamp(velocity) * clamp(pad.volume ?? 1) * normalise;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.setValueAtTime(level, time + duration - decay);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    const voice = {
      index,
      live,
      group: pad.group,
      time,
      end: time + duration,
      cut(t) {
        if (t >= this.end) return;
        this.end = t;
        const stop = t + 0.004;
        ramp(gate.gain, 0, t, 0.004);
        source.stop(stop);
      },
    };
    source.start(time, (pad.reverse ? 1 - end : start) * buffer.duration);
    source.stop(time + duration);
    // A played pad may arrive before an already scheduled hit. Its cut must
    // then occur at that later hit. Keep backing and finger voices separate.
    const now = ctx instanceof OfflineAudioContext ? time : ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    for (const v of this.voices) {
      if (
        v.live !== live ||
        !(
          (!p.layer && v.index === index) ||
          (pad.group && v.group === pad.group)
        )
      )
        continue;
      if (v.time <= time) v.cut(time);
      else voice.cut(v.time);
    }
    if (this.voices.length >= 64) this.voices.shift().cut(now);
    this.voices.push(voice);
  }
  click(time, downbeat) {
    const tone = this.ctx.createOscillator(),
      gain = this.ctx.createGain();
    tone.frequency.value = downbeat ? 1300 : 800;
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
    tone.connect(gain).connect(this.clickBus);
    tone.start(time);
    tone.stop(time + 0.033);
  }
  silence(all) {
    this.band.stop();
    const t = this.ctx.currentTime;
    for (const voice of this.voices) if (all || !voice.live) voice.cut(t);
    this.voices = this.voices.filter((v) => !all && v.live);
    if (all) {
      ramp(this.master.gain, 0, t, 0.004);
      const old = this.fx;
      setTimeout(() => {
        old.dispose();
        this.master.disconnect();
      }, 25);
    }
  }
}

export class Engine {
  playing = false;
  duck = 1;
  solo = "";
  monitor() {
    const p = this.read();
    if (!this.solo && this.duck === 1) return p;
    const mix = { ...p, volume: p.volume * this.duck };
    if (this.solo)
      for (const k of ["drumVolume", "bandVolume", "clickVolume"])
        if (k !== this.solo) mix[k] = 0;
    return mix;
  }
  samples = new Samples();
  step = 0;
  absolute = 0;
  history = [];
  constructor(read, onStep = () => {}, onError = console.warn) {
    this.read = read;
    this.onStep = onStep;
    this.onError = onError;
    this.recover = () => {
      if (this.playing && this.ctx?.state !== "running")
        this.unlock().catch(onError);
    };
  }
  get meter() {
    return this.mixer?.meter;
  }
  ensure() {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      this.mixer = null;
      this.ctx.onstatechange = () => {
        if (this.ctx.state === "interrupted") this.recover();
      };
    }
    if (!this.mixer)
      this.mixer = new Mixer(this.ctx, this.samples, this.monitor());
    return this.ctx;
  }
  async unlock() {
    const ctx = this.ensure();
    if (ctx.state !== "running") await ctx.resume();
    return ctx;
  }
  async addSample(id, data) {
    if (!privateSample(id)) throw Error("Invalid local sample ID");
    if (data.byteLength > 32 * MiB)
      throw Error("Use a sample smaller than 32 MB.");
    const buffer = await this.ensure().decodeAudioData(data.slice(0));
    if (buffer.duration > 120 || buffer.numberOfChannels > 2)
      throw Error("Use up to two minutes of mono or stereo audio.");
    return this.samples.add(id, buffer);
  }
  peaks(id, left = 0, width = 1) {
    const buffer = this.samples.get(this.ensure(), id);
    if (!buffer) return [];
    if (width === 1) return this.samples.info(buffer).peaks;
    const out = new Float32Array(256);
    const start = Math.floor(left * buffer.length);
    const size = Math.max(1, Math.floor(width * buffer.length));
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const pcm = buffer.getChannelData(c);
      for (let i = 0; i < size; i++) {
        const bin = Math.floor((256 * i) / size);
        out[bin] = Math.max(out[bin], Math.abs(pcm[start + i]));
      }
    }
    return out;
  }
  hit(index, velocity = 1, delay = 0) {
    this.unlock().catch(this.onError);
    if (this.mixer)
      this.mixer.hit(
        this.read(),
        index,
        velocity,
        this.ctx.currentTime + clamp(delay, 0, 10),
        true,
      );
  }
  mix(seconds = 0) {
    this.mixer?.mix(this.monitor(), seconds);
  }
  jump(index) {
    const p = this.read();
    if (!p.patterns[index]) return;
    p.pattern = index;
    this.step = 0;
    this.chainIndex = Math.max(0, p.chain?.indexOf(index) ?? 0);
  }
  position() {
    if (!this.playing) return 0;
    const now = this.ctx.currentTime;
    const last = this.history.findLast((e) => e.time <= now);
    if (!last) return Math.min(0, this.history[0]?.step || 0);
    return last.step + clamp((now - last.time) / last.dt);
  }
  tick(pulse = false) {
    if (this.external && !pulse) return;
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    // Resume in phase with the last queued step after a clock discontinuity.
    // Never dump all missed notes into a single buffer.
    // Let a single late step catch up without moving all subsequent beats.
    if (this.next < now - Math.max(0.025, interval(this.read()) - 0.01))
      this.next = now + 0.012;
    if (pulse) this.next = now + 0.006;
    const ahead = this.route?.ahead() ?? 0.095;
    while (this.playing && this.next < now + ahead) {
      // Never enqueue the next downbeat when printing a single pass.
      if (this.absolute >= this.endStep) {
        if (now >= this.next) {
          if (this.onEnd) this.onEnd();
          else this.stop();
        }
        break;
      }
      let p = this.read();
      if (this.step >= p.patterns[p.pattern].length) {
        if (p.chain?.length) {
          this.chainIndex = (this.chainIndex + 1) % p.chain.length;
          p.pattern = p.chain[this.chainIndex];
        }
        this.step = 0;
      }
      this.onStep(this.step, this.absolute);
      if (!this.playing) return;
      p = this.read();
      const dt = (this.external && this.externalInterval) || interval(p);
      this.route?.clock(this.next, dt, this.absolute);
      if ((this.step < 0 || p.metro) && this.step % 4 === 0)
        this.mixer.click(this.next, this.step % 16 === 0);
      if (this.step >= 0) {
        this.mixer.band.play(this.next, this.absolute, dt, p);
        if (!this.practising)
          for (const h of events(p, this.step, this.absolute)) {
            const at = Math.max(now, this.next + h.delay * dt);
            this.route?.sequence(h.index, h.velocity, at);
            if (this.route && !this.route.local()) continue;
            this.mixer.hit(
              p,
              h.index,
              h.velocity,
              Math.max(now, this.next + h.delay * dt),
            );
          }
      }
      this.history.push({ step: this.step, time: this.next, dt });
      if (this.history.length > 12) this.history.shift();
      this.next += dt;
      this.step++;
      this.absolute++;
      if (pulse) break;
    }
  }
  play(count = 0, once = false) {
    this.unlock().catch(this.onError);
    if (this.playing || !this.ctx) return;
    const p = this.read();
    this.endStep = once
      ? (p.chain?.length ? p.chain : [p.pattern]).reduce(
          (total, id) => total + p.patterns[id].length,
          0,
        )
      : Infinity;
    this.playing = true;
    this.jump(p.chain?.[0] ?? p.pattern);
    this.history = [];
    this.absolute = this.step = -Math.round(clamp(count, 0, 64));
    this.next = this.ctx.currentTime + 0.018;
    this.mix();
    const tick = () => {
      try {
        this.tick();
      } catch (error) {
        this.stop();
        this.onError(error);
      }
    };
    const fallback = () => {
      this.worker?.terminate();
      if (this.playing && !this.timer) this.timer = setInterval(tick, 20);
    };
    try {
      this.worker = new Worker(new URL("./clock.js", import.meta.url));
      this.worker.onmessage = tick;
      this.worker.onerror = fallback;
    } catch {
      fallback();
    }
    document.addEventListener("visibilitychange", this.recover);
    navigator.mediaDevices?.addEventListener("devicechange", this.recover);
    window.addEventListener("pageshow", this.recover);
    tick();
  }
  stop() {
    this.route?.stop();
    this.playing = false;
    this.worker?.terminate();
    this.worker = null;
    clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener("visibilitychange", this.recover);
    navigator.mediaDevices?.removeEventListener("devicechange", this.recover);
    window.removeEventListener("pageshow", this.recover);
    this.mixer?.silence(false);
    this.step = this.absolute = 0;
    this.history = [];
  }
  panic() {
    this.stop();
    this.mixer?.silence(true);
    this.mixer = null;
  }
  async exportWav(
    stem,
    rate = 44100,
    bits = 16,
    tail = false,
    source = this.read(),
  ) {
    if (![44100, 48000].includes(rate) || ![16, 24].includes(bits))
      throw Error("Unsupported WAV format");
    if (this.rendering) throw Error("A render is already running.");
    this.rendering = true;
    try {
      const p = structuredClone(source);
      const withBand =
        !Array.isArray(stem) && !Number.isInteger(stem) && !!backing[p.backing];
      if (stem === "band" && !withBand)
        throw Error("Choose an in-app backing first.");
      if (stem === "band") p.loopMute = true;
      if (stem === "drums" || Number.isInteger(stem)) p.loopMute = false;
      const { list, length } = sequence(p, withBand);
      const dt = interval(p);
      const frames = Math.round(length * dt * rate);
      // Bound PCM, stereo float render, and the Blob copy together.
      if (frames * (8 + bits / 2) > 256 * MiB)
        throw Error(
          "This WAV exceeds the 256 MiB working budget. Shorten the chain or use 16-bit audio.",
        );
      // Pre-roll the actual pattern tail, including delay feedback and chokes.
      // Cut on the next boundary rather than fading the last beat to silence.
      const warm = Math.min(rate * 8, frames);
      const ctx = new OfflineAudioContext(
        2,
        warm + frames + (tail ? rate * 3 : 0),
        rate,
      );
      const mixer = new Mixer(ctx, this.samples, p);
      for (const origin of [warm - frames, warm]) {
        if (withBand && stem !== "drums")
          for (let step = 0; step < length; step++) {
            const time = origin / rate + step * dt;
            if (time >= 0) mixer.band.play(time, step, dt, p);
          }
        for (const h of list) {
          if (Array.isArray(stem) && !stem.includes(h.index)) continue;
          if (Number.isInteger(stem) && h.index !== stem) continue;
          const time = origin / rate + h.time * dt;
          if (time < 0) continue;
          const id = p.pads[h.index]?.id;
          if (privateSample(id) && !this.samples.custom.has(id))
            throw Error("Restore the missing local sample before exporting.");
          mixer.hit(p, h.index, h.velocity, time);
        }
      }
      return wav(await ctx.startRendering(), warm, bits);
    } finally {
      this.rendering = false;
    }
  }
  exportMidi(mapping, channel = 10) {
    const p = this.read(),
      { list, length } = sequence(p);
    const bpm = Math.round(interval(p) * 4000000);
    const track = [0, 255, 81, 3, bpm >> 16, bpm >> 8, bpm];
    const notes = mapping || [
      36, 38, 42, 46, 39, 37, 45, 50, 56, 70, 49, 51, 35, 75, 76, 81,
    ];
    const messages = [];
    for (const { index, velocity, time } of list) {
      const tick = Math.min(length * 120 - 1, Math.round(time * 120));
      const note = notes[index];
      messages.push(
        [tick, 143 + channel, note, Math.max(1, Math.round(velocity * 127))],
        [Math.min(length * 120, tick + 10), 127 + channel, note, 0],
      );
    }
    let last = 0;
    const delta = (tick) => {
      let value = tick - last;
      last = tick;
      const bytes = [value & 127];
      while ((value >>= 7)) bytes.unshift(128 | (value & 127));
      return bytes;
    };
    for (const [tick, ...data] of messages.sort(
      (a, b) => a[0] - b[0] || a[1] - b[1],
    ))
      track.push(...delta(tick), ...data);
    track.push(...delta(length * 120), 255, 47, 0);
    const n = track.length;
    const header = [
      77,
      84,
      104,
      100,
      0,
      0,
      0,
      6,
      0,
      0,
      0,
      1,
      1,
      224,
      77,
      84,
      114,
      107,
      n >> 24,
      n >> 16,
      n >> 8,
      n,
    ];
    return new Blob([new Uint8Array(header), new Uint8Array(track)], {
      type: "audio/midi",
    });
  }
}

function wav(buffer, start, bits) {
  const stride = bits / 4;
  const frames = buffer.length - start,
    bytes = frames * stride;
  const data = new DataView(new ArrayBuffer(bytes + 44));
  data.setUint32(0, 0x52494646);
  data.setUint32(4, 36 + bytes, true);
  data.setUint32(8, 0x57415645);
  data.setUint32(12, 0x666d7420);
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, buffer.sampleRate, true);
  data.setUint32(28, buffer.sampleRate * stride, true);
  data.setUint16(32, stride, true);
  data.setUint16(34, bits, true);
  data.setUint32(36, 0x64617461);
  data.setUint32(40, bytes, true);
  for (let c = 0; c < 2; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < frames; i++) {
      const value = Math.round(
        clamp(channel[i + start], -1, 1) * ((1 << (bits - 1)) - 1),
      );
      const offset = 44 + i * stride + (c * stride) / 2;
      data.setInt16(offset, value, true);
      if (bits === 24) data.setUint8(offset + 2, value >> 16);
    }
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}
