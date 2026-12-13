// Timing affects the arcade score only. The actual draw still happens on the server.
export const period = [540, 440, 350];
export function sparkPosition(column, elapsed, reduce) {
  const advance = elapsed / (reduce ? 750 : period[column]);
  return (column + 1 + (reduce ? Math.floor(advance) : advance)) % 4;
}
export function sparkStop(position) {
  const symbol = Math.round(position) % 4;
  const points = symbol === 0 ? 100 : symbol === 2 ? 0 : 25;
  return { symbol, points };
}
export function sparkRound({ draw, reduce, sound, status }) {
  let displayed = [],
    frame,
    started = 0,
    stops = [],
    score = 0,
    best = 0;
  try {
    best = Number(localStorage.getItem('spin-spark-best')) || 0;
  } catch {}
  function reset() {
    cancelAnimationFrame(frame);
    started = score = 0;
    stops = [];
  }
  function paint(now) {
    const row = [0, 1, 2].map((i) =>
      i < stops.length ? stops[i] : sparkPosition(i, now - started, reduce.matches),
    );
    displayed = row;
    draw({ row, locked: stops.length, score, best });
    if (stops.length < 3) frame = requestAnimationFrame(paint);
  }
  function tap() {
    const now = performance.now();
    if (!started) {
      started = now;
      status('Triple spark · 100 per bolt', 'Stop each reel on a bolt');
      paint(now);
      return;
    }
    const i = stops.length;
    if (i < 3) {
      const { symbol, points } = sparkStop(displayed[i]);
      score += points;
      stops.push(symbol);
      sound(i, points);
      cancelAnimationFrame(frame);
      paint(now);
      if (stops.length < 3)
        status(
          score + ' / 300 · Reel ' + (i + 2),
          points === 100 ? 'Bolt! +100' : points ? 'So close! +25' : 'Aim for the bolt',
        );
      else {
        best = Math.max(score, best);
        try {
          localStorage.setItem('spin-spark-best', String(best));
        } catch {}
        status('Triple spark · Best ' + best, score === 300 ? 'Perfect! 300 / 300' : score + ' / 300');
      }
    }
    if (stops.length === 3) return { score, row: stops.slice() };
  }
  return {
    reset,
    tap,
    get locked() {
      return stops.length;
    },
    get active() {
      return Boolean(started);
    },
    get best() {
      return best;
    },
  };
}
