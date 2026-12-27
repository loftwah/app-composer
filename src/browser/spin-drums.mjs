import { kits } from '../lib/spin-kits.mjs';

// Render once per pad. Seeded noise keeps shared hits and overdubs identical.
export function synthDrum(context, { kit, drum, ms }) {
  const [root, decay, drive, brightness] = kits[kit];
  const rate = 44100;
  const buffer = context.createBuffer(1, Math.round((ms * rate) / 1000), rate);
  const data = buffer.getChannelData(0);
  let seed = root * 37 + drum,
    low = 0,
    last = 0;
  const tau = Math.PI * 2;
  const sin = Math.sin,
    exp = Math.exp;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      u = t / decay;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    low += 0.28 * (noise - low);
    const air = (noise - last) * brightness + low * 0.32;
    last = noise;
    const tone = (hz) => sin(tau * t * hz);
    const drop = (hz, bend, speed) => sin(tau * (hz * t + bend * (1 - exp(-speed * t))));
    const metal = tone(3183 * brightness) * tone(4711 * brightness) + tone(6841 * brightness) * 0.42;
    let hit;
    switch (drum) {
      case 0:
        hit = drop(root, 2.6, 54) * exp(-10 * u) + 0.45 * noise * exp(-330 * t);
        break;
      case 1:
        hit = drop(135 + root, 0.48, 85) * exp(-31 * u) + (low + air * 0.38) * exp(-17 * u);
        break;
      case 2:
      case 3:
        hit = (0.4 * metal + air) * exp(-(drum === 2 ? 76 : 12) * u);
        break;
      case 4:
        hit = (low + 0.32 * noise) * (exp(-20 * u) + (t < 0.036 ? exp(-230 * (t % 0.012)) : 0));
        break;
      case 5:
        hit = (tone(root * 8) + tone(1280) + 0.4 * noise) * exp(-54 * u);
        break;
      case 6:
        hit = drop(root * 0.75, 0.35, 45) * exp(-5 * u);
        break;
      case 7:
        hit = (air + metal * 0.3 + low) * exp(-4.7 * u);
        break;
      case 8:
      case 9:
      case 10:
        hit = (drop(root * [3.4, 2.55, 1.7][drum - 8], 1.25, 25) + 0.16 * low) * exp(-(34 - 2 * drum) * u);
        break;
      case 11:
        hit = air * exp(-49 * Math.abs(u - 0.027));
        break;
      case 12:
        hit = tone(1380 + root * 10) * exp(-62 * u);
        break;
      case 13:
        hit = (tone(root * 10) + tone(root * 14.83)) * exp(-15 * u);
        break;
      case 14:
        hit = (metal + 0.35 * air + tone(2400 * brightness) * 0.35) * exp(-8 * u);
        break;
      case 15:
        hit = drop(root * 2, 54, 19) * exp(-17 * u);
        break;
    }
    if (kit === 'Bit Crush') hit = i % 6 ? data[i - 1] : Math.round(hit * 12) / 12;
    data[i] = hit;
  }
  const level = [0.79, 0.61, 0.28, 0.31, 0.53, 0.4, 0.72, 0.36, 0.58, 0.58, 0.6, 0.3, 0.36, 0.39, 0.32, 0.4][
    drum
  ];
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.tanh(data[i] * drive) * level * Math.min(1, i / 10, (data.length - i) / 250);
  }
  return buffer;
}
