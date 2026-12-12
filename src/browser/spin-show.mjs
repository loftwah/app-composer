import { spinSectorColours, turn } from './spin-wheel.mjs';

export function spinShow(canvas, reduced) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  let frame;
  function clear() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, size, size);
  }
  function rush(angle, intensity) {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(angle * .35);
    ctx.globalAlpha = Math.min(1, intensity);
    for (let i = 0; i < 48; i++) {
      ctx.rotate(turn / 48);
      ctx.strokeStyle = i % 3 ? '#fff' : '#2cfff5';
      ctx.lineWidth = i % 3 ? 4 : 11;
      ctx.beginPath();
      ctx.arc(0, 0, size * (.456 + .012 * (i % 5)), 0, intensity * .095);
      ctx.stroke();
    }
    ctx.restore();
  }
  function burst() {
    clear();
    if (reduced.matches) return;
    const pieces = Array.from({ length: 155 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: side * .47, y: .28 + Math.random() * .18,
        vx: -side * (.1 + Math.random() * .78), vy: -(.72 + Math.random() * 1.32),
        phase: Math.random() * turn, delay: Math.random() * .21,
        colour: [...spinSectorColours, '#fff'][i % 7],
      };
    });
    const start = performance.now();
    function draw(now) {
      const elapsed = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);
      if (elapsed > 2 || reduced.matches) return;
      for (const piece of pieces) {
        const t = elapsed - piece.delay;
        if (t < 0) continue;
        const y = piece.y + piece.vy * t + 1.22 * t * t;
        ctx.save();
        ctx.translate(size * (.5 + piece.x + piece.vx * t), size * (.5 + y));
        ctx.rotate(piece.phase + t * 8);
        ctx.scale(Math.cos(piece.phase + t * 13), 1);
        ctx.fillStyle = piece.colour;
        ctx.fillRect(-7, -15, 14, 30);
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }
  return { clear, rush, burst };
}
