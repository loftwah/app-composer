import { spinSectorColours, turn } from './spin-wheel.mjs';

const palette = [...spinSectorColours, '#fff', '#28fff8'];
function star(ctx, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * turn / 10;
    const r = i % 2 ? radius * .42 : radius;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function streaks(ctx, elapsed, width, height) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const t = elapsed - i * .16;
    if (t <= 0 || t >= 1.1) continue;
    ctx.save();
    ctx.translate(width * (i % 2 ? .8 : .2), height * [.22, .68, .41][i % 3]);
    ctx.strokeStyle = palette[i];
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.globalAlpha = (1 - t / 1.1) ** 1.5;
    ctx.translate(0, t * t * 115);
    for (let k = 0; k < 38; k++) {
      ctx.rotate(turn / 38);
      const r = Math.min(width, height) * (.14 + (k % 4) * .038) * (1 - Math.exp(-4 * t));
      ctx.beginPath();
      ctx.moveTo(r * (.45 + t * .45), 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function spinShow(canvas, sky, reduced) {
  const ctx = canvas.getContext('2d');
  const backdrop = sky.getContext('2d');
  const size = canvas.width;
  let frame;
  function clear() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, size, size);
    backdrop.clearRect(0, 0, sky.width, sky.height);
  }
  function charge(delta) {
    clear();
    if (reduced.matches) return;
    const amount = Math.min(1, Math.abs(delta) / Math.PI);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-turn / 4);
    for (let i = 0; i < Math.ceil(72 * amount); i++) {
      ctx.fillStyle = i < 32 ? '#40fff7' : i < 58 ? '#ffe200' : '#ff51b8';
      ctx.fillRect(size * .462, -12, 27, 24);
      ctx.rotate(Math.sign(delta) * turn / 72);
    }
    ctx.restore();
  }
  function rush(angle, progress, power) {
    ctx.clearRect(0, 0, size, size);
    if (progress >= 1 || reduced.matches) return;
    const energy = Math.min(1, (1 + power) * (1 - progress) ** .72);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(angle * .26);
    ctx.globalAlpha = energy;
    for (let i = 0; i < 64; i++) {
      ctx.rotate(turn / 64);
      ctx.fillStyle = i % 3 ? '#fff' : '#50fff4';
      const r = size * (.456 + .008 * (i % 4));
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(r + (80 + i % 7 * 28) * energy, -8);
      ctx.lineTo(r + 30, 6);
      ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      ctx.rotate(turn / 8);
      const radius = size * (.455 + .017 * (i % 2));
      ctx.lineCap = 'round';
      ctx.lineWidth = 17;
      ctx.strokeStyle = i % 2 ? '#21fff8' : '#ff39c9';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, .62 * energy);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  }
  function burst(slots = false) {
    clear();
    if (reduced.matches) return;
    const wide = sky.clientWidth > 0;
    if (wide) {
      sky.width = Math.min(1920, sky.clientWidth);
      sky.height = sky.width * sky.clientHeight / sky.clientWidth;
    }
    const pieces = Array.from({ length: 156 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: side * .47, y: .28 + Math.random() * .18,
        vx: -side * (.1 + Math.random() * .78), vy: -(.72 + Math.random() * 1.32),
        phase: Math.random() * turn, delay: Math.random() * .21,
        colour: palette[i % palette.length], star: i % 6 === 0,
      };
    });
    const start = performance.now();
    function draw(now) {
      const elapsed = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);
      if (wide) backdrop.clearRect(0, 0, sky.width, sky.height);
      if (elapsed > 2.2 || reduced.matches) return;
      if (wide) streaks(backdrop, elapsed, sky.width, sky.height);
      if (!slots && elapsed < .7) {
        ctx.save();
        ctx.translate(size / 2, size / 2);
        ctx.globalAlpha = 1 - elapsed / .7;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(0, 0, size * (.11 + elapsed * .95), 0, turn);
        ctx.stroke();
        ctx.restore();
      }
      for (const piece of pieces) {
        const t = elapsed - piece.delay;
        if (t < 0) continue;
        const y = piece.y + piece.vy * t + 1.22 * t * t;
        // Leave the winning line readable as confetti falls.
        if (slots && y > -.15 && y < .12 && Math.abs(piece.x + piece.vx * t + .045) < .36) continue;
        ctx.save();
        ctx.translate(size * (.5 + piece.x + piece.vx * t), size * (.5 + y));
        ctx.rotate(piece.phase + t * 8);
        ctx.fillStyle = piece.colour;
        if (piece.star) star(ctx, 19);
        else {
          ctx.scale(Math.cos(piece.phase + t * 13), 1);
          ctx.fillRect(-7, -15, 14, 30);
        }
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }
  return { clear, rush, burst, charge };
}
