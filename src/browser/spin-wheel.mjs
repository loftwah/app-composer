import { skin, skins } from './spin-skins.mjs';
import { rotations } from '../lib/spin-rotation.mjs';
import { spinChoiceIcon } from './spin-art.mjs';

/** @typedef {CanvasRenderingContext2D} Context */
export const turn = 2 * Math.PI;
/** @param {number} winner @param {number} count */
export const winnerAngle = (winner, count) => (-winner * turn) / count;
export const spinDuration = 1510;

const ink = '#190f34';
const paper = '#fff';
const orange = '#fc5b05';
export const spinSectorColours = skins.arcade.wheel;

/** @param {number} angle */
const wrap = (angle) => ((angle % turn) + turn) % turn;
/** @param {number} count */
const teeth = (count) => Math.max(18, count);

/** @param {number} start @param {number} target */
export function spinDistance(start, target, direction = 1) {
  return direction * (4 * turn + wrap((target - start) * direction));
}

/** @param {number} start @param {number} distance @param {number} progress */
export function spinAngleAt(start, distance, progress) {
  return start + distance * (1 - (1 - progress) ** 3.5);
}

/** @param {number} angle @param {number} count */
export function spinDetent(angle, count) {
  return Math.floor((angle / turn) * teeth(count));
}

/**
 * @param {Context} context @param {number} x @param {number} y @param {number} radius
 * @param {string | CanvasGradient | null} fill @param {string} [stroke]
 */
function disc(context, x, y, radius, fill, stroke, width = 1) {
  context.beginPath();
  context.arc(x, y, radius, 0, turn);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.stroke();
  }
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** @param {Context} context @param {string} label @param {number} width */
function shortLabel(context, label, width) {
  if (context.measureText(label).width <= width) return label;
  let text = '';
  for (const { segment } of segmenter.segment(label)) {
    if (context.measureText(text + segment + '…').width > width) break;
    text += segment;
  }
  return text.trimEnd() + '…';
}

// Split by measured width, keeping complete words on each line when possible.
/** @param {Context} context @param {string} label @param {number} width @param {number} size */
function fitLabel(context, label, width, size, tolerance = 1) {
  context.font = `800 ${size}px system-ui, sans-serif`;
  /** @param {string} text */
  const measure = (text) => context.measureText(text).width;
  let lines = [label],
    widest = measure(label);
  if (widest > width) {
    const words = label.split(/\s+/);
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(...pair.map(measure));
      if (w < widest) {
        lines = pair;
        widest = w;
      }
    }
  }
  size = Math.max(17, Math.floor(size * Math.min(1, width / widest)));
  context.font = `800 ${size}px system-ui, sans-serif`;
  return { size, lines: lines.map((line) => shortLabel(context, line, width * tolerance)) };
}

// The rim always has one sector per entry. The inner dial has room for twelve
// names. Anchor the final view to the actual result, even between sample points.
/** @param {number} count */
export function dialIndices(count, winner = -1) {
  const n = count > 16 ? 12 : count;
  return Array.from({ length: n }, (_, i) => (Math.max(0, winner) + Math.round((i * count) / n)) % count);
}

const songs = new Set(rotations.flatMap(([, , rows]) => rows).find(([id]) => id === 'aux-cord')?.[3]);

// Keep credits in the full list and result. Don't shorten arbitrary custom
// entries or make two different recordings look like the same choice.
/** @param {string} label @param {string[]} choices */
export function dialTitle(label, choices) {
  if (!songs.has(label) || !label.includes(' · ')) return label;
  const title = label.split(' · ')[0];
  return choices.some(other => other !== label && other.split(' · ')[0] === title) ? label : title;
}

/** @param {Context} context @param {string[]} choices @param {number} angle @param {number} winner */
function paintDial(context, choices, angle, winner) {
  const dense = choices.length > 16;
  if (dense) disc(context, 0, 0, 192, '#251347', ink, 4);
  const indices = dialIndices(choices.length, winner);
  const anchor = angle - Math.PI / 2 + (Math.max(0, winner) * turn) / choices.length;
  for (const [position, index] of indices.entries()) {
    // Even spacing keeps two-line names apart when the slice count isn't a
    // multiple of twelve. Each leader still points at its own exact sector.
    const bearing = anchor + (position * turn) / indices.length;
    const selected = index === winner;
    context.save();
    context.rotate(bearing);
    if (dense) {
      const colour = skin.wheel[index % skin.wheel.length];
      const offset = angle - Math.PI / 2 + (index * turn) / choices.length - bearing;
      const x = 202 * Math.cos(offset),
        y = 202 * Math.sin(offset);
      context.beginPath();
      context.moveTo(178, 0);
      context.lineTo(x, y);
      context.lineWidth = 3;
      context.strokeStyle = colour;
      context.stroke();
      disc(context, x, y, Math.min(5, 480 / choices.length), colour, ink, 2);
    }
    context.translate(dense ? 127 : 150, 0);
    if (Math.cos(bearing) < 0) context.rotate(Math.PI);
    const width = dense ? 94 : choices.length > 13 ? 100 : 108;
    const { size, lines } = fitLabel(
      context,
      dialTitle(choices[index], choices),
      width,
      dense ? 19 : choices.length > 12 ? 18 : 21,
      1.25,
    );
    const w = Math.min(width, Math.max(...lines.map((line) => context.measureText(line).width))) + 12;
    const h = size * lines.length + 4;
    if (!dense || selected) {
      context.beginPath();
      context.roundRect(-w / 2, -h / 2, w, h, 7);
      context.fillStyle = selected ? '#e1ff49' : paper;
      context.fill();
      context.strokeStyle = ink;
      context.lineWidth = 2;
      context.stroke();
    }
    context.fillStyle = dense && !selected ? paper : ink;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, i) => context.fillText(line, 0, (i - (lines.length - 1) / 2) * size, width));
    context.restore();
  }
}

/** @param {Context} context @param {number} bend */
function paintPointer(context, bend) {
  context.save();
  context.translate(0, -270);
  context.rotate(bend);
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(-27, 0);
  context.lineTo(27, 0);
  context.lineTo(23, 22);
  context.lineTo(0, 58);
  context.lineTo(-23, 22);
  context.closePath();
  context.fillStyle = orange;
  context.fill();
  context.strokeStyle = ink;
  context.lineWidth = 6;
  context.stroke();
  disc(context, 0, 12, 8, paper, ink, 3);
  disc(context, 0, 12, 3, ink);
  context.restore();
}

// Dense wheels keep all text and leaders on the live dial. Only the coloured
// sectors depend solely on count, palette and scale. Drop the layer at rest.
/** @type {WeakMap<Context, { count:number, palette:string[], scale:number, canvas:HTMLCanvasElement, layer:Context }>} */
const sectorLayers = new WeakMap();

/** @param {Context} context */
function releaseSectors(context) {
  const cached = sectorLayers.get(context);
  if (!cached) return;
  sectorLayers.delete(context);
  // Retire the scratch bitmap even if the browser delays garbage collection.
  cached.canvas.width = 0;
}

/** @param {Context} context @param {string[]} choices @param {number} scale */
function movingSectors(context, choices, scale) {
  const cached = sectorLayers.get(context);
  if (cached?.count === choices.length && cached.palette === skin.wheel && cached.scale === scale && !cached.layer.isContextLost?.()) {
    return cached.canvas;
  }
  releaseSectors(context);
  const canvas = context.canvas.ownerDocument?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = canvas.height = Math.ceil(456 * scale);
  const layer = canvas.getContext('2d');
  if (!layer || layer.isContextLost?.()) return null;
  canvas.addEventListener?.('contextlost', () => {
    if (sectorLayers.get(context)?.canvas === canvas) releaseSectors(context);
  }, { once: true });
  layer.translate(canvas.width / 2, canvas.height / 2);
  layer.scale(canvas.width / 456, canvas.height / 456);
  paintSectors(layer, choices, 0, -1, false, true);
  sectorLayers.set(context, { count: choices.length, palette: skin.wheel, scale, canvas, layer });
  return canvas;
}

/**
 * @param {Context} context @param {string[]} choices @param {number} angle @param {number} winner
 * @param {boolean} shade @param {boolean} dial
 */
function paintSectors(context, choices, angle, winner, shade, dial) {
  const count = choices.length;
  const spacing = turn / count;
  const radius = 222;
  const sheen = context.createRadialGradient(0, 0, 60, 0, 0, radius);
  sheen.addColorStop(0, '#23004744');
  sheen.addColorStop(0.4, '#ffffff00');
  sheen.addColorStop(0.86, '#ffffff16');
  sheen.addColorStop(1, '#27064636');
  const stickers = count === 8 && !dial;

  for (const [index, label] of choices.entries()) {
    const bearing = angle - Math.PI / 2 + index * spacing;
    const first = bearing - spacing / 2;
    const last = bearing + spacing / 2;
    const surface = skin.wheel[index % skin.wheel.length];
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, first, last);
    context.closePath();
    context.fillStyle = surface;
    context.fill();
    context.fillStyle = sheen;
    context.fill();
    context.save();
    context.clip();
    disc(context, 0, 0, radius, null, '#ffffff65', 19);
    disc(context, 0, 0, 87, '#17063915');
    context.save();
    context.rotate(bearing);
    context.fillStyle = '#ffffff26';
    context.beginPath();
    context.moveTo(61, 0);
    context.lineTo(radius, -29);
    context.lineTo(radius, -14);
    context.closePath();
    context.fill();
    context.restore();
    context.restore();
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, first, last);
    context.closePath();
    const icon = count <= 6 ? spinChoiceIcon(label) : null;
    if (icon) {
      const artSize = count <= 3 ? 78 : 52;
      const artRadius = count <= 3 ? 144 : 151;
      const x = Math.cos(bearing) * artRadius;
      const y = Math.sin(bearing) * artRadius;
      context.save();
      context.clip();
      context.drawImage(icon, x - artSize / 2, y - artSize / 2 - 8, artSize, artSize);
      context.restore();
    }
    context.lineWidth = count > 60 ? 1 : 2.8;
    context.strokeStyle = ink;
    context.stroke();

    if (shade && winner >= 0 && index !== winner) {
      context.fillStyle = 'rgba(29,28,37,.29)';
      context.fill();
    }
    if (index === winner) {
      context.beginPath();
      context.arc(0, 0, radius - 8, first + spacing * 0.07, last - spacing * 0.07);
      context.strokeStyle = paper;
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.stroke();
      context.lineCap = 'butt';
    }

    if (dial) continue;
    const labelRadius = count < 5 ? 145 : 161;
    context.save();
    context.translate(Math.cos(bearing) * labelRadius, Math.sin(bearing) * labelRadius);
    const sticker = stickers && spinChoiceIcon(label);
    if (sticker) {
      context.drawImage(sticker, -18, -40, 36, 36);
      context.translate(0, 20);
    } else if (icon) context.translate(0, count <= 3 ? 43 : 37);
    const width = sticker ? 92 : icon ? (count < 5 ? 174 : 106) : count < 5 ? 158 : 126;
    const { size, lines } = fitLabel(context, label, width, sticker ? 18 : icon ? 21 : count < 5 ? 31 : 23);
    if (sticker || icon) {
      const w = sticker ? 98 : Math.max(...lines.map((text) => context.measureText(text).width)) + 18;
      const h = sticker ? 41 : size * lines.length + 10;
      context.beginPath();
      context.roundRect(-w / 2, -h / 2, w, h, 7);
      context.fillStyle = paper;
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = ink;
      context.stroke();
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = ink;
    lines.forEach((line, i) => context.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.05));
    context.restore();
  }
}

/**
 * @param {Context} context @param {string[]} labels @param {number} [angle]
 * @param {{winner?:number, bend?:number, shade?:boolean, moving?:boolean}} [options]
 */
export function paintSpinWheel(context, labels, angle = 0, { winner = -1, bend = 0, shade = true, moving = false } = {}) {
  if (!context) return;
  const choices = labels.length > 1 ? labels : ['Add choices', 'Make a wheel'];
  const count = choices.length;
  const pegs = teeth(count);
  const scale = context.canvas.width / 560;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.save();
  context.scale(scale, scale);
  context.translate(280, 280);

  disc(context, 0, 9, 254, '#100827');
  disc(context, 0, 0, 253, '#653de0', ink, 5);
  disc(context, 0, 0, 249, ink, '#d6caff', 3);
  disc(context, 0, 0, 225, paper);
  for (let index = 0; index < pegs; index++) {
    const bearing = angle - Math.PI / 2 + (index * turn) / pegs;
    const x = Math.cos(bearing) * 236;
    const y = Math.sin(bearing) * 236;
    const light = Math.cos(bearing * 3 + angle) > -0.25;
    const size = Math.min(7, 590 / pegs);
    disc(context, x, y, size + 2, light ? '#ff993c' : '#583fa0');
    disc(context, x, y, size, light ? paper : '#ad87ff');
    if (pegs < 45) {
      context.save();
      context.rotate(bearing + Math.PI / pegs);
      context.fillStyle = '#7761b9';
      context.fillRect(234, -6, 4, 12);
      context.restore();
    }
  }

  const dial = count >= 7 && !(count === 8 && choices.every((label) => spinChoiceIcon(label)));
  const layer = moving && winner < 0 && count >= 24 && scale > 0 && scale <= 2
    ? movingSectors(context, choices, scale)
    : null;
  if (layer) {
    context.save();
    context.rotate(angle);
    context.drawImage(layer, -228, -228, 456, 456);
    context.restore();
  } else {
    releaseSectors(context);
    paintSectors(context, choices, angle, winner, shade, dial);
  }
  if (dial) paintDial(context, choices, angle, winner);

  disc(context, 0, 6, 60, ink);
  disc(context, 0, 0, 59, winner >= 0 ? '#ffdc10' : paper, ink, 5);
  disc(context, 0, 0, 48, '#be3600', ink, 4);
  disc(context, 0, -5, 44, orange);
  context.save();
  context.rotate(angle);
  context.beginPath();
  context.moveTo(10, -35);
  context.lineTo(-24, 4);
  context.lineTo(-4, 4);
  context.lineTo(-12, 30);
  context.lineTo(25, -12);
  context.lineTo(5, -12);
  context.closePath();
  context.lineJoin = 'round';
  context.strokeStyle = ink;
  context.lineWidth = 6;
  context.stroke();
  context.fillStyle = paper;
  context.fill();
  context.restore();
  paintPointer(context, bend);
  context.restore();
}
