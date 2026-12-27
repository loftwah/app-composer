import { grooves } from './spin-beats.mjs';
// Two bars. Schedule against the audio clock, never keyboard repeat or frame rate.
export function mountRecorder(root, prepare, hit, stopBeat, canPlay, flash) {
  const panels = [...root.querySelectorAll('[data-recorder]')];
  const controls = (name) => panels.map((panel) => panel.querySelector('[data-' + name + ']'));
  const meters = panels.map((panel) => [...panel.querySelectorAll('.meter i')]);
  const sessions = new Map();
  let backing = false,
    playing = false,
    session,
    audio,
    start,
    timer,
    take,
    next,
    end,
    generation = 0;
  const interval = () => 15 / session.bpm;
  const position = () => (audio.currentTime - start) / interval();
  function show() {
    for (const panel of panels) panel.hidden = !session;
    if (!session) return;
    const recorded = session.takes.length > 0;
    for (const button of controls('record')) {
      button.textContent = take ? '■ Finish' : recorded ? '● Dub' : '● Record';
      button.setAttribute('aria-pressed', String(!!take));
    }
    for (const button of controls('loop')) {
      button.disabled = !playing && !recorded;
      button.textContent = playing ? 'Pause' : 'Loop';
      button.setAttribute('aria-pressed', String(playing));
    }
    for (const button of controls('undo-take')) button.disabled = !recorded || !!take;
    for (const field of controls('tempo')) field.value = session.bpm;
    for (const field of controls('pattern')) field.value = session.pattern;
    for (const field of controls('swing')) field.value = Math.round(50 + session.swing * 50);
    for (const field of controls('swing-value'))
      field.textContent = Math.round(50 + session.swing * 50) + '%';
    for (const label of controls('loop-status'))
      label.textContent = take
        ? playing
          ? 'Recording two bars · snaps to 1/16'
          : 'Play a pad to start recording.'
        : recorded
          ? session.takes.length + (session.takes.length === 1 ? ' layer' : ' layers') + ' · Dub adds a layer'
          : '2 bars · 1/16 notes · Shift for soft hits';
    for (const meter of meters)
      meter.forEach((el, n) => {
        el.toggleAttribute(
          'data-hit',
          [...session.takes, take].some((layer) => layer?.has(n)),
        );
        el.toggleAttribute(
          'data-preset-hit',
          backing && grooves[session.pattern].hits.some((row) => row.includes(n)),
        );
        if (!timer) el.removeAttribute('data-now');
      });
  }
  function finish() {
    if (take?.size) session.takes.push(take);
    take = undefined;
    show();
  }
  function stop() {
    playing = backing = false;
    generation++;
    clearInterval(timer);
    timer = undefined;
    finish();
  }
  function tick() {
    const pos = position();
    if (playing && take && pos >= end) finish();
    next = Math.max(next, Math.floor(pos));
    while (playing && next + (next % 2) * session.swing <= pos + 0.065 / interval()) {
      const n = next % 32;
      for (const layer of [...session.takes, take]) {
        for (const [index, level] of layer?.get(n) ?? []) {
          // Live notes already sounded on this pass.
          if (layer !== take || next >= end)
            hit(index, level, start + (next + (next % 2) * session.swing) * interval());
        }
      }
      next++;
    }
    const step = Math.floor(pos);
    const n = (step % 2 && pos - step < session.swing ? step - 1 : step) % 32;
    if (backing && !meters[0][n]?.hasAttribute('data-now')) {
      grooves[session.pattern].hits.forEach((steps, i) => {
        if (steps.includes(n)) flash(i);
      });
    }
    for (const meter of meters) {
      const el = meter[n];
      if (el && !el.hasAttribute('data-now')) {
        meter.find((cell) => cell.hasAttribute('data-now'))?.removeAttribute('data-now');
        el.setAttribute('data-now', '');
      }
    }
  }
  function run(context, origin = context.currentTime) {
    audio = context;
    start = origin;
    next = 0;
    timer = setInterval(tick, 18);
    tick();
    show();
  }
  async function resume() {
    const ticket = ++generation;
    try {
      const context = await prepare();
      if (ticket !== generation) return;
      playing = true;
      if (!timer) run(context);
      else {
        next = Math.ceil(position());
        if (take) end = Math.round(position()) + 32;
        show();
      }
    } catch {
      if (ticket === generation) stop();
    }
  }
  for (const button of controls('record'))
    button.onclick = () => {
      if (take) return finish();
      if (!canPlay()) return;
      take = new Map();
      end = playing ? Math.round(position()) + 32 : 32;
      show();
      if (!playing && session.takes.length) resume();
    };
  for (const button of controls('loop'))
    button.onclick = () => {
      if (playing) {
        stopBeat();
        stop();
      } else if (canPlay()) resume();
    };
  for (const button of controls('undo-take'))
    button.onclick = () => {
      session.takes.pop();
      if (!session.takes.length) {
        playing = false;
        if (!backing) stop();
      } else show();
    };
  return {
    position,
    detach() {
      backing = false;
      if (!playing && !take) stop();
      else show();
    },
    sync(context) {
      backing = true;
      if (!timer) run(context);
      show();
    },
    select(name, groove, redraw, pattern = name) {
      stop();
      if (groove && !sessions.has(name))
        sessions.set(name, {
          bpm: groove.bpm,
          swing: groove.swing,
          pattern,
          takes: [],
        });
      session = sessions.get(name);
      if (!session) return show();
      function apply() {
        groove.bpm = session.bpm;
        groove.swing = session.swing;
        groove.hits = grooves[session.pattern].hits;
        show();
        redraw();
      }
      for (const field of controls('tempo'))
        field.onchange = () => {
          const phase = timer && position();
          session.bpm = Math.max(60, Math.min(200, Math.round(Number(field.value) || session.bpm)));
          if (timer) start = audio.currentTime - phase * interval();
          apply();
          field.blur();
        };
      for (const field of controls('swing')) {
        field.oninput = () => {
          session.swing = (Number(field.value) - 50) / 50;
          apply();
        };
      }
      for (const field of controls('pattern'))
        field.onchange = () => {
          session.pattern = field.value;
          apply();
          field.blur();
        };
      apply();
    },
    note(context, index, level) {
      if (!take) return;
      if (!playing) {
        playing = true;
        if (!timer) run(context);
        next = Math.ceil(position());
        end = Math.round(position()) + 32;
      }
      const pos = position();
      const pair = Math.floor(pos / 2) * 2;
      const offset = pos - pair - session.swing / 2;
      const n = (pair + Math.round(offset)) % 32;
      if (!take.has(n)) take.set(n, new Map());
      take.get(n).set(index, level);
      show();
    },
    stop,
  };
}
