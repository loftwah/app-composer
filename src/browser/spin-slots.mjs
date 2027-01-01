import { skin } from './spin-skins.mjs';
import { emblems } from '../lib/spin-match.mjs';
import { isSpinBrand, spinChoiceIcon } from './spin-art.mjs';
import { reelPosition, reelStops, wrapReel } from '../lib/spin-display.mjs';

/**
 * @typedef {CanvasRenderingContext2D} Context
 * @typedef {string | CanvasGradient} Paint
 * @typedef {ReturnType<typeof import('../lib/spin-match.mjs').initialMatch>} Match
 * @typedef {{progress:number, pull?:number, boost?:number, outgoing?:number[]}} Motion
 * @typedef {{winner?:number, pull?:number, tie?:boolean, previous?:Match, spark?:{row:number[], score:number, locked:number}} &
 *   ({game:Match, motion?:Motion} | {game?:undefined, motion?:Motion & {from:number, target:number}})} SlotOptions
 */
const ink = '#100927';
const ice = '#59fff2';
const gold = ['#fffcbb', '#ffce48', '#ff8716', '#fff47b', '#b4430b'];
const chrome = ['#fbfeff', '#99c7ff', '#fff', '#68548b', '#2b2152', '#d6e3ff', '#fff'];
const lacquer = ['#ff8c78', '#fa315b', '#c10a47', '#630d3e', '#310f37'];
const symbolColours = ['#ffbd28', '#64e8e1', '#ff86b8', '#bda6ff', '#9de25e', '#ff9651'];

/** @param {Context} ctx @param {number} y @param {number} height @param {string[]} colours */
function gradient(ctx, y, height, colours) {
  const g = ctx.createLinearGradient(0, y, 0, y + height);
  colours.forEach((colour, i) => g.addColorStop(i / (colours.length - 1), colour));
  return g;
}
/** @param {Context} ctx @param {Paint} colour @param {string} [edge] @param {number} [width] */
function fill(ctx, colour, edge, width = 1) {
  ctx.fillStyle = colour;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
/**
 * @param {Context} ctx @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number} r @param {string | string[]} colour @param {string} [edge]
 */
function box(ctx, x, y, w, h, r, colour, edge, width = 3) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  fill(ctx, Array.isArray(colour) ? gradient(ctx, y, h, colour) : colour, edge, width);
}
/**
 * @param {Context} ctx @param {number} x @param {number} y @param {number} r @param {Paint} colour
 * @param {string} [edge]
 */
function disc(ctx, x, y, r, colour, edge, width = 2) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  fill(ctx, colour, edge, width);
}
/** @param {Context} ctx @param {string} d @param {Paint} colour @param {string} [edge] */
function path(ctx, d, colour, edge, width = 3) {
  const p = new Path2D(d);
  ctx.fillStyle = colour;
  ctx.fill(p);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
}
/** @param {Context} ctx @param {number} x @param {number} y @param {number} r @param {Paint} colour */
function star(ctx, x, y, r, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 10, r / 10);
  path(ctx, 'M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13', colour);
  ctx.restore();
}
/** @param {Context} ctx @param {number} x @param {number} y @param {number} r */
function light(ctx, x, y, r, on = true) {
  disc(ctx, x, y, r + 2, '#501133');
  disc(ctx, x, y, r, on ? '#ffb423' : '#b74b45');
  disc(ctx, x, y - 1, r * 0.7, on ? '#ffffc5' : '#f77f63');
}
/**
 * @param {Context} ctx @param {string} label @param {number} x @param {number} y @param {number} size
 * @param {number} width @param {Paint} colour
 */
function type(ctx, label, x, y, size, width, colour, weight = 800) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = weight + ' ' + size + 'px Space, system-ui, sans-serif';
  ctx.fillStyle = colour;
  ctx.fillText(label, x, y, width);
}

/** @param {Context} ctx */
function cabinet(ctx) {
  ctx.lineJoin = 'round';
  box(ctx, 44, 489, 422, 48, 20, ink, ink, 6);
  box(ctx, 35, 468, 440, 60, 16, chrome, ink, 6);
  box(ctx, 26, 117, 458, 395, 45, skin.body ?? lacquer, ink, 9);
  box(ctx, 33, 123, 444, 373, 39, '#52103c', '#ffb37a', 3);
  box(ctx, 39, 130, 432, 358, 33, skin.body ?? ['#fb3e65', '#961652', '#4b0d46'], ink, 5);
  box(ctx, 46, 140, 418, 257, 29, chrome, ink, 6);
  box(ctx, 57, 151, 396, 234, 19, ink, '#fff', 3);
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) {
      ctx.translate(510, 0);
      ctx.scale(-1, 1);
    }
    for (let i = 0; i < 3; i++) {
      const y = 69 + 21 * i;
      path(
        ctx,
        `M${19 + i * 11} ${y} L139 ${y + 16} L141 ${y + 48} L${39 + i * 11} ${y + 20}Z`,
        gradient(ctx, y, 32, gold),
        ink,
        5,
      );
    }
    path(ctx, 'M43 389 L85 407 L166 412 L176 467 L76 465 L43 455Z', ink, '#f86789', 3);
    for (let i = 0; i < 4; i++)
      box(ctx, 61 + i * 6, 414 + 11 * i, 95 - i * 6, 5, 2, i % 2 ? '#b03379' : '#ff627a');
    for (let i = 0; i < 8; i++) light(ctx, 37, 171 + i * 27, 4);
    ctx.restore();
  }
  path(
    ctx,
    'M79 146 Q66 129 88 89 Q124 19 255 19 Q386 19 422 89 Q444 129 431 146 Z',
    gradient(ctx, 20, 136, gold),
    ink,
    8,
  );
  path(ctx, 'M94 134 Q123 32 255 32 Q387 32 416 134Z', '#3d1054', ink, 5);
  path(
    ctx,
    'M110 134 Q136 49 255 49 Q374 49 400 134Z',
    gradient(ctx, 49, 89, ['#151039', '#572182', '#b81164']),
    '#fa548a',
    3,
  );
  for (let i = 0; i <= 16; i++) {
    const a = (0.05 + (i * 0.9) / 16) * Math.PI;
    light(ctx, 255 - 156 * Math.cos(a), 140 - 101 * Math.sin(a), 5);
  }
  ctx.save();
  ctx.translate(258, 99);
  ctx.transform(1, -0.045, -0.14, 1, 0, 0);
  ctx.font = '1000 82px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [y, w, c] of /** @type {const} */ ([
    [7, 15, ink],
    [6, 10, '#ce2f2a'],
    [1, 9, ink],
    [0, 4, '#fff7bc'],
  ])) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.strokeText('SPIN', 0, y, 205);
  }
  ctx.fillStyle = gradient(ctx, -34, 64, ['#fffae6', '#fff36d', '#ffad1f', '#ff6711']);
  ctx.fillText('SPIN', 0, 0, 205);
  ctx.restore();
  star(ctx, 143, 101, 13, ice);
  star(ctx, 370, 90, 11, '#fff');
  star(ctx, 386, 53, 14, 'white');
  star(ctx, 80, 86, 10, 'white');
  box(ctx, 64, 157, 382, 224, 14, '#231039', ink, 3);
  for (const x of [190, 320]) box(ctx, x - 3, 163, 6, 211, 3, chrome);
  box(ctx, 158, 401, 194, 82, 38, chrome, ink, 6);
  box(ctx, 166, 410, 178, 64, 32, '#33102f', ink, 4);
  box(ctx, 171, 414, 168, 53, 28, ['#fff097', '#ffae12', '#ff6810', '#ff9910'], '#7e1e31', 3);
  box(ctx, 188, 418, 133, 5, 3, '#fff8c7');
  path(ctx, 'M209 429 L190 444 H201 L196 457 L218 439 H206 Z', ink);
  path(ctx, 'M306 429 L287 444 H298 L293 457 L315 439 H303 Z', ink);
  type(ctx, 'GO', 254, 442, 34, 60, ink, 1000);
  for (const x of [62, 448]) {
    disc(ctx, x, 483, 7, '#ecb8d1', ink);
    box(ctx, x - 4, 481, 8, 3, 1, ink);
  }
  box(ctx, 92, 492, 326, 9, 5, ink);
  for (let i = 0; i < 20; i++) box(ctx, 97 + i * 16, 494, 11, 4, 1, i % 2 ? '#ff875f' : '#ff4386');
  star(ctx, 50, 149, 13, 'white');
  star(ctx, 464, 393, 14, '#fff');
}

/** @type {HTMLCanvasElement | undefined} */
let artwork;
/** @type {typeof skin | undefined} */
let paintedSkin;
function cabinetImage() {
  if (!artwork || paintedSkin !== skin) {
    paintedSkin = skin;
    artwork = document.createElement('canvas');
    artwork.width = artwork.height = 1120;
    const c = artwork.getContext('2d');
    if (!c) throw Error('Canvas unavailable');
    c.scale(2, 2);
    cabinet(c);
  }
  return artwork;
}

/** @param {Context} c @param {number} pull */
function lever(c, pull) {
  box(c, 471, 302, 52, 82, 15, chrome, ink, 5);
  disc(c, 510, 341, 28, '#ffad18', ink, 5);
  disc(c, 510, 341, 20, '#381e58', ink, 4);
  const y = 179 + pull * 210;
  const x = 519 + Math.sin(pull * Math.PI) * 9;
  c.save();
  c.translate(510, 341);
  c.rotate(Math.atan2(y - 341, x - 510));
  const length = Math.hypot(x - 510, y - 341);
  box(c, -9, -10, length + 12, 20, 9, chrome, ink, 4);
  c.restore();
  const g = c.createRadialGradient(x - 10, y - 12, 1, x, y, 29);
  ['#fff', '#ff827c', '#ff234c', '#ce073f', '#690437'].forEach((colour, i) => g.addColorStop(i / 4, colour));
  disc(c, x, y, 28, g, ink, 5);
  disc(c, x - 9, y - 11, 6, '#fff');
}

/** @type {[string, string[]][]} */
const badges = [
  ['M-4 -44 L-36 7 H-8 L-19 44 37 -13 H7 L23 -44Z', ['#ffff97', '#ffbf00', '#ff4d00']],
  ['M-45 -12 L-26 -36 H26 L45 -12 0 39Z', ['#c0ffff', '#00eeff', '#234aff']],
  ['M0 40 C-82 -11 -27 -63 0 -28 C27 -63 82 -11 0 40Z', ['#ffb2ee', '#ff2288', '#ba0059']],
  ['M0 -44 L14 -15 46 -10 22 12 28 43 0 28 -28 43 -22 12 -46 -10 -14 -15Z', ['#edff97', '#a4ff28', '#16ac48']],
];
/** @param {Context} c @param {number} index */
function badge(c, index) {
  const [d, colours] = badges[index];
  c.save();
  c.translate(0, 4);
  path(c, d, ink, ink, 6);
  c.translate(0, -5);
  path(c, d, gradient(c, -40, 80, colours), ink, 5);
  if (index === 1) path(c, 'M-41 -12 H41 L0 36Z', '#4d31fe66', ink, 2);
  star(c, 13, -16, 10, 'white');
  star(c, -34, -34, 9, '#ffae00');
  star(c, 34, 25, 7, '#fe36aa');
  c.restore();
}
/** @param {Context} c @param {string} label @param {number} index */
function symbol(c, label, index) {
  const icon = spinChoiceIcon(label);
  const tint = symbolColours[index % symbolColours.length];
  c.save();
  if (icon) {
    if (!isSpinBrand(label)) {
      disc(c, 0, -12, 31, tint, ink, 3);
      c.drawImage(icon, -22, -34, 44, 44);
    } else c.drawImage(icon, -31, -43, 62, 62);
  } else {
    const sides = 5 + (index % 4);
    c.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides - Math.PI / 2;
      c.lineTo(32 * Math.cos(a), -12 + 32 * Math.sin(a));
    }
    c.closePath();
    fill(c, tint, ink, 3);
    type(c, String(index + 1), 0, -12, 32, 45, ink, 1000);
  }
  const letters = Array.from(label);
  if (letters.length <= 13) type(c, label, 0, 37, 19, 107, ink);
  else {
    const gap = letters.slice(0, 15).lastIndexOf(' ');
    const split = gap >= 5 ? gap : 14;
    const rest = letters.slice(split + Number(letters[split] === ' '));
    type(c, letters.slice(0, split).join(''), 0, 30, 15, 108, ink);
    type(c, rest.slice(0, 14).join('') + (rest.length > 14 ? '…' : ''), 0, 46, 15, 108, ink);
  }
  c.restore();
}

/**
 * @param {Context} c @param {string[]} labels @param {number} column @param {number} position
 * @param {boolean} locked @param {number[]} [outgoing]
 */
function reel(c, labels, column, position, locked, outgoing) {
  const x = 125 + column * 130;
  c.save();
  c.beginPath();
  c.roundRect(x - 59, 162, 118, 214, 9);
  c.clip();
  box(c, x - 60, 162, 120, 214, 0, locked ? '#fff7c6' : '#fff');
  const nearest = Math.round(position);
  for (let n = nearest - 2; n <= nearest + 2; n++) {
    const phase = (n - position) * 0.93;
    if (Math.abs(phase) > 1.55) continue;
    const index = wrapReel(n, labels.length);
    c.save();
    c.translate(x, 269 + 141 * Math.sin(phase));
    c.scale(1, Math.cos(phase));
    box(c, -58, -62, 116, 2, 0, '#c1b8d2');
    // Keep the three visible match symbols on the strip until they roll out.
    if (outgoing && Math.abs(n - (column % labels.length)) <= 1)
      badge(c, wrapReel(outgoing[column] + n - (column % labels.length), emblems.length));
    else if (labels === emblems) badge(c, index);
    else symbol(c, labels[index], index);
    c.restore();
  }
  box(c, x - 60, 162, 120, 214, 0, [
    '#0b052bd9',
    '#30235854',
    '#ffffff00',
    '#ffffff00',
    '#ffffff00',
    '#482f6844',
    '#0b052be0',
  ]);
  box(c, x - 59, 184, 118, 12, 0, '#ffffff48');
  box(c, x - 59, 201, 118, 3, 0, '#ffffff87');
  c.restore();
  if (locked) box(c, x - 59, 209, 118, 120, 9, '#ffffff00', '#ffbc00', 4);
}

/** @param {Context} c @param {string[]} labels @param {SlotOptions} [options] */
export function paintSlots(c, labels, { winner = -1, motion, pull = 0, tie = false, game, previous, spark } = {}) {
  c.save();
  const scale = c.canvas.width / 560;
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.scale(scale, scale);
  c.lineJoin = 'round';
  c.drawImage(cabinetImage(), 0, 0, 560, 560);
  const progress = motion?.progress ?? 1;
  // A drag starts at its release point. A tap pulls down and springs back.
  const start = motion?.pull ?? 0;
  const travel = progress < 0.08
    ? start + (1 - start) * Math.sin(progress / 0.08 * Math.PI / 2)
    : Math.max(0, 1 - (progress - 0.08) / 0.18) ** 2;
  lever(c, motion && !game?.steps && !motion.outgoing ? travel : pull);
  const entries = game ? emblems : labels.length ? labels : ['?'];
  for (let i = 0; i < 3; i++) {
    if (spark) {
      reel(c, emblems, i, spark.row[i], i < spark.locked);
      if(i===spark.locked)box(c,66+i*130,206,118,126,12,'#00000000',ice,6);
      continue;
    }
    if (game) {
      const from = previous?.row[i] ?? game.row[i];
      const fixed = previous && (game.steps ? from === game.row[i] : from === previous.hold);
      let position = game.row[i];
      if (motion && !fixed) position = game.steps ? from + progress : reelPosition(i, 4, from, position, progress);
      reel(c, entries, i, position, game.row[i] === game.hold && (fixed || progress >= reelStops[i]));
      continue;
    }
    const locked = motion ? progress >= reelStops[i] : winner >= 0;
    const position = motion
      ? reelPosition(i, entries.length, motion.from, motion.target, progress, motion.boost)
      : winner >= 0
        ? winner
        : i;
    reel(c, entries, i, position, locked, locked ? undefined : motion?.outgoing);
  }
  for (const flip of [false, true]) {
    c.save();
    if (flip) {
      c.translate(510, 0);
      c.scale(-1, 1);
    }
    path(c, 'M27 249 H46 L69 269 L46 289 H27 L39 269Z', gradient(c, 249, 40, gold), ink, 4);
    c.restore();
  }
  for (let i = 0; i < 17; i++) {
    const a = (0.05 + (i * 0.9) / 16) * Math.PI;
    light(
      c,
      255 - 156 * Math.cos(a),
      140 - 101 * Math.sin(a),
      5,
      !motion || (i + Math.floor(progress * 28)) % 5 < 3,
    );
  }
  if(spark) {
    box(c,169,413,172,54,24,ink);
    type(c,spark.score+' / 300',255,441,26,148,ice,950);
    for(let i=0;i<3;i++){
      const x=125+i*130;
      const locked=i<spark.locked;
      const hit=locked && spark.row[i]===0;
      box(c,x-43,169,86,26,11,hit?'#beff27':ink);
      type(c,locked?(hit?'+100':spark.row[i]===2?'0':'+25'):i===spark.locked?'STOP':'•',x,182,17,75,hit?ink:ice);
    }
  } else if (game || motion || winner >= 0 || tie) {
    box(c, 173, 415, 164, 50, 26, ink);
    type(
      c,
      game
        ? motion
          ? '•  •  •'
          : game.row.every((v) => v === game.hold)
            ? 'MATCH!'
            : game.pulls === 2
              ? 'NUDGE'
              : 'PULL'
        : tie
          ? 'TIE'
          : motion
            ? '•  •  •'
            : 'PICKED',
      255,
      441,
      24,
      126,
      ice,
    );
  }
  c.restore();
}
