// Grid edits operate on the current pattern. The clipboard contains hit values,
// never references into the undo stack. A bar is always sixteen sixteenths.
const range = (n) => Array.from({ length: n }, (_, i) => i);
const keyOf = ({ step, pad }) => step * 16 + pad;

export function placeHits(track, selected, delta, move) {
  const remaining = new Map(track.hits.map((h) => [keyOf(h), h]));
  for (const h of selected) {
    if (h.step + delta < 0 || h.step + delta >= track.length) return false;
    if (move) remaining.delete(keyOf(h));
  }
  for (const h of selected) {
    const next = { ...h, step: h.step + delta };
    if (remaining.has(keyOf(next))) return false;
    remaining.set(keyOf(next), next);
  }
  return [...remaining.values()];
}

function drumGrid(
  page,
  { root, read, audio, brush, snapshot, clearEdit, changed, msg },
) {
  page.innerHTML = `
  <div class="sp-row">
    <button data-do="backToPads" aria-label="Back to pads">Pads</button>
    <b id="sp-grid-pattern"></b><button data-turn="-1" aria-label="Previous bar">‹ Bar</button><button data-turn="1" aria-label="Next bar">Bar ›</button>
    <button data-mark aria-pressed="false">Select hits</button>
  </div>
  <div class="sp-row">
    <button data-op="copy">Copy</button><button data-op="paste">Paste</button>
    <button data-op="left" aria-label="Move earlier">←</button><button data-op="right" aria-label="Move later">→</button>
    <button data-op="clear">Clear</button><button data-op="none">Deselect</button>
  </div>
  <div class="sp-matrix-scroll" tabindex="-1"><div class="sp-matrix" id="sp-matrix" role="group" aria-label="Drum grid. Use arrows to move and Space to toggle a hit.">
    <b>Pad</b>${range(16)
      .map((i) => "<b>" + (i + 1) + "</b>")
      .join("")}
    ${range(16)
      .map(
        (p) =>
          "<span></span>" +
          range(16)
            .map(
              (i) =>
                '<button data-cell="' +
                (16 * p + i) +
                '" tabindex="-1"></button>',
            )
            .join(""),
      )
      .join("")}
  </div></div>
  <p>Tap to write with the Steps settings. Shift-click or use Select hits to mark notes. Paste keeps their positions in the new bar. Move by one step with the arrow buttons.</p>`;
  const find = (s) => page.querySelector(s);
  const cells = [...page.querySelectorAll("[data-cell]")];
  const heads = [...page.querySelectorAll(".sp-matrix b")].slice(1);
  const names = [...page.querySelectorAll(".sp-matrix span")];
  const mark = find("[data-mark]");
  const selection = new Set();
  let current,
    bar = 0,
    clipboard = [],
    focus = 0,
    cursor;
  cells[0].tabIndex = 0;
  const track = () => read().patterns[read().pattern];
  function draw() {
    if (page.hidden) return;
    const t = track();
    if (current !== t) {
      selection.clear();
      current = t;
      bar = 0;
    }
    bar = Math.min(bar, t.length / 16 - 1);
    find("#sp-grid-pattern").textContent =
      "ABCD"[read().pattern] + " · " + (bar + 1) + "/" + t.length / 16;
    const notes = new Map(t.hits.map((h) => [keyOf(h), h]));
    for (const k of selection) if (!notes.has(k)) selection.delete(k);
    for (const b of page.querySelectorAll("[data-op]"))
      b.disabled =
        b.dataset.op === "paste" ? !clipboard.length : !selection.size;
    for (const b of page.querySelectorAll("[data-turn]"))
      b.disabled = t.length === 16;
    for (const [pad, row] of names.entries()) {
      const { name, color } = read().pads[pad];
      if (row.textContent !== name) {
        row.textContent = name;
        row.title = name;
      }
      for (let i = 0; i < 16; i++) {
        const cell = cells[16 * pad + i],
          k = (16 * bar + i) * 16 + pad,
          note = notes.get(k);
        const signature = [color, name, note?.velocity, selection.has(k)].join(
          "/",
        );
        if (cell.spNote === signature) continue;
        cell.spNote = signature;
        cell.style.setProperty("--rubber", color);
        cell.style.setProperty("--vel", (note?.velocity || 0) * 100 + "%");
        cell.classList.toggle("marked", selection.has(k));
        cell.setAttribute("aria-pressed", String(!!note));
        const label =
          name +
          " · " +
          (i + 1) +
          (note ? " · " + Math.round(note.velocity * 100) + "%" : "") +
          (selection.has(k) ? " · selected" : "");
        cell.setAttribute("aria-label", label);
        cell.title = label;
      }
    }
  }
  function apply(hits) {
    if (!hits)
      return msg("No room. Check the pattern edges and occupied steps.");
    snapshot();
    clearEdit();
    track().hits = hits;
    changed();
  }
  function aim(index) {
    cells[focus].tabIndex = -1;
    focus = index;
    cells[focus].tabIndex = 0;
  }
  page.onkeydown = (e) => {
    const i = Number(e.target.dataset.cell);
    if (!Number.isInteger(i)) return;
    const shift = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -16, ArrowDown: 16 }[
      e.key
    ];
    if (!shift) return;
    e.preventDefault();
    if (
      !cells[i + shift] ||
      (Math.abs(shift) === 1 && i >> 4 !== (i + shift) >> 4)
    )
      return;
    aim(i + shift);
    cells[focus].focus();
  };
  page.onclick = (e) => {
    const { turn, cell, op } = e.target.dataset;
    const t = track();
    if (turn) bar = (bar + Number(turn) + t.length / 16) % (t.length / 16);
    else if (e.target === mark)
      mark.setAttribute(
        "aria-pressed",
        String(mark.getAttribute("aria-pressed") !== "true"),
      );
    else if (cell !== undefined) {
      aim(+cell);
      const step = bar * 16 + (cell % 16),
        pad = cell >> 4,
        k = step * 16 + pad;
      const note = t.hits.find((h) => keyOf(h) === k);
      if (e.shiftKey || mark.getAttribute("aria-pressed") === "true") {
        if (note && !selection.delete(k)) selection.add(k);
      } else {
        if (!note && !audio.playing) audio.hit(pad, brush.velocity);
        return apply(
          note
            ? t.hits.filter((h) => h !== note)
            : [...t.hits, { step, pad, ...brush }],
        );
      }
    } else if (op) {
      const selected = t.hits.filter((h) => selection.has(keyOf(h)));
      if (op === "none") selection.clear();
      if (op === "copy") {
        const origin =
          Math.floor(Math.min(...selected.map((h) => h.step)) / 16) * 16;
        clipboard = selected.map((h) => ({ ...h, step: h.step - origin }));
        msg(
          "Copied " +
            clipboard.length +
            (clipboard.length === 1 ? " hit." : " hits.") +
            " Choose a bar and paste.",
        );
      }
      if (op === "clear")
        return apply(t.hits.filter((h) => !selection.has(keyOf(h))));
      if (["paste", "left", "right"].includes(op)) {
        const source = op === "paste" ? clipboard : selected;
        const offset = op === "paste" ? bar * 16 : op === "left" ? -1 : 1;
        const hits = placeHits(t, source, offset, op !== "paste");
        if (hits) {
          selection.clear();
          for (const h of source) selection.add(keyOf(h) + offset * 16);
          bar = Math.floor((source[0].step + offset) / 16);
        }
        return apply(hits);
      }
    } else return;
    draw();
  };
  return {
    draw,
    tick(step) {
      if (page.hidden || document.hidden || !root.open) return;
      if (track() !== current) draw();
      cursor?.classList.remove("now");
      cursor = heads[step - bar * 16];
      cursor?.classList.add("now");
    },
  };
}

// Each row is one pad's sixteenths. Lowercase g marks a ghost note.
const lessons = [
  [
    "First backbeat",
    "Play kick on 1 and 3. Answer with snare on 2 and 4.",
    "x.......x.......",
    "....x.......x...",
  ],
  [
    "Offbeat hats",
    "Count one AND two AND. Play hats on the ANDs.",
    "x.......x.......",
    "....x.......x...",
    "..x...x...x...x.",
  ],
  [
    "Two hands",
    "Keep the hats even while you alternate kick and snare.",
    "x.......x.......",
    "....x.......x...",
    "x.x.x.x.x.x.x.x.",
  ],
  [
    "Push the kick",
    "Squeeze a kick in just before the third beat.",
    "x......x..x.....",
    "....x.......x...",
    "x.x.x.x.x.x.x.x.",
  ],
  [
    "Ghost train",
    "Play the small dots softly. Hold Shift or use a velocity pad.",
    "x.....x...x.....",
    "....x..g....x.g.",
    "x.x.x...x.x.x...",
  ],
  [
    "Break it up",
    "Leave gaps in the hats. Watch for the late double kick.",
    "x.....x..xx....x",
    "....x..g....x.g.",
    "x.xxx...x..xx...",
  ],
];

export function scoreRound(notes, extras) {
  const played = notes.filter((n) => n.delta !== undefined);
  const points = played.reduce(
    (sum, n) =>
      sum +
      Math.max(0, 1 - Math.max(0, Math.abs(n.delta) - 30) / 70) *
        (n.ghost && n.velocity > 0.6 ? 0.5 : 1),
    0,
  );
  return {
    score: Math.round((100 * points) / Math.max(1, notes.length + extras)),
    missed: notes.length - played.length,
    error: played.length
      ? Math.round(
          played.reduce((sum, n) => sum + Math.abs(n.delta), 0) / played.length,
        )
      : null,
  };
}

function practice(page, { read, root, audio, changed, msg, halt }) {
  page.innerHTML = `
    <div class="sp-row"><label>Exercise<select id="sp-lesson">${lessons.map(([name], i) => '<option value="' + i + '">' + (i + 1) + " · " + name + "</option>").join("")}</select></label>
    <button id="sp-train" aria-pressed="false">Start practice</button></div>
    <p id="sp-task"></p>
    <div class="sp-drill"></div>
    <div class="sp-feedback">
      <b id="sp-phase">Listen for a bar, then play three.</b>
      <span class="sp-deviation">Early <meter aria-label="Timing error in milliseconds" min="-100" max="100" value="0"></meter> Late</span>
      <span id="sp-last-hit">Aim for the centre.</span>
      <output id="sp-result"></output>
    </div>
    <p id="sp-best"></p>
    <p>Practice takes over the drum loop and adds a click. Your backing keeps playing. Use [ and ] to change tempo. Timing uses the browser clock and includes any delay you hear.</p>
    <p>If two keys won’t sound together, open Keys and try Split or Home. Some keyboards miss particular combinations.</p>`;
  const find = (s) => page.querySelector(s);
  const lesson = find("select"),
    run = find("button"),
    drill = find(".sp-drill"),
    phase = find("#sp-phase"),
    result = find("output");
  const pads = range(3).map((i) =>
    root.querySelector('[data-hit="' + i + '"]'),
  );
  let lines = [],
    signature,
    origin,
    owns = false,
    notes = [],
    extras = 0,
    streak = 0,
    tempo,
    active = -1,
    acceptFrom = Infinity;
  const key = () =>
    "sp16.practice." + lesson.value + "." + Math.round(read().bpm);
  function best(score) {
    let record = 0,
      bestRun = 0;
    try {
      const stored = JSON.parse(localStorage.getItem(key()) || "{}");
      record = Number(stored.score) || 0;
      bestRun = Number(stored.streak) || 0;
      if (score !== undefined) {
        record = Math.max(record, score);
        bestRun = Math.max(bestRun, streak);
        localStorage.setItem(
          key(),
          JSON.stringify({ score: record, streak: bestRun }),
        );
      }
    } catch {}
    find("#sp-best").textContent =
      "Best at " +
      Math.round(read().bpm) +
      " BPM · " +
      record +
      "% · " +
      bestRun +
      " in a row at 90%+";
  }
  function draw() {
    if (page.hidden) return;
    const { keys, bpm } = read();
    const next = [keys, bpm, lesson.value].join("-");
    if (signature === next) return;
    signature = next;
    const [, task, ...parts] = lessons[+lesson.value];
    lines = parts;
    find("#sp-task").textContent = task;
    drill.replaceChildren();
    for (const [i, row] of ["1   2   3   4   ", ...lines].entries()) {
      const label = document.createElement("b");
      label.textContent = keys[i - 1] || "";
      drill.append(label);
      for (const char of row) {
        const dot = document.createElement("span");
        dot.textContent =
          char === "x" ? "●" : char === "g" ? "•" : char === "." ? "" : char;
        dot.className = char;
        drill.append(dot);
      }
    }
    best();
  }
  const pending = new Set();
  function cue(fn) {
    const timer = setTimeout(
      () => {
        pending.delete(timer);
        if (audio.practising) fn();
      },
      Math.max(0, (audio.next - audio.ctx.currentTime) * 1000),
    );
    pending.add(timer);
  }
  function light(column) {
    for (const [i, pad] of pads.entries())
      pad.classList.toggle(
        "guide",
        column >= 0 && /[xg]/.test(lines[i]?.[column] || ""),
      );
    for (let row = 0; row <= lines.length; row++) {
      if (active >= 0)
        drill.children[row * 17 + active + 1]?.classList.remove("now");
      if (column >= 0)
        drill.children[row * 17 + column + 1]?.classList.add("now");
    }
    active = column;
  }
  function stop(transportEnding = false) {
    if (!audio.practising) return;
    audio.practising = false;
    for (const timer of pending) clearTimeout(timer);
    pending.clear();
    light(-1);
    run.textContent = "Start practice";
    run.setAttribute("aria-pressed", "false");
    lesson.disabled = false;
    phase.textContent = "Practice paused";
    if (
      !transportEnding &&
      owns &&
      !root.querySelector(
        '[data-do="record"][aria-pressed=true],[data-do="overdub"][aria-pressed=true]',
      )
    ) {
      halt();
      changed();
    }
    owns = false;
  }
  lesson.onchange = () => {
    result.textContent = "";
    draw();
  };
  run.onclick = () => {
    if (audio.practising) return stop();
    if (root.querySelector('[data-do="levels"][aria-pressed=true]'))
      return msg("Switch off 16 Levels to practise on separate pads.");
    audio.practising = true;
    owns = !audio.playing;
    origin = owns ? 0 : Math.ceil(Math.max(0, audio.absolute) / 16) * 16;
    lesson.disabled = true;
    phase.textContent = "Starting on the next bar";
    result.textContent = "";
    find("meter").value = 0;
    find("#sp-last-hit").textContent = "Aim for the centre.";
    run.textContent = "End practice";
    run.setAttribute("aria-pressed", "true");
    streak = 0;
    notes = [];
    extras = 0;
    acceptFrom = Infinity;
    if (owns) audio.play();
    changed();
    if (audio.practising && innerWidth <= 820)
      root.querySelector("#sp-pads").scrollIntoView({ block: "start" });
  };
  function finish() {
    if (!notes.length) return;
    const { score, missed, error } = scoreRound(notes, extras);
    streak = score >= 90 ? streak + 1 : 0;
    result.textContent =
      score +
      "% · " +
      missed +
      " missed · " +
      extras +
      " extra" +
      (error === null ? "" : " · " + error + " ms average error") +
      (streak ? " · Try +5 BPM" : "");
    if (tempo === read().bpm) best(score);
    else streak = 0;
    notes = [];
    extras = 0;
    acceptFrom = Infinity;
  }
  return {
    draw,
    stop,
    tick(absolute) {
      if (!audio.practising || absolute < origin) return;
      const pos = (absolute - origin) % 64,
        col = pos % 16,
        time = audio.next;
      if (!read().metro && col % 4 === 0) audio.mixer.click(time, col === 0);
      if (pos === 0) cue(finish);
      if (pos === 16) {
        tempo = read().bpm;
        acceptFrom = time - 0.095;
      }
      if (pos >= 16 && read().bpm !== tempo) tempo = null;
      lines.forEach((row, pad) => {
        const ghost = row[col] === "g";
        if (!ghost && row[col] !== "x") return;
        if (pos < 16)
          audio.hit(
            pad,
            ghost ? 0.35 : 0.8,
            Math.max(0, time - audio.ctx.currentTime),
          );
        else notes.push({ time, pad, ghost });
      });
      cue(() => {
        if (document.hidden) return;
        if (!col)
          phase.textContent =
            pos === 0
              ? "Listen · one bar"
              : "Your turn · " + pos / 16 + " of 3";
        light(col);
      });
    },
    hit(pad, velocity, delay) {
      if (!audio.practising) return;
      const time = audio.ctx.currentTime + delay;
      if (time < acceptFrom) return;
      let nearest;
      for (const note of notes)
        if (
          note.pad === pad &&
          note.delta === undefined &&
          Math.abs(note.time - time) < 0.095 &&
          (!nearest ||
            Math.abs(note.time - time) < Math.abs(nearest.time - time))
        )
          nearest = note;
      if (!nearest) {
        extras++;
        find("#sp-last-hit").textContent = "Extra hit · " + read().keys[pad];
        return;
      }
      nearest.velocity = velocity;
      const ms = (nearest.delta = Math.round((time - nearest.time) * 1000));
      find("meter").value = ms;
      find("#sp-last-hit").textContent =
        read().keys[pad] +
        " · " +
        Math.abs(ms) +
        " ms " +
        (ms < 0 ? "early" : ms > 0 ? "late" : "on time") +
        (nearest.ghost && velocity > 0.6 ? " · softer" : "");
    },
  };
}

export function mountPlay(api) {
  const { root } = api;
  function append(id, title) {
    const button = document.createElement("button");
    button.dataset.view = id;
    button.textContent = title;
    root.querySelector('[data-view="library"]').before(button);
    const page = document.createElement("div");
    page.className = "sp-page";
    page.dataset.page = id;
    page.hidden = true;
    root.querySelector('[data-page="pads"]').after(page);
    return page;
  }
  const matrix = append("grid", "Grid");
  let grid;
  const coach = practice(append("practice", "Practice"), api);
  const draw = () => {
    grid?.draw();
    coach.draw();
  };
  return {
    view(v) {
      if (v === "grid") grid ??= drumGrid(matrix, api);
      if (v !== "practice") coach.stop();
      draw();
    },
    stop(transportEnding) {
      coach.stop(transportEnding);
      grid?.tick(-1);
    },
    draw,
    tick(step, absolute) {
      grid?.tick(step);
      coach.tick(absolute);
    },
    hit: coach.hit,
  };
}
