import { kits } from '../lib/spin-kits.mjs';


const TAU = Math.PI * 2;
const DEFAULT_LEVELS = [-14.5, -17, -21.5, -22, -18.5, -20, -16, -21, -18, -18, -18, -21.5, -20.5, -20, -21.5, -19];
const categoryTarget = (drum) => DEFAULT_LEVELS[drum] ?? -19;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function biquad(type, freq, q, rate) {
  const w0 = (TAU * clamp(freq, 20, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === 'lowpass') {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  }
  return {
    b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0,
    x1: 0, x2: 0, y1: 0, y2: 0,
    step(x) {
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
      return y;
    },
  };
}

const PROFILES = {
  'Boom Bap': {
    family: 'analog', kickEnd: 62, kickStart: 156, sweep: 0.032, kickDecay: 0.24, kickClick: 0.55, kickDrive: 1.5,
    snareTone: 194, snareNoise: 0.72, snareDecay: 0.135, snareBright: 3400, snareCrack: 0.42,
    hatMetal: 0.32, hatDecay: 0.046, openDecay: 0.28, hatTone: 5200, clapDecay: 0.17, clapFreq: 1450,
    subHz: 55, subDecay: 0.8, crashDecay: 0.7, rideDecay: 0.55, bellHz: 392, bellDecay: 0.42, rimHz: 1580,
    shakerDecay: 0.075, claveHz: 2150, claveDecay: 0.042, tomBase: 1.0, echo: 0.17, echoMix: 0.05,
    brightness: 0.78,
  },
  Trap: {
    family: '808', kickEnd: 44, kickStart: 132, sweep: 0.065, kickDecay: 0.52, kickClick: 0.22, kickDrive: 2.1,
    snareTone: 208, snareNoise: 0.64, snareDecay: 0.1, snareBright: 5200, snareCrack: 0.58,
    hatMetal: 0.5, hatDecay: 0.034, openDecay: 0.36, hatTone: 7600, clapDecay: 0.12, clapFreq: 1750,
    subHz: 44, subDecay: 1.3, crashDecay: 0.55, rideDecay: 0.46, bellHz: 523, bellDecay: 0.34, rimHz: 1890,
    shakerDecay: 0.045, claveHz: 2380, claveDecay: 0.032, tomBase: 0.86, echo: 0.21, echoMix: 0.05,
    brightness: 1.12,
  },
  'Acid House': {
    family: '909', kickEnd: 55, kickStart: 162, sweep: 0.024, kickDecay: 0.21, kickClick: 0.68, kickDrive: 1.75,
    snareTone: 186, snareNoise: 0.85, snareDecay: 0.115, snareBright: 4700, snareCrack: 0.5,
    hatMetal: 0.46, hatDecay: 0.038, openDecay: 0.24, hatTone: 6900, clapDecay: 0.15, clapFreq: 1580,
    subHz: 55, subDecay: 0.8, crashDecay: 0.62, rideDecay: 0.5, bellHz: 659, bellDecay: 0.3, rimHz: 1760,
    shakerDecay: 0.06, claveHz: 2240, claveDecay: 0.038, tomBase: 1.0, echo: 0.19, echoMix: 0.08,
    brightness: 1.0,
  },
  Warehouse: {
    family: '909', kickEnd: 49, kickStart: 172, sweep: 0.029, kickDecay: 0.27, kickClick: 0.6, kickDrive: 2.4,
    snareTone: 176, snareNoise: 0.78, snareDecay: 0.095, snareBright: 4200, snareCrack: 0.52,
    hatMetal: 0.52, hatDecay: 0.03, openDecay: 0.2, hatTone: 7200, clapDecay: 0.13, clapFreq: 1650,
    subHz: 49, subDecay: 0.95, crashDecay: 0.7, rideDecay: 0.58, bellHz: 440, bellDecay: 0.38, rimHz: 1650,
    shakerDecay: 0.045, claveHz: 2090, claveDecay: 0.036, tomBase: 0.92, echo: 0.6, echoMix: 0.12,
    brightness: 0.92,
  },
  Jungle: {
    family: 'break', kickEnd: 73, kickStart: 188, sweep: 0.019, kickDecay: 0.15, kickClick: 0.72, kickDrive: 1.9,
    snareTone: 214, snareNoise: 0.9, snareDecay: 0.125, snareBright: 5600, snareCrack: 0.55,
    hatMetal: 0.55, hatDecay: 0.028, openDecay: 0.26, hatTone: 7600, clapDecay: 0.13, clapFreq: 1800,
    subHz: 55, subDecay: 0.85, crashDecay: 0.6, rideDecay: 0.5, bellHz: 587, bellDecay: 0.3, rimHz: 2040,
    shakerDecay: 0.045, claveHz: 2440, claveDecay: 0.03, tomBase: 1.12, echo: 0.14, echoMix: 0.08,
    brightness: 1.16,
  },
  'Dusty Vinyl': {
    family: 'tape', kickEnd: 58, kickStart: 138, sweep: 0.036, kickDecay: 0.23, kickClick: 0.36, kickDrive: 1.5,
    snareTone: 200, snareNoise: 0.6, snareDecay: 0.125, snareBright: 2500, snareCrack: 0.32,
    hatMetal: 0.26, hatDecay: 0.044, openDecay: 0.25, hatTone: 3600, clapDecay: 0.16, clapFreq: 1250,
    subHz: 58, subDecay: 0.75, crashDecay: 0.58, rideDecay: 0.44, bellHz: 330, bellDecay: 0.44, rimHz: 1420,
    shakerDecay: 0.075, claveHz: 1900, claveDecay: 0.045, tomBase: 0.92, echo: 0.27, echoMix: 0.08,
    brightness: 0.48, flutter: 0.0016, hiss: 0.006,
  },
  'Miami Bass': {
    family: '808', kickEnd: 41, kickStart: 146, sweep: 0.052, kickDecay: 0.42, kickClick: 0.46, kickDrive: 2.2,
    snareTone: 218, snareNoise: 0.72, snareDecay: 0.105, snareBright: 4700, snareCrack: 0.62,
    hatMetal: 0.44, hatDecay: 0.032, openDecay: 0.27, hatTone: 6800, clapDecay: 0.14, clapFreq: 1700,
    subHz: 41, subDecay: 1.1, crashDecay: 0.58, rideDecay: 0.46, bellHz: 523, bellDecay: 0.32, rimHz: 1820,
    shakerDecay: 0.055, claveHz: 2260, claveDecay: 0.035, tomBase: 0.85, echo: 0.19, echoMix: 0.1,
    brightness: 1.2,
  },
  'UK Garage': {
    family: '909', kickEnd: 62, kickStart: 166, sweep: 0.022, kickDecay: 0.19, kickClick: 0.62, kickDrive: 1.55,
    snareTone: 198, snareNoise: 0.7, snareDecay: 0.1, snareBright: 4400, snareCrack: 0.5,
    hatMetal: 0.48, hatDecay: 0.03, openDecay: 0.24, hatTone: 6800, clapDecay: 0.135, clapFreq: 1600,
    subHz: 52, subDecay: 0.78, crashDecay: 0.58, rideDecay: 0.46, bellHz: 523, bellDecay: 0.36, rimHz: 1860,
    shakerDecay: 0.05, claveHz: 2320, claveDecay: 0.032, tomBase: 1.06, echo: 0.2, echoMix: 0.08,
    brightness: 1.0,
  },
  'Bit Crush': {
    family: 'chip', kickEnd: 82, kickStart: 220, sweep: 0.026, kickDecay: 0.16, kickClick: 0.38, kickDrive: 1.9,
    snareTone: 172, snareNoise: 0.45, snareDecay: 0.085, snareBright: 6200, snareCrack: 0.4,
    hatMetal: 0.4, hatDecay: 0.03, openDecay: 0.18, hatTone: 8200, clapDecay: 0.09, clapFreq: 2000,
    subHz: 82, subDecay: 0.55, crashDecay: 0.42, rideDecay: 0.34, bellHz: 784, bellDecay: 0.26, rimHz: 2100,
    shakerDecay: 0.04, claveHz: 2600, claveDecay: 0.026, tomBase: 1.28, echo: 0.12, echoMix: 0.06,
    brightness: 0.74, crush: 0.62,
  },
  'Dub Space': {
    family: 'dub', kickEnd: 46, kickStart: 118, sweep: 0.05, kickDecay: 0.3, kickClick: 0.22, kickDrive: 1.25,
    snareTone: 168, snareNoise: 0.55, snareDecay: 0.14, snareBright: 2400, snareCrack: 0.26,
    hatMetal: 0.2, hatDecay: 0.042, openDecay: 0.48, hatTone: 3900, clapDecay: 0.19, clapFreq: 1180,
    subHz: 46, subDecay: 1.45, crashDecay: 0.95, rideDecay: 0.72, bellHz: 293.66, bellDecay: 0.62, rimHz: 1240,
    shakerDecay: 0.09, claveHz: 1760, claveDecay: 0.05, tomBase: 0.82, echo: 0.24, echoMix: 0.34,
    brightness: 0.48,
  },
  'Neon Disco': {
    family: 'disco', kickEnd: 61, kickStart: 172, sweep: 0.021, kickDecay: 0.19, kickClick: 0.66, kickDrive: 1.8,
    snareTone: 196, snareNoise: 0.8, snareDecay: 0.105, snareBright: 5200, snareCrack: 0.46,
    hatMetal: 0.58, hatDecay: 0.031, openDecay: 0.25, hatTone: 8200, clapDecay: 0.14, clapFreq: 1750,
    subHz: 55, subDecay: 0.62, crashDecay: 0.64, rideDecay: 0.5, bellHz: 659, bellDecay: 0.36, rimHz: 1960,
    shakerDecay: 0.05, claveHz: 2380, claveDecay: 0.032, tomBase: 1.04, echo: 0.17, echoMix: 0.09,
    brightness: 1.3,
  },
  Hardcore: {
    family: 'hard', kickEnd: 52, kickStart: 196, sweep: 0.014, kickDecay: 0.23, kickClick: 0.84, kickDrive: 7.5,
    snareTone: 226, snareNoise: 0.86, snareDecay: 0.12, snareBright: 5600, snareCrack: 0.68,
    hatMetal: 0.62, hatDecay: 0.026, openDecay: 0.19, hatTone: 8400, clapDecay: 0.115, clapFreq: 1820,
    subHz: 52, subDecay: 0.7, crashDecay: 0.62, rideDecay: 0.48, bellHz: 587, bellDecay: 0.28, rimHz: 2120,
    shakerDecay: 0.038, claveHz: 2580, claveDecay: 0.026, tomBase: 1.08, echo: 0.11, echoMix: 0.08,
    brightness: 1.08,
  },
  'Found Rhythm': {
    family: 'found', brightness: 0.72, echo: 0.34, echoMix: 0.11,
  },
};

const FALLBACK_PROFILE = PROFILES['Boom Bap'];

function profileFor(kit) {
  if (PROFILES[kit]) return PROFILES[kit];
  const [root, decay, drive, brightness] = kits[kit] ?? [60, 1, 1.5, 0.8];
  return {
    ...FALLBACK_PROFILE,
    kickEnd: root ?? 60,
    subHz: clamp(root ?? 60, 41, 82),
    kickDecay: 0.24 * (decay ?? 1),
    kickDrive: drive ?? 1.5,
    brightness: brightness ?? 0.8,
    tomBase: 1,
  };
}

function renderFound(drum, rate, length, profile, seedState) {
  const data = new Float32Array(length);
  const noise = () => {
    seedState.seed = (Math.imul(1664525, seedState.seed) + 1013904223) >>> 0;
    return seedState.seed / 2147483648 - 1;
  };
  const bp = biquad('bandpass', 1600, 1.1, rate);
  const hp = biquad('highpass', 4800, 0.8, rate);
  const lp = biquad('lowpass', 700, 0.9, rate);
  let phase = 0, phase2 = 0;
  const rattleSeeds = [0.12, 0.19, 0.27, 0.34, 0.41];
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const n = noise();
    let hit = 0;
    switch (drum) {
      case 0: {
        const freq = 83 + 62 * Math.exp(-t / 0.045);
        phase += (TAU * freq) / rate;
        const body = Math.sin(phase) * Math.exp(-t / 0.17);
        const knock = bp.step(n) * Math.exp(-t / 0.008) * 0.75;
        const rattle = Math.sin(TAU * 36 * t) * Math.exp(-t / 0.11) * (0.5 + 0.5 * Math.sin(TAU * 71 * t)) * 0.22;
        hit = body + knock + rattle;
        break;
      }
      case 1: {
        const freq = 148 + 68 * Math.exp(-t / 0.035);
        phase += (TAU * freq) / rate;
        const bounce = Math.sin(phase) * Math.exp(-t / 0.075);
        const second = t > 0.105 ? Math.sin(phase * 1.06) * Math.exp(-(t - 0.105) / 0.04) * 0.35 : 0;
        hit = bounce + second + hp.step(n) * Math.exp(-t / 0.004) * 0.5;
        break;
      }
      case 2: {
        const buzz = Math.sin(TAU * 112 * t) * Math.exp(-t / 0.021);
        const fizz = bp.step(n) * Math.exp(-t / 0.007) * 0.9;
        hit = buzz * 0.45 + fizz + Math.sign(n) * 0.18 * Math.exp(-t / 0.002);
        break;
      }
      case 3: {
        const env = (1 - Math.exp(-t / 0.014)) * Math.exp(-t / 0.19);
        const shimmer = Math.sin(TAU * 2140 * t) * Math.sin(TAU * 3230 * t + 0.4) * 0.24;
        hit = (hp.step(n) * 0.75 + bp.step(n) * 0.45 + shimmer) * env;
        break;
      }
      case 4: {
        const thud = Math.sin(TAU * (72 + 40 * Math.exp(-t / 0.03)) * t) * Math.exp(-t / 0.12);
        const clunk = t > 0.052 ? Math.sin(TAU * 104 * (t - 0.052)) * Math.exp(-(t - 0.052) / 0.06) * 0.4 : 0;
        hit = thud + clunk + bp.step(n) * Math.exp(-t / 0.012) * 0.5;
        break;
      }
      case 5: {
        hit = (Math.sin(TAU * 2460 * t) + 0.55 * Math.sin(TAU * 3710 * t) + 0.3 * Math.sin(TAU * 5210 * t)) *
          Math.exp(-t / 0.032) + hp.step(n) * Math.exp(-t / 0.003) * 0.35;
        break;
      }
      case 6: {
        const freq = 49 + 5 * Math.sin(TAU * 6.5 * t);
        phase += (TAU * freq) / rate;
        const env = (1 - Math.exp(-t / 0.03)) * Math.exp(-t / 0.52);
        hit = (Math.sin(phase) + 0.22 * Math.sin(phase * 2) + 0.08 * Math.sin(TAU * 98 * t)) * env;
        break;
      }
      case 7: {
        const grains = Math.sin(TAU * (118 + 130 * t) * t) > 0.62 ? 1 : -0.2;
        const env = (1 - Math.exp(-t / 0.02)) * Math.exp(-t / 0.21);
        hit = hp.step(n) * grains * env * 0.8 + Math.sin(TAU * 880 * t) * env * 0.12;
        break;
      }
      case 8: {
        const f = 213 + 38 * Math.exp(-t / 0.03);
        phase += (TAU * f) / rate;
        hit = (Math.sin(phase) + 0.45 * Math.sin(phase * 2.14) + 0.2 * Math.sin(phase * 3.31)) * Math.exp(-t / 0.23) +
          bp.step(n) * Math.exp(-t / 0.005) * 0.35;
        break;
      }
      case 9: {
        const f = 302 + 52 * Math.exp(-t / 0.026);
        phase += (TAU * f) / rate;
        hit = (Math.sin(phase) + 0.5 * Math.sin(phase * 2.27) + 0.22 * Math.sin(phase * 3.63)) * Math.exp(-t / 0.17) +
          hp.step(n) * Math.exp(-t / 0.004) * 0.35;
        break;
      }
      case 10: {
        const f = 116 + 38 * Math.exp(-t / 0.036);
        phase += (TAU * f) / rate;
        const box = lp.step(n) * 0.8;
        hit = (Math.sin(phase) + 0.3 * Math.sin(phase * 1.47)) * Math.exp(-t / 0.31) + box * Math.exp(-t / 0.045) * 0.55;
        break;
      }
      case 11: {
        let grains = 0;
        for (let g = 0; g < rattleSeeds.length; g++) {
          const start = rattleSeeds[g];
          if (t >= start) grains += Math.sin(TAU * (3100 + g * 430) * (t - start)) * Math.exp(-(t - start) / 0.016);
        }
        hit = (grains * 0.55 + hp.step(n) * 0.3) * Math.exp(-t / 0.15);
        break;
      }
      case 12: {
        const snip = (t < 0.014 ? 1 : 0) + (t > 0.034 ? 0.8 : 0);
        hit = (Math.sin(TAU * 2950 * t) + 0.4 * Math.sin(TAU * 4300 * t)) * Math.exp(-t / 0.03) * snip +
          hp.step(n) * Math.exp(-t / 0.0025) * 0.4;
        break;
      }
      case 13: {
        const d1 = Math.sin(TAU * 784 * t) * Math.exp(-t / 0.21);
        const d2 = t > 0.11 ? Math.sin(TAU * 587.33 * (t - 0.11)) * Math.exp(-(t - 0.11) / 0.26) * 0.8 : 0;
        hit = d1 + d2 + 0.18 * Math.sin(TAU * 2349 * t) * Math.exp(-t / 0.07);
        break;
      }
      case 14: {
        let grains = 0;
        const times = [0, 0.045, 0.083, 0.132, 0.19, 0.245, 0.31];
        for (const s of times) {
          if (t >= s) grains += Math.exp(-(t - s) / 0.028) * (0.55 + 0.45 * Math.sin(TAU * 1850 * (t - s)));
        }
        hit = (bp.step(n) * 0.7 + grains * 0.35 * Math.sin(TAU * 1260 * t)) * Math.exp(-t / 0.3);
        break;
      }
      default: {
        const hiss = (1 - Math.exp(-t / 0.008)) * Math.exp(-t / 0.13);
        const squeak = Math.sin(TAU * (620 + 260 * Math.exp(-t / 0.08)) * t) * Math.exp(-t / 0.08) * 0.34;
        hit = hp.step(n) * hiss * 0.65 + squeak;
        break;
      }
    }
    data[i] = hit;
  }
  return data;
}

function renderSynth(profile, drum, rate, length, kit, seedState) {
  const data = new Float32Array(length);
  const noise = () => {
    seedState.seed = (Math.imul(1664525, seedState.seed) + 1013904223) >>> 0;
    return seedState.seed / 2147483648 - 1;
  };
  const bright = profile.brightness ?? 0.8;
  const chip = profile.family === 'chip';
  const found = profile.family === 'found';
  if (found) return renderFound(drum, rate, length, profile, seedState);

  const hpNoise = biquad('highpass', clamp(5200 * bright, 1800, rate * 0.42), 0.8, rate);
  const snareBand = biquad('bandpass', clamp(profile.snareBright ?? 3600, 900, rate * 0.42), 0.9, rate);
  const snareBodyHp = biquad('highpass', 110, 0.7, rate);
  const clapBand = biquad('bandpass', clamp(profile.clapFreq ?? 1500, 700, rate * 0.4), 1.2, rate);
  const crashHp = biquad('highpass', clamp(3800 * bright, 1500, rate * 0.42), 0.7, rate);
  const rimBand = biquad('bandpass', clamp(profile.rimHz ?? 1700, 600, rate * 0.4), 1.6, rate);
  const tomNoise = biquad('bandpass', 1900, 0.9, rate);
  const shakerHp = biquad('highpass', clamp(4800 * bright, 1800, rate * 0.42), 0.8, rate);
  const zapBand = biquad('bandpass', clamp(900 * bright, 300, rate * 0.4), 1.8, rate);

  let phase = 0, phase2 = 0, phase3 = 0, subPhase = 0;
  let echoL = 0, echoR = 0;
  const echoSamples = Math.max(1, Math.round((profile.echo ?? 0.16) * rate));
  const echoMix = profile.echoMix ?? 0.06;
  const echo = echoMix > 0.001 ? new Float32Array(length + echoSamples) : null;

  const kitRoot = kits[kit]?.[0] ?? 60;
  const tomFreqs = [clamp(kitRoot * 3.2 * (profile.tomBase ?? 1), 150, 300), clamp(kitRoot * 2.35 * (profile.tomBase ?? 1), 105, 205), clamp(kitRoot * 1.55 * (profile.tomBase ?? 1), 70, 145)];
  const bellBase = profile.bellHz ?? 440;
  const claveBase = profile.claveHz ?? 2200;

  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const n = noise();
    let hit = 0;
    switch (drum) {
      case 0: {
        const end = profile.kickEnd ?? 55;
        const start = profile.kickStart ?? end * 2.8;
        const sweep = profile.sweep ?? 0.03;
        const freq = end + (start - end) * Math.exp(-t / sweep);
        phase += (TAU * freq) / rate;
        const tau = profile.kickDecay ?? 0.22;
        const env = Math.exp(-t / tau);
        const body = Math.sin(phase) * (1 + 0.18 * Math.exp(-t / 0.03));
        const click = hpNoise.step(n) * Math.exp(-t / 0.0028) * (profile.kickClick ?? 0.5);
        const knock = snareBodyHp.step(n) * Math.exp(-t / 0.014) * 0.35;
        const tail = Math.sin(phase * 0.5) * Math.exp(-t / (tau * 0.8)) * 0.18;
        hit = (body + tail) * env + click + knock;
        break;
      }
      case 1: {
        const f = profile.snareTone ?? 190;
        const t1 = Math.exp(-t / (profile.snareDecay ?? 0.12));
        const t2 = Math.exp(-t / ((profile.snareDecay ?? 0.12) * 0.62));
        const mode = Math.sin(TAU * f * t) * t1 + 0.44 * Math.sin(TAU * f * 1.68 * t) * t2;
        const noiseTau = (profile.snareDecay ?? 0.12) * 1.15;
        const band = snareBand.step(n) * Math.exp(-t / noiseTau);
        const air = hpNoise.step(n) * Math.exp(-t / 0.012);
        const crack = hpNoise.step(n) * Math.exp(-t / 0.0018) * (profile.snareCrack ?? 0.4);
        const chipNoise = chip ? Math.round(clamp(band * 2.2, -1, 1) * 8) / 8 : band;
        hit = mode * 0.82 + chipNoise * (profile.snareNoise ?? 0.7) + air * 0.25 + crack;
        break;
      }
      case 2:
      case 3: {
        const base = (profile.hatTone ?? 6000);
        const ratios = [1, 1.342, 1.63, 2.12, 2.54, 3.18, 3.91];
        let metal = 0;
        for (let m = 0; m < ratios.length; m++) {
          metal += Math.sin(TAU * base * ratios[m] * 0.63 * t + m * 0.7) * (m % 2 ? -1 : 1) / (1 + m * 0.32);
        }
        const tau = drum === 2 ? (profile.hatDecay ?? 0.04) : (profile.openDecay ?? 0.28);
        const env = Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0008));
        const noisePart = hpNoise.step(n);
        hit = (metal * 0.34 * (profile.hatMetal ?? 0.4) + noisePart * 0.72) * env;
        if (chip) hit = Math.round(clamp(hit * 2.4, -1, 1) * 6) / 6 * 0.8;
        break;
      }
      case 4: {
        const spacing = 0.0115;
        let bursts = 0;
        for (let b = 0; b < 4; b++) {
          const start = b * spacing;
          if (t >= start) bursts += Math.exp(-(t - start) / 0.0045) * (b === 3 ? 0.62 : 1 - b * 0.1);
        }
        const tail = Math.exp(-t / (profile.clapDecay ?? 0.14)) * 0.45;
        const band = clapBand.step(n);
        const high = hpNoise.step(n) * 0.25;
        hit = (band * 0.75 + high) * (bursts * 0.62 + tail);
        break;
      }
      case 5: {
        const f = profile.rimHz ?? 1700;
        const tau = 0.021;
        const tone = Math.sin(TAU * f * t) * Math.exp(-t / tau) + 0.55 * Math.sin(TAU * f * 1.83 * t) * Math.exp(-t / (tau * 0.65));
        const tick = rimBand.step(n) * Math.exp(-t / 0.0025) * 0.8 + hpNoise.step(n) * Math.exp(-t / 0.0015) * 0.35;
        hit = tone * 0.9 + tick;
        break;
      }
      case 6: {
        const hz = profile.subHz ?? clamp(kitRoot, 41, 82);
        subPhase += (TAU * hz) / rate;
        const tau = profile.subDecay ?? 0.8;
        const env = (1 - Math.exp(-t / 0.004)) * Math.exp(-t / tau);
        const drive = profile.family === 'hard' ? 3.2 : profile.family === 'chip' ? 1.8 : 1.35;
        let wave = Math.sin(subPhase) + 0.2 * Math.sin(subPhase * 2) + 0.08 * Math.sin(subPhase * 3);
        if (chip) wave = Math.tanh(wave * 4.2);
        hit = Math.tanh(wave * drive * env) * 0.82;
        break;
      }
      case 7: {
        const tau = profile.crashDecay ?? 0.6;
        const env = Math.exp(-t / tau) * (1 - Math.exp(-t / 0.002));
        let metal = 0;
        const base = 214 * bright;
        const ratios = [2.9, 4.07, 5.31, 6.98, 8.42, 10.63, 12.91];
        for (let m = 0; m < ratios.length; m++) {
          metal += Math.sin(TAU * base * ratios[m] * t + m * 1.3) * (1 / (1 + m * 0.25));
        }
        const noiseBed = crashHp.step(n);
        hit = (metal * 0.2 + noiseBed * 0.8) * env;
        break;
      }
      case 8:
      case 9:
      case 10: {
        const idx = drum - 8;
        const target = tomFreqs[idx];
        const freq = target + target * 0.22 * Math.exp(-t / 0.03);
        phase2 += (TAU * freq) / rate;
        const tau = (profile.kickDecay ?? 0.22) * [0.72, 0.92, 1.18][idx] + 0.03;
        const env = Math.exp(-t / tau);
        const skin = Math.sin(phase2) * 0.86 + 0.26 * Math.sin(phase2 * 1.55) * Math.exp(-t / (tau * 0.55));
        const stick = tomNoise.step(n) * Math.exp(-t / 0.0055) * 0.55 + hpNoise.step(n) * Math.exp(-t / 0.002) * 0.22;
        hit = skin * env + stick;
        if (chip) hit = Math.round(clamp(hit * 2, -1, 1) * 5) / 5;
        break;
      }
      case 11: {
        const tau = profile.shakerDecay ?? 0.06;
        const env = (1 - Math.exp(-t / 0.006)) * Math.exp(-t / tau);
        const grain = 0.72 + 0.28 * Math.sin(TAU * (profile.shakerRate ?? 61) * t + 0.5);
        hit = shakerHp.step(n) * env * grain;
        break;
      }
      case 12: {
        phase3 += (TAU * claveBase) / rate;
        const tau = profile.claveDecay ?? 0.04;
        hit = (Math.sin(phase3) + 0.35 * Math.sin(phase3 * 2.72)) * Math.exp(-t / tau) +
          hpNoise.step(n) * Math.exp(-t / 0.0022) * 0.35;
        break;
      }
      case 13: {
        const base = bellBase;
        const tau = profile.bellDecay ?? 0.36;
        const modEnv = Math.exp(-t / (tau * 0.45));
        const ratio = profile.family === 'disco' ? 2 : profile.family === 'dub' ? 1.41 : 2.76;
        const index = profile.family === 'hard' ? 2.6 : 1.7;
        const phaseMod = Math.sin(TAU * base * ratio * t) * index * modEnv;
        const carrier = Math.sin(TAU * base * t + phaseMod);
        const upper = Math.sin(TAU * base * 2.02 * t + 0.4) * 0.28 * Math.exp(-t / (tau * 0.4));
        hit = (carrier + upper) * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0025));
        if (chip) hit = Math.round(clamp(hit * 2.1, -1, 1) * 5) / 5;
        break;
      }
      case 14: {
        const tau = profile.rideDecay ?? 0.5;
        const env = Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0015));
        const base = 512 * bright;
        let ping = 0;
        const ratios = [2.19, 3.04, 4.11, 5.37, 6.86, 8.7];
        for (let m = 0; m < ratios.length; m++) {
          ping += Math.sin(TAU * base * ratios[m] * t + m * 0.4) * (m === 0 ? 0.9 : 0.45 / (1 + m * 0.25));
        }
        const bellPing = Math.sin(TAU * 2180 * bright * t) * Math.exp(-t / 0.085) * 0.35;
        hit = ping * 0.38 * env + crashHp.step(n) * 0.36 * env + bellPing;
        break;
      }
      default: {
        const family = profile.family;
        let from = 520, to = 130, sweep = 0.16;
        if (family === 'chip') { from = 1760; to = 220; sweep = 0.13; }
        if (family === 'hard') { from = 280; to = 1180; sweep = 0.22; }
        if (family === 'disco') { from = 2400; to = 180; sweep = 0.14; }
        if (family === 'dub') { from = 140; to = 92; sweep = 0.38; }
        if (family === 'tape') { from = 720; to = 180; sweep = 0.2; }
        const f = to + (from - to) * Math.exp(-t / (sweep * 0.55));
        phase += (TAU * f) / rate;
        const env = Math.exp(-t / sweep) * (1 - Math.exp(-t / 0.004));
        let wave;
        if (chip) wave = Math.sign(Math.sin(phase)) * 0.75;
        else if (family === 'hard' || family === 'disco') wave = Math.tanh(Math.sin(phase) * 3.4);
        else wave = Math.sin(phase) + 0.35 * Math.sin(phase * 2.01);
        const air = zapBand.step(n) * 0.38;
        hit = (wave * 0.72 + air) * env;
        break;
      }
    }
    if (profile.flutter) hit *= 1 + profile.flutter * Math.sin(TAU * 3.7 * t);
    if (profile.hiss) hit += n * profile.hiss * Math.exp(-t / 0.25);
    if (echo) {
      if (echoMix > 0.2) {
        echoL += (hit - echoL) * 0.12;
        echoR += (echoL - echoR) * 0.08;
        hit += (echoL - echoR) * echoMix;
      } else {
        hit += (i >= echoSamples ? echo[i - echoSamples] : 0) * echoMix;
      }
      echo[i] = hit / (1 + Math.abs(hit) * 0.25);
    }
    const drive = profile.kickDrive ?? 1.5;
    if (drum === 0 || drum === 1 || drum === 4 || drum === 8 || drum === 9 || drum === 10) {
      hit = Math.tanh(hit * (0.75 + drive * 0.35));
    } else {
      hit = Math.tanh(hit * 1.05);
    }
    data[i] = hit;
  }
  if (profile.family === 'chip') {
    const hold = 2;
    for (let i = 0; i < data.length; i++) {
      if (i % hold === 0) {
        const q = Math.round(clamp(data[i] * 1.8, -1, 1) * 127) / 127;
        data[i] = q;
      } else data[i] = data[i - 1];
    }
  }
  return data;
}

function finish(data, rate, seedState) {
  const n = data.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += data[i];
  const mean = sum / Math.max(1, n);
  for (let i = 0; i < n; i++) data[i] -= mean;
  const fadeIn = Math.max(1, Math.min(32, Math.round(rate * 0.00035)));
  const fadeOut = Math.max(1, Math.min(Math.round(rate * 0.012), Math.floor(n / 3)));
  for (let i = 0; i < fadeIn; i++) data[i] *= i / fadeIn;
  for (let i = 0; i < fadeOut; i++) {
    const u = i / fadeOut;
    data[n - 1 - i] *= 0.5 * (1 - Math.cos(Math.PI * u));
  }
  return data;
}

function normalize(data, targetDb) {
  const block = 2205;
  let strongest = 0;
  const blocks = [];
  for (let i = 0; i + block <= data.length; i += block) {
    let e = 0;
    for (let j = i; j < i + block; j++) e += data[j] * data[j];
    const r = Math.sqrt(e / block);
    blocks.push(r);
    if (r > strongest) strongest = r;
  }
  if (!blocks.length) {
    let e = 0;
    for (let i = 0; i < data.length; i++) e += data[i] * data[i];
    blocks.push(Math.sqrt(e / Math.max(1, data.length)));
    strongest = blocks[0];
  }
  const active = blocks.filter((r) => r >= strongest * 0.1);
  const rms = Math.sqrt(active.reduce((s, r) => s + r * r, 0) / Math.max(1, active.length)) || 1e-9;
  const target = 10 ** (targetDb / 20);
  let gain = target / rms;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    data[i] *= gain;
    const a = Math.abs(data[i]);
    if (a > peak) peak = a;
  }
  const ceiling = 0.84;
  if (peak > ceiling) {
    const scale = ceiling / peak;
    for (let i = 0; i < data.length; i++) data[i] *= scale;
  }
  return data;
}

export function synthDrum(context, { kit, drum, ms }) {
  const rate = context.sampleRate || 44100;
  const length = Math.max(32, Math.round((ms * rate) / 1000));
  const profile = profileFor(kit);
  const seedState = { seed: (hashString(kit) ^ Math.imul(drum + 1, 2654435761)) >>> 0 };
  const data = renderSynth(profile, drum, rate, length, kit, seedState);
  finish(data, rate, seedState);
  normalize(data, categoryTarget(drum));
  const buffer = context.createBuffer(1, length, rate);
  buffer.getChannelData(0).set(data);
  return buffer;
}
