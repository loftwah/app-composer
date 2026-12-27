import { kits, presets } from "./library.js";

const sizes = new Map([
  ["square", [1080, 1080]],
  ["story", [1080, 1920]],
  ["wide", [1200, 630]],
]);
const white = "#ffffff",
  ink = "#0c0b12";
const display = 'Impact, "Arial Black", "Helvetica Neue", Arial, sans-serif';
const mono = "Menlo, Consolas, monospace";

function palette(color, def) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return def;
  return color;
}

// Construct the cover from public catalogue labels and step data only. Never
// use filenames, project titles, pad labels, MIDI names, or sample metadata.
function caption(p) {
  const pattern = p.patterns[p.pattern];
  const steps = Array.from({ length: pattern.length }, () => [0, 0, 0, 0]);
  for (const hit of pattern.hits) {
    const row = hit.pad === 0 ? 3 : hit.pad === 1 ? 2 : hit.pad <= 3 ? 1 : 0;
    if (steps[hit.step] && hit.chance !== 0)
      steps[hit.step][row] = Math.max(steps[hit.step][row], hit.velocity ?? 1);
  }
  return {
    title: presets[p.preset]?.name || "Open session",
    kit: kits[p.kit]?.name || "SP-16",
    bpm: Number.isFinite(p.bpm) ? String(+p.bpm.toFixed(1)) : "—",
    pattern: "ABCD"[p.pattern],
    steps,
  };
}

function record(ctx, x, y, r, accent) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.48);
  // Radiating tick marks spill off the edge of the sleeve.
  for (let i = 0; i < 144; i++) {
    ctx.rotate(Math.PI / 72);
    ctx.fillStyle = accent;
    ctx.globalAlpha = i % 6 === 0 ? 0.82 : 0.28;
    ctx.fillRect(
      0,
      r * 1.04,
      i % 6 === 0 ? 8 : 2,
      r * (i % 3 === 0 ? 0.6 : 0.24),
    );
  }
  ctx.globalAlpha = 1;
  const gloss = ctx.createLinearGradient(-r, -r, r, r);
  ["#181722", "#0b0a12", "#565764", "#090914", "#302e35", "#0a0a13"].forEach(
    (color, i) => gloss.addColorStop(i / 5, color),
  );
  const circle = (radius, fill) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    } else ctx.stroke();
  };
  circle(r, gloss);
  for (let i = 0; i < 68; i++) {
    ctx.strokeStyle = i % 12 === 0 ? "#05040ad6" : "#ffffff28";
    ctx.lineWidth = i % 12 === 0 ? 4 : 1;
    circle(r * (1 - i * 0.009));
  }
  circle(r * 0.34, accent);
  circle(r * 0.025, ink);
  ctx.strokeStyle = "#080710bb";
  ctx.lineWidth = r * 0.018;
  circle(r * 0.29);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.23, 0.23, Math.PI - 0.23);
  ctx.stroke();
  ctx.restore();
}

async function sleeve(ctx, w, h, skin, accent, wide, story, poster) {
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, w, h);
  const x = wide ? 887 : 540,
    y = wide
      ? 310
      : poster && skin.slug === "shiit"
        ? story
          ? 832
          : 512
        : story
          ? 685
          : 427;
  const side =
    skin.slug === "shiit"
      ? wide
        ? 584
        : story
          ? 1050
          : poster
            ? 754
            : 820
      : wide
        ? 750
        : story
          ? 1370
          : 1110;
  const base = palette(skin.base, "#273049");
  const glow = ctx.createRadialGradient(x, y, 5, x, y, side * 0.86);
  glow.addColorStop(0, accent);
  glow.addColorStop(0.67, base);
  glow.addColorStop(1, ink);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  let drawn = false;
  if (Number.isInteger(skin.index) && skin.index >= 0 && skin.index <= 8) {
    const image = new Image();
    image.src = "/sp16/skin-" + skin.index + ".webp";
    try {
      await image.decode();
      ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
      if (poster && skin.slug === "shiit") return;
      drawn = true;
    } catch {
      /* Standard cover also works offline. */
    }
  }
  if (!drawn) record(ctx, x, y, side * 0.39, accent);
  const shade = (x2, y2, stops) => {
    const grad = ctx.createLinearGradient(0, 0, x2, y2);
    for (const [at, opacity] of stops)
      grad.addColorStop(at, "rgba(8,8,13," + opacity + ")");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  };
  if (wide)
    shade(w, 0, [
      [0, 1],
      [0.43, 1],
      [0.67, 0.16],
      [1, 0],
    ]);
  shade(
    0,
    h,
    wide
      ? [
          [0, 0.36],
          [0.2, 0],
          [0.47, 0.05],
          [0.67, 0.92],
          [0.92, 0.99],
          [1, 1],
        ]
      : story
        ? [
            [0, 0.98],
            [0.12, 0.75],
            [0.23, 0],
            [0.42, 0.02],
            [0.58, 0.72],
            [0.71, 1],
            [1, 1],
          ]
        : [
            [0, 0.82],
            [0.1, 0.62],
            [0.21, 0.04],
            [0.4, 0.02],
            [0.6, 0.72],
            [0.78, 0.98],
            [1, 1],
          ],
  );
}

// Each column is one step. Bottom to top: kick, snare, hats and remaining
// pads. Keep the complete pattern visible, including quiet hits and rests.
function notation(ctx, steps, x, y, width, height, accent) {
  const spacing = width / (steps.length - 0.16);
  const gutter = spacing * 0.08;
  const lane = height / 4;
  for (let i = 0; i < steps.length; i++) {
    const left = x + spacing * i + (i % 4 === 0 ? 0 : gutter);
    const size = spacing - gutter * (i % 4 === 3 ? 3 : 2);
    for (let j = 0; j < 4; j++) {
      const strength = steps[i][j];
      ctx.fillStyle = strength
        ? j === 3
          ? accent
          : white
        : i % 4 === 0
          ? "#38383f"
          : "#23232b";
      ctx.globalAlpha = strength ? 0.4 + 0.6 * strength : 1;
      ctx.fillRect(
        Math.round(left),
        Math.round(y + lane * j),
        Math.max(1, Math.round(size)),
        Math.floor(lane * 0.76),
      );
    }
  }
  ctx.globalAlpha = 1;
}

async function draw(skin, format, data, kitName) {
  const [w, h] = sizes.get(format) || sizes.get("square");

  const wide = format === "wide",
    story = format === "story";
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw Error("This browser couldn’t draw the beat card.");
  let accent = palette(skin.accent, "#ff9356");
  const [r, g, b] = accent
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16));
  if (0.21 * r + 0.72 * g + 0.07 * b < 136)
    accent =
      "rgb(" + [r, g, b].map((n) => Math.round(n * 0.57 + 110)).join(",") + ")";
  await sleeve(c, w, h, skin, accent, wide, story, !data);
  const m = wide ? 52 : 62,
    top = wide ? 42 : story ? 194 : 56;
  const measure = (text) => c.measureText(text).width;
  function label(
    text,
    x,
    y,
    size,
    { color = white, max = w, font = mono, slant = 0 } = {},
  ) {
    c.save();
    c.font = "900 " + size + "px " + font;
    c.fillStyle = color;
    const width = Math.min(max, measure(text));
    c.translate(x, y);
    c.transform(1, 0, slant, 1, 0, 0);
    c.fillText(text, 0, 0, max);
    c.restore();
    return width;
  }
  const tag = (x, y, width, height) => {
    c.save();
    c.fillStyle = accent;
    c.translate(x, y);
    c.transform(1, 0, -0.15, 1, 0, 0);
    c.fillRect(0, 0, width, height);
    c.restore();
  };
  const brand = wide && data ? 32 : 40;
  const logo = { font: "Arial, sans-serif", slant: -0.15 };
  const base = top + brand;
  const mark = label("LOFTWAH", m, base, brand, { ...logo, max: brand * 4.8 });
  const fm = m + mark + brand * 0.38;
  tag(fm + brand * 0.14, top + 2, brand * 1.83, brand * 1.15);
  label("FM", fm + brand * 0.12, base, brand, {
    ...logo,
    color: ink,
    max: brand * 1.48,
  });
  label("/  SP-16", fm + brand * 2.12, base, brand * 0.88, {
    max: brand * 4,
    slant: -0.15,
  });

  const tagline = kitName
    ? kitName.toUpperCase() + "  /  DRUM KIT"
    : "16 PADS  /  DRUM MACHINE";
  // SHIIT already has its name and domain printed on the sleeve.
  if (!data && !wide && skin.slug === "shiit") {
    label(tagline, m, story ? 1490 : 960, 48, {
      color: accent,
      max: w - 2 * m,
    });
    label("spin.loftwah.com", m, story ? 1570 : 1020, 34);
    return canvas;
  }
  if (data) {
    // Keep a uniform gap from the unit, even with fractional tempos.
    const digits = wide ? 58 : 72;
    c.font = "900 " + digits + "px " + display;
    const digitWidth = Math.min(measure(data.bpm), digits * 2.3);
    const badgeWidth = digitWidth + (wide ? 95 : 112);
    const badgeX = w - m - badgeWidth,
      badgeH = wide ? 68 : 84;
    const italic = { color: ink, slant: -0.13 };
    tag(badgeX + 8, top - 4, badgeWidth, badgeH);
    label(data.bpm, badgeX + 14, top + badgeH * 0.72, digits, {
      ...italic,
      max: digitWidth,
      font: display,
    });
    label("BPM", badgeX + digitWidth + 26, top + badgeH * 0.7, wide ? 26 : 31, {
      ...italic,
      max: wide ? 52 : 64,
    });
  }
  const title = (data?.title ?? skin.name).toUpperCase();
  const words = title.split(" ");
  c.font = "900 100px " + display;
  const max = wide ? 666 : w - 2 * m - 20;
  const rows = [title];
  if (words.length > 1 && measure(title) > max * 0.83) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "),
        b = words.slice(i).join(" ");
      const score = Math.max(measure(a), measure(b));
      if (score < best) {
        best = score;
        rows.splice(0, rows.length, a, b);
      }
    }
  }
  const size = Math.min(
    !data ? 146 : wide ? 117 : story ? 177 : 151,
    ((100 * max) / Math.max(...rows.map(measure))) * 1.23,
  );
  const bottom =
    !data && wide
      ? rows.length === 1
        ? 323
        : 370
      : wide
        ? 330
        : story
          ? 1248
          : 738;
  c.shadowColor = "rgba(0,0,0,.48)";
  c.shadowBlur = 15;
  c.shadowOffsetY = 5;
  rows.forEach((text, i) => {
    label(text, m - 4, bottom - (rows.length - 1 - i) * size * 0.86, size, {
      max,
      font: display,
      slant: -0.065,
    });
  });
  c.shadowBlur = c.shadowOffsetY = 0;
  c.shadowColor = "transparent";
  if (!data) {
    // Link previews cannot read the URL fragment. Draw the public skin
    // without inventing a pattern, groove or tempo for the shared beat.
    if (!wide) {
      label(tagline, m, bottom + 86, 48, { color: accent, max: w - 2 * m });
      label("spin.loftwah.com", m, story ? 1635 : 1020, 34);
      return canvas;
    }
    tag(m + 9, 420, 395, 78);
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(m + 28, 442);
    c.lineTo(m + 54, 459);
    c.lineTo(m + 28, 476);
    c.fill();
    label("PLAY THE SP-16", m + 74, 477, 46, {
      font: display,
      max: 293,
      color: ink,
      slant: -0.09,
    });
    label(tagline, m, 576, 26, { color: accent, max: 560 });
    if (skin.slug === "shiit")
      label("spin.loftwah.com", m, 382, 29, { max: 283 });
    else label("spin.loftwah.com", w - m - 283, 576, 29, { max: 283 });
    return canvas;
  }
  const metaY = bottom + (wide ? 57 : story ? 88 : 65);
  const metadata = wide ? 26 : story ? 36 : 32;
  const kit = label(data.kit.toUpperCase(), m, metaY, metadata, {
    color: accent,
    max: wide ? 300 : 425,
  });
  label(" / " + skin.name.toUpperCase(), m + kit, metaY, metadata, {
    max: (wide ? 655 : w - 2 * m) - kit,
  });
  const gridY = wide ? 432 : story ? 1415 : 858,
    gridH = wide ? 86 : story ? 128 : 98;
  notation(c, data.steps, m, gridY, w - 2 * m, gridH, accent);
  const foot = wide ? 577 : story ? 1635 : 1025;
  const number = wide ? 24 : 30;
  label(
    "PATTERN " + data.pattern + "   " + data.steps.length + " STEPS",
    m,
    foot,
    number,
    { color: accent, max: (w - 2 * m) * 0.5 },
  );
  const url = "spin.loftwah.com";
  c.font = "900 " + number + "px " + mono;
  label(url, w - m - measure(url), foot, number);
  return canvas;
}

function encode(canvas, mime, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(Error("Couldn’t export this beat card.")),
      mime,
      quality,
    ),
  );
}

export async function beatCard(p, skin, format, kitName) {
  return encode(
    await draw(skin, format, p ? caption(p) : null, kitName),
    "image/png",
  );
}

export async function skinPoster(skin) {
  const canvas = await draw(skin, "wide");
  for (const quality of [0.9, 0.85, 0.8, 0.74, 0.67]) {
    const blob = await encode(canvas, "image/jpeg", quality);
    if (blob.size < 200000) return blob;
  }
  return encode(canvas, "image/jpeg", 0.58);
}
