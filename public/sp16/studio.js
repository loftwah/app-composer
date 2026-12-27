import { backing } from "./backing.js";
import { jam } from "./jam.js";
import { Engine, feels } from "./audio.js";
import { kits, presets } from "./library.js";
import { mountBridge } from "./bridge.js";
import {
  makePad,
  pattern,
  fresh,
  grid,
  home,
  effects,
  validate,
  store,
  encode,
  decode,
} from "./project.js";
import { panel } from "./panel.js";
import { midi } from "./midi.js";
import { follow } from "./follower.js";
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const copy = structuredClone;
const letters = "ABCD";
const indices = (n) => Array.from({ length: n }, (_, i) => i);
const sampleIds = (p) =>
  new Set(
    [...p.pads, ...(p.bank || [])]
      .map((d) => d.id)
      .filter((id) => id.startsWith("user-")),
  );
export async function mount(host) {
  const root = document.createElement("dialog");
  root.id = "sp16";
  root.setAttribute("aria-label", "Loftwah FM SP-16");
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "/sp16/studio.css";
  document.head.append(style);
  root.innerHTML = panel;
  const dock = document.createElement("div");
  dock.id = "sp-dock";
  dock.hidden = true;
  dock.innerHTML = "<button>SP-16</button><button>Stop all</button>";
  document.body.append(root, dock);
  const q = (s) => root.querySelector(s),
    all = (s) => [...root.querySelectorAll(s)],
    el = (s) => q("#sp-" + s),
    button = (s) => q('[data-do="' + s + '"]');
  let noteTimer;
  const msg = (t) => {
    el("msg").textContent = t?.message || String(t);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (el("msg").textContent = ""), 12000);
  };
  const guard =
    (fn) =>
    (...args) => {
      try {
        Promise.resolve(fn(...args)).catch(msg);
      } catch (e) {
        msg(e);
      }
    };
  function options(k, items, values = indices(items.length)) {
    const node = el(k);
    const signature = JSON.stringify([items, values]);
    if (node.spOptions === signature) return;
    node.replaceChildren(...items.map((t, i) => new Option(t, values[i])));
    node.spOptions = signature;
  }
  const choice = (k, list) => options(k, list, list);
  const val = (k) => el(k).value;
  const set = (k, v) => (el(k).value = String(v));
  function pressed(node, value) {
    const next = String(!!value);
    if (node.getAttribute("aria-pressed") !== next)
      node.setAttribute("aria-pressed", next);
  }
  const on = (k, b) => pressed(button(k), b);
  function text(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  let p = fresh(),
    sel = 0,
    bar = 0,
    page = "pads",
    rec = "",
    count = false,
    levels = false,
    repeat = false,
    latch = true,
    armed = false,
    anchor = 0,
    preview,
    painting,
    lastStep = -1,
    stepEdit = null,
    saveTimer;
  let fav = [],
    recent = [],
    queue = [],
    taps = [],
    loaded = new Map(),
    held = new Map(),
    undo = [],
    redo = [],
    manual = [];
  const brush = { velocity: 0.9, chance: 1, repeat: 1, offset: 0 };
  const track = () => p.patterns[p.pattern],
    pad = () => p.pads[sel];
  const state = () => ({
    bpm: p.bpm,
    swing: p.swing,
    pattern: p.pattern,
    playing: audio.playing,
    volume: p.volume,
    kit: kits[p.kit].name,
    groove: presets[p.preset].name,
    effect: p.effect,
    recording: rec,
    backing: backing[p.backing]?.title ?? null,
    queued: queue.map((v) => [v.label, v.at]),
  });
  const audio = new Engine(() => p, tick, msg);
  let winner = "";
  const broadcast = follow(root, () => ({
    ...state(),
    groove: backing[p.backing]?.title ?? presets[p.preset].name,
    winner,
  }));
  const { stop: stopJam, level: jamLevel } = jam(
    q("[data-page=jam]"),
    (bpm) => {
      if (bpm) snapshot();
      if (p.backing >= 0) {
        p.backing = -1;
        audio.mix();
      }
      if (bpm) {
        p.bpm = bpm;
        msg("Tempo set to " + bpm + " BPM");
      }
      changed();
    },
    msg,
  );
  let agentWinner = null;
  const disconnect = mountBridge(
    el("agent"),
    (cmd) => execute(cmd, true),
    () => {
      queue = queue.filter((v) => !v.agent);
      if (agentWinner !== null) {
        p.winner = agentWinner;
        agentWinner = null;
        set("winner", p.winner);
        persist();
      }
      lcd();
    },
  );
  midi(
    root,
    () => p,
    (i, v, key) => {
      press(i, "m" + key, v);
      return () => release("m" + key);
    },
    () => sel,
    () => {
      audio.mix();
      changed();
    },
    msg,
    execute,
  );
  const pads = indices(16).map((i) => q('[data-hit="' + i + '"]')),
    steps = all("[data-step]");
  options(
    "feel",
    feels.map((f) => f[0]),
  );
  options(
    "kit",
    kits.map((k) => k.genre + " · " + k.name),
  );
  options(
    "preset",
    presets.map((g) => g.name),
  );
  options(
    "when",
    ["Now", "Next beat", "Next bar", "Next pattern", "Wheel win"],
    ["now", "beat", "bar", "next", "winner"],
  );
  set("when", "bar");
  choice("length", [1, 2, 4, 8]);
  choice("division", [16, 8]);
  choice("sub", [8, 12, 16, 24, 32]);
  options("dest", [...letters]);
  set("dest", 1);
  options(
    "target",
    indices(16).map((i) => i + 1),
  );
  set("target", 1);
  choice("slice", ["Equal", "Transients", "Manual"]);
  choice("keys", ["Grid", "Home", "Custom"]);
  choice("spin", [
    "Everything",
    "Kit",
    "Groove",
    "Genre",
    "Tempo",
    "Swing",
    "Effect",
    "Pattern",
    "Fill",
    "Sample",
    "Challenge",
    "Heavier",
    "Funkier",
    "Weirder",
    "Ridiculous",
  ]);
  choice("filter", [
    "All",
    "Favourites",
    "Recent",
    ...new Set(kits.map((k) => k.genre)),
  ]);
  choice("finish", ["Broadcast", "Silver", "Industrial"]);
  // Keep a recovery slot separate from the volatile undo stack and named saves.
  function protect() {
    store("recovery", copy(p)).catch(msg);
  }
  function snapshot() {
    undo.push(copy(p));
    if (undo.length > 40) undo.shift();
    redo = [];
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 120);
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const data = copy(p);
    if (agentWinner !== null) data.winner = agentWinner;
    store("current", data).catch(() =>
      msg("Storage full or unavailable. Export your project before closing."),
    );
  }
  function changed() {
    draw();
    persist();
  }
  function restore(next) {
    p = next;
    bar = 0;
    stepEdit = null;
    queue = [];
    rec = "";
    armed = false;
    audio.mix();
    changed();
  }
  function show(view = "pads") {
    dock.hidden = true;
    if (root.classList.contains("compact") && root.open) root.close();
    if (!root.open) {
      root.showModal();
      root.scrollTop = 0;
      root.focus({ preventScroll: true });
    }
    root.classList.remove("compact", "stream");
    viewPage(params.get("sp16") === "jam" && !root.dataset.seen ? "jam" : view);
    root.dataset.seen = "1";
    draw();
  }
  function hide() {
    release();
    if (document.fullscreenElement === document.documentElement)
      document.exitFullscreen().catch(msg);
    root.close();
    dock.hidden = false;
    dock.firstChild.textContent = audio.playing
      ? "▶ " + p.bpm + " BPM · SP-16"
      : "SP-16";
  }
  root.onclose = () => release();
  root.oncancel = (e) => {
    e.preventDefault();
    hide();
  };
  dock.firstChild.onclick = () => show(page);
  dock.lastChild.onclick = () => execute({ action: "panic" });
  function viewPage(v) {
    page = v;
    on("agent", page === "agent");
    for (const item of all("[data-page]"))
      item.hidden = item.dataset.page !== page;
    for (const item of all("[data-view]"))
      item.setAttribute("aria-pressed", String(item.dataset.view === page));
    if (page === "beats") saved().catch(msg);
    if (page === "library") search();
    if (page === "spin") {
      el("wheel").hidden = !host.paint;
      host.paint?.(
        el("wheel"),
        ["Kit", "Groove", "Tempo", "Swing", "Effect", "Fill"],
        0,
      );
    }
    if (page === "edit") wave();
  }
  function lcd() {
    if (!dock.hidden)
      dock.firstChild.textContent = audio.playing
        ? "▶ " + p.bpm + " BPM · SP-16"
        : "SP-16";
    const [a, b, c] = el("lcd").children;
    text(a, backing[p.backing]?.title ?? presets[p.preset].name);
    text(b, kits[p.kit].name + " / " + p.bpm + " BPM / SW " + p.swing);
    c.textContent = [
      rec || (audio.playing ? "PLAY" : "STOP"),
      letters[p.pattern],
      pad().name,
      p.effect,
      ...queue.map((v) => "→ " + v.label),
    ].join(" · ");
  }
  function variable(k) {
    const [a, b] = k.split(".");
    return b ? [a === "pad" ? pad() : brush, b] : [p, a];
  }
  function display(node) {
    const [obj, key] = variable(node.dataset.var);
    node.value = obj[key];
    const mute = node.parentElement.querySelector("[data-mix]");
    const next =
      mute || (obj === p && key === "volume")
        ? Math.round(obj[key] * 100) + "%"
        : String(+Number(obj[key]).toFixed(3));
    if (mute) {
      mute.setAttribute("aria-pressed", String(!obj[key]));
      node.setAttribute("aria-valuetext", next);
    }
    if (key === "bandVolume" || key === "volume")
      jamLevel(p.volume * p.bandVolume);
    if (node.previousElementSibling.value !== next)
      node.previousElementSibling.value = next;
    node.parentElement.style.setProperty(
      "--angle",
      -135 + (270 * (node.value - node.min)) / (node.max - node.min) + "deg",
    );
  }
  function draw() {
    lcd();
    broadcast(lastStep);
    if (p.backing >= 0) set("band", p.backing);
    on("backing", p.backing >= 0 && audio.playing);
    button("join").disabled = p.backing < 0;
    button("unplug").disabled = p.backing < 0;
    button("join").textContent = p.loopMute
      ? "Add drum loop"
      : "Mute drum loop";
    const slot = val("scene");
    options(
      "scene",
      p.scenes.map((v, i) =>
        v
          ? i + 1 + " · " + letters[v.pattern] + " " + v.effect
          : i + 1 + " · Empty",
      ),
    );
    set("scene", slot || 0);
    set("feel", p.feel);
    set("seed", p.seed);
    set("kit", p.kit);
    set("preset", p.preset);
    set("length", track().length / 16);
    set("song", p.chain.map((i) => letters[i]).join(""));
    set("sub", p.repeat);
    set("division", p.swingDivision);
    set("keys", p.keys === grid ? "Grid" : p.keys === home ? "Home" : "Custom");
    set("map", p.keys);
    const names = p.pads.map((d, i) => i + 1 + " " + d.name);
    options("track", names);
    set("track", sel);
    options("bus", ["Master", ...names], [-1, ...indices(16)]);
    set("bus", p.fxPad);
    options("winner", ["Off", ...names], [-1, ...indices(16)]);
    set("winner", p.winner);
    bar = Math.min(bar, track().length / 16 - 1);
    options(
      "bar",
      indices(track().length / 16).map((i) => i + 1),
    );
    set("bar", bar);
    set("color", pad().color);
    pads.forEach((b, i) => {
      const d = p.pads[i];
      b.querySelector("kbd").textContent = p.keys[i];
      b.querySelector("b").textContent = levels
        ? Math.round(((i + 1) * 127) / 16)
        : d.name;
      b.lastChild.textContent = [
        d.mute ? "M" : "",
        d.solo ? "S" : "",
        d.lock ? "L" : "",
        rec ? "●" : "",
      ].join("");
      b.style.setProperty("--rubber", d.color);
      const [r, g, blue] = d.color
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16));
      b.style.setProperty(
        "--letter",
        0.299 * r + 0.587 * g + 0.114 * blue < 140 ? "white" : "#221513",
      );
      b.setAttribute("aria-pressed", String(i === sel));
      b.setAttribute("aria-keyshortcuts", p.keys[i]);
    });
    for (const [k, v] of Object.entries({
      play: audio.playing,
      record: rec === "REC",
      overdub: rec === "DUB",
      metro: p.metro,
      repeat,
      levels,
      latch,
      bank: p.bankB,
      loopMute: p.loopMute,
      loopSolo: p.loopSolo,
      count,
      layer: p.layer,
      cut: !p.layer,
      agent: page === "agent",
    }))
      on(k, v);
    for (const k of ["mute", "solo", "lock", "reverse", "normalise"])
      on(k, pad()[k]);
    for (let i = 0; i < 4; i++) on("p" + i, i === p.pattern);
    for (const b of all("[data-fx]"))
      b.setAttribute("aria-pressed", String(p.effect === b.dataset.fx));
    for (const input of all("[data-var]")) display(input);
    drawSteps();
    if (page === "edit") wave();
  }
  function drawSteps() {
    steps.forEach((b, i) => {
      const h = track().hits.find(
        (h) => h.pad === sel && h.step === bar * 16 + i,
      );
      pressed(b, !!h);
      b.style.setProperty("--vel", (h?.velocity || 0) * 100 + "%");
      const title = h
        ? "Shift-click to edit · Velocity " +
          h.velocity +
          " · " +
          h.repeat +
          " hits · " +
          h.chance * 100 +
          "%"
        : "Add hit";
      if (b.title !== title) b.title = title;
    });
  }
  let refreshSteps;
  function select(i, performing = false) {
    if (i === sel) return;
    manual = [];
    pads[sel].setAttribute("aria-pressed", "false");
    sel = i;
    pads[sel].setAttribute("aria-pressed", "true");
    stepEdit = null;
    set("track", i);
    set("color", pad().color);
    lcd();
    // Show the final track in a fast roll without rebuilding every step between strikes.
    clearTimeout(refreshSteps);
    if (performing && !rec) refreshSteps = setTimeout(drawSteps, 85);
    else drawSteps();
    for (const k of ["mute", "solo", "lock", "reverse", "normalise"])
      on(k, pad()[k]);
    for (const node of all('[data-var^="pad."]')) display(node);
    if (page === "edit") wave();
  }
  function tick(step, absolute) {
    const due = queue.filter((v) => absolute >= v.at);
    queue = queue.filter((v) => v.at === "winner" || absolute < v.at);
    for (const v of due) v.fn();
    step = audio.step;
    if (step === 0 && rec === "REC" && !armed && absolute > anchor) {
      rec = "DUB";
      changed();
    }
    if (step === 0 && p.chain.length) {
      lcd();
      drawSteps();
      for (let i = 0; i < 4; i++) on("p" + i, i === p.pattern);
    }
    lastStep = step;
    const marker = el("lcd").lastChild;
    marker.textContent =
      step < 0
        ? "IN " + -step
        : [
            1 + Math.floor((p.backing >= 0 ? absolute % 128 : step) / 16),
            1 + Math.floor((step % 16) / 4),
            1 + (step % 4),
          ].join(".");
    for (let i = 0; i < 16; i++)
      steps[i].classList.toggle("cursor", bar * 16 + i === step);
    broadcast(step);
  }
  function schedule(label, fn, when = "now", bars = 1, agent = false) {
    if (when === "winner") {
      queue = queue.filter((v) => v.label !== label);
      queue.push({ label, fn, at: "winner", agent });
      lcd();
      return { status: "queued", at: "winner" };
    }
    if (!audio.playing || when === "now") {
      queue = queue.filter(
        (v) =>
          v.label !== label &&
          !(v.label.startsWith("Pattern") && label.startsWith("Pattern")),
      );
      fn();
      return;
    }
    const unit = when === "beat" ? 4 : 16;
    const at =
      when === "next"
        ? audio.absolute + Math.max(0, track().length - audio.step)
        : Math.ceil(Math.max(1, audio.absolute) / unit) * unit +
          (bars - 1) * 16;
    queue = queue.filter(
      (v) =>
        v.label !== label &&
        !(v.label.startsWith("Pattern") && label.startsWith("Pattern")),
    );
    queue.push({ label, fn, at, agent });
    lcd();
    return { status: "queued", at };
  }
  function kit(i) {
    if (!kits[i]) throw Error("Unknown kit");
    p.kit = i;
    p.pads = kits[i].pads.map((d, j) =>
      p.pads[j].lock ? p.pads[j] : makePad(d, j),
    );
  }
  function load(i, only = false) {
    const g = presets[i];
    if (!g) throw Error("Unknown groove");
    protect();
    snapshot();
    rec = "";
    armed = false;
    if (!only) {
      p.loopMute = false;
      kit(g.kit);
      p.bpm = g.bpm;
      p.swing = g.swing;
    }
    p.preset = i;
    p.patterns[p.pattern] = pattern(g);
    bar = 0;
    stepEdit = null;
    recent = [i, ...recent.filter((j) => j !== i)].slice(0, 16);
    store("recent", recent).catch(msg);
    changed();
  }
  function tap() {
    const now = performance.now();
    if (now - taps.at(-1) > 1600) taps = [];
    taps.push(now);
    if (taps.length > 7) taps.shift();
    if (taps.length > 1)
      p.bpm = clamp(
        Math.round((60000 * (taps.length - 1)) / (now - taps[0])),
        40,
        240,
      );
  }
  function halt() {
    audio.stop();
    queue = [];
    rec = "";
    armed = false;
    release();
    lastStep = -1;
    steps.forEach((b) => b.classList.remove("cursor"));
    el("lcd").lastChild.textContent = "";
  }
  function startRec(mode) {
    if (rec === mode) {
      rec = "";
      armed = false;
      return;
    }
    snapshot();
    rec = mode;
    armed = !audio.playing && !count;
    if (p.backing >= 0) p.loopMute = false;
    if (mode === "REC") {
      protect();
      track().hits = [];
    }
    if (count && !audio.playing) audio.play(16);
    anchor = Math.max(0, audio.absolute);
  }
  const strikeTimers = [];
  function hit(i, velocity = 1, agent = false, delay = 0) {
    if (levels && !agent) {
      velocity = (i + 1) / 16;
      i = sel;
    }
    audio.hit(i, velocity, delay);
    if (!levels && !agent) select(i, true);
    const b = pads[i];
    b.style.setProperty("--strength", velocity);
    b.classList.add("hit");
    clearTimeout(strikeTimers[i]);
    strikeTimers[i] = setTimeout(() => b.classList.remove("hit"), 100);

    broadcast(lastStep, i);
    if (!rec || (agent && !el("capture").checked)) return;
    const first = armed;
    if (first) {
      armed = false;
      audio.play();
      anchor = 0;
    }
    const t = first ? 0 : audio.position() + (delay * p.bpm) / 15;
    if (t < 0) return;
    const step = Math.round(t) % track().length;
    const h = {
      pad: i,
      step,
      velocity,
      offset: (t - Math.round(t)) * (1 - p.quantise),
      chance: 1,
      repeat: 1,
    };
    track().hits = track().hits.filter((x) => x.pad !== i || x.step !== step);
    track().hits.push(h);
    drawSteps();
    persist();
  }
  function release(key) {
    if (key === undefined) {
      for (const k of held.keys()) release(k);
      return;
    }
    clearTimeout(held.get(key));
    held.delete(key);
  }
  function press(i, key, v) {
    if (held.has(key)) return;
    hit(i, v);
    held.set(key, null);
    if (!repeat) return;
    let next = audio.ctx.currentTime + 240 / p.bpm / p.repeat;
    const pulse = () => {
      if (!held.has(key) || !repeat) return;
      const now = audio.ctx.currentTime;
      if (now >= next - 0.024) {
        if (now - next < 0.05) hit(i, v, false, Math.max(0, next - now));
        next = Math.max(next, now - 0.05) + 240 / p.bpm / p.repeat;
      }
      held.set(key, setTimeout(pulse, clamp((next - now) * 1000 - 22, 5, 80)));
    };
    pulse();
  }
  for (const [i, b] of pads.entries()) {
    b.onpointerdown = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        press(i, e.pointerId, e.shiftKey ? 0.42 : 1);
      }
    };
    b.onclick = (e) => {
      if (!e.detail) hit(i);
    };
    b.ondragover = (e) => e.preventDefault();
    b.ondrop = guard((e) => {
      e.preventDefault();
      select(i);
      return importAudio(e.dataTransfer.files[0]);
    });
  }
  window.addEventListener("blur", () => {
    release();
    if (!latch) fx("clean");
  });
  window.addEventListener("keyup", (e) => release(e.code));
  for (const type of ["pointerup", "pointercancel"])
    window.addEventListener(type, (e) => {
      release(e.pointerId);
      painting = null;
    });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && e.shiftKey && !e.isComposing) {
        e.preventDefault();
        execute({ action: "panic" });
        return;
      }
      if (e.code === "Escape" && root.open && !e.shiftKey) {
        hide();
        return;
      }
      if (
        !root.open ||
        e.isComposing ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target.closest(
          "textarea,select,input:not([type=range]),[contenteditable]",
        )
      )
        return;
      const key = e.code.replace(/^(Digit|Key)/, "").replace("Semicolon", ";");
      const i = key.length === 1 ? p.keys.indexOf(key) : -1;
      if (i >= 0) {
        e.preventDefault();
        if (!e.repeat) press(i, e.code, e.shiftKey ? 0.42 : 1);
      } else if (["BracketLeft", "BracketRight"].includes(e.code)) {
        p.bpm = clamp(
          p.bpm + (e.code === "BracketLeft" ? -1 : 1) * (e.shiftKey ? 5 : 1),
          40,
          240,
        );
        changed();
      } else if (
        e.code === "Space" &&
        !e.repeat &&
        !e.target.closest("button")
      ) {
        e.preventDefault();
        execute({ action: audio.playing ? "stop" : "play" });
      }
    },
    true,
  );
  function fill(delay = 0) {
    for (let i = 0; i < 6; i++)
      audio.hit(1, 0.45 + i * 0.09, delay + (i * 10) / p.bpm);
  }
  async function execute(
    { action, value, pad: i, when, bars, seconds, step },
    fromAgent = false,
  ) {
    if (
      (action === "kit" && !kits[value]) ||
      (["groove", "preset"].includes(action) && !presets[value])
    )
      throw Error("Unknown library entry");
    if (when && when !== "now" && !["pattern", "fill"].includes(action)) {
      const run = () =>
        execute({ action, value, pad: i, seconds }, fromAgent).catch(msg);
      return schedule(action, run, when, bars, fromAgent) ?? state();
    }
    switch (action) {
      case "state":
        return state();
      case "get_mix":
        return p.pads.map(({ mute, solo, volume, pan }) => ({
          mute,
          solo,
          volume,
          pan,
        }));
      case "get_pattern":
        return copy(track());
      case "set_step": {
        if (step >= track().length) throw Error("Outside pattern");
        snapshot();
        track().hits = track().hits.filter(
          (h) => h.pad !== i || h.step !== step,
        );
        if (value)
          track().hits.push({
            pad: i,
            step,
            velocity: value,
            offset: 0,
            repeat: 1,
            chance: 1,
          });
        break;
      }
      case "mode":
        p.layer = value === "layer";
        break;
      case "level":
        p.pads[i].volume = value;
        break;
      case "mute":
      case "solo":
        p.pads[i][action] = !!value;
        break;
      case "spin_music":
        spin(value);
        break;
      case "export":
        download(
          value === "wav" ? await audio.exportWav() : audio.exportMidi(),
          value === "wav" ? "wav" : "mid",
        );
        break;
      case "kits":
        return kits.map(({ name, genre }, index) => ({ name, genre, index }));
      case "presets":
        return presets.map(({ name, genre, bpm }, index) => ({
          name,
          genre,
          bpm,
          index,
        }));
      case "open":
        show();
        break;
      case "hide":
        hide();
        break;
      case "play":
        audio.play();
        break;
      case "stop":
        halt();
        break;
      case "panic":
        agentWinner = null;
        p.winner = -1;
        stopJam();
        halt();
        audio.panic();
        host.stop();
        if (!fromAgent) disconnect();
        break;
      case "kit":
        snapshot();
        kit(value);
        break;
      case "groove":
        load(value, true);
        break;
      case "preset":
        load(value);
        break;
      case "tempo":
        p.bpm = value;
        break;
      case "swing":
        if (value > 50) throw Error("Maximum swing 50");
        p.swing = value;
        break;
      case "tap":
        tap();
        break;
      case "volume":
      case "fade":
        p.volume = value;
        audio.mix(seconds || 0);
        break;
      case "hit":
        hit(i, value, true);
        return state();
      case "effect":
        if (!effects.includes(value)) throw Error("Unknown effect");
        fx(value);
        break;
      case "winner":
        if (fromAgent) agentWinner ??= p.winner;
        p.winner = value;
        break;
      case "wheel":
        hide();
        host.wheel();
        break;
      case "fill":
        return (
          schedule(
            "Fill",
            () => {
              fill(
                when && when !== "now" && audio.playing
                  ? Math.max(0, audio.next - audio.ctx.currentTime)
                  : 0,
              );
              lcd();
            },
            when,
            bars,
            fromAgent,
          ) ?? state()
        );
      case "pattern":
        return (
          schedule(
            "Pattern " + letters[value],
            () => {
              p.chain = [];
              audio.jump(value);
              bar = 0;
              changed();
            },
            when,
            bars,
            fromAgent,
          ) ?? state()
        );
      case "record":
      case "overdub":
        startRec(action === "record" ? "REC" : "DUB");
        break;
      case "redo":
      case "undo": {
        const [from, to] = action === "undo" ? [undo, redo] : [redo, undo];
        if (!from.length) throw Error("Nothing to " + action);
        to.push(copy(p));
        restore(from.pop());
        break;
      }
      case "save":
        await save(value);
        break;
      default:
        throw Error("Unsupported action");
    }
    changed();
    return state();
  }
  function fx(name) {
    p.effect = name;
    audio.mix();
    changed();
  }
  for (const b of all("[data-fx]")) {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      fx(b.dataset.fx);
    };
    b.onpointerup = b.onpointercancel = () => {
      if (!latch) fx("clean");
    };
    b.onkeydown = (e) => {
      if (e.key === " " || e.key === "Enter") fx(b.dataset.fx);
    };
    b.onkeyup = () => {
      if (!latch) fx("clean");
    };
  }
  const xy = el("xy");
  xy.onpointerdown = (e) => {
    xy.setPointerCapture(e.pointerId);
    if (p.effect === "clean") fx("filter");
    xy.onpointermove(e);
  };
  xy.onpointermove = (e) => {
    if (!xy.hasPointerCapture(e.pointerId)) return;
    const r = xy.getBoundingClientRect();
    p.tone = clamp((e.clientX - r.left) / r.width);
    p.wet = clamp(1 - (e.clientY - r.top) / r.height);
    xy.style.backgroundPosition =
      p.tone * 100 + "% " + (100 - p.wet * 100) + "%";
    audio.mix();
    display(q("[data-var=tone]"));
    display(q("[data-var=wet]"));
    persist();
  };
  xy.onpointerup = xy.onpointercancel = () => {
    if (!latch) fx("clean");
  };
  function paint(i, start) {
    const t = track(),
      n = bar * 16 + i;
    const match = (h) => h.pad === sel && h.step === n;
    if (start) {
      snapshot();
      painting = !t.hits.some(match);
    }
    t.hits = t.hits.filter((h) => !match(h));
    stepEdit = null;
    if (painting) {
      stepEdit = { pad: sel, step: n, ...brush };
      t.hits.push(stepEdit);
      if (!audio.playing) audio.hit(sel, brush.velocity);
    }
    drawSteps();
    persist();
  }
  steps.forEach((b, i) => {
    b.onpointerdown = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        const event = track().hits.find(
          (h) => h.pad === sel && h.step === bar * 16 + i,
        );
        if (e.shiftKey && event) {
          snapshot();
          stepEdit = event;
          for (const k in brush) brush[k] = event[k];
          draw();
          return;
        }
        paint(i, true);
      }
    };
    b.onclick = (e) => {
      if (!e.detail) {
        paint(i, true);
        painting = null;
      }
    };
  });
  el("steps").onpointermove = (e) => {
    if (painting == null) return;
    const b = document.elementFromPoint(e.clientX, e.clientY);
    if (b?.hasAttribute("data-step")) paint(+b.dataset.step, false);
  };
  const lastLevels = new Map();
  for (const b of all("[data-mix]"))
    b.onclick = () => {
      const k = b.dataset.mix;
      snapshot();
      if (p[k]) {
        lastLevels.set(k, p[k]);
        p[k] = 0;
      } else p[k] = lastLevels.get(k) ?? (k === "drumVolume" ? 1 : 0.5);
      audio.mix();
      changed();
    };
  for (const node of all("[data-var]")) {
    node.onpointerdown = () => snapshot();
    node.oninput = () => {
      const [obj, k] = variable(node.dataset.var);
      let v = Number(node.value);
      if (k === "start") v = Math.min(pad().end - 0.001, v);
      if (k === "end") v = Math.max(pad().start + 0.001, v);
      obj[k] = v;
      if (obj === brush && stepEdit) {
        stepEdit[k] = v;
        drawSteps();
      }
      if (obj === pad()) wave();
      display(node);
      lcd();
      audio.mix();
      persist();
    };
  }
  function search() {
    let ids = val("filter") === "Recent" ? recent : indices(presets.length);
    ids = ids.filter((i) => {
      const g = presets[i],
        f = val("filter");
      return (
        (f === "All" ||
          f === "Recent" ||
          f === g.genre ||
          (f === "Favourites" && fav.includes(i))) &&
        [g.name, g.genre, g.bpm, kits[g.kit].name]
          .join(" ")
          .toLowerCase()
          .includes(val("search").toLowerCase())
      );
    });
    options(
      "matches",
      ids.map((i) => presets[i].name),
      ids,
    );
    if (ids.includes(p.preset)) set("matches", p.preset);
    info();
  }
  function info() {
    const i = +val("matches"),
      g = presets[i];
    el("info").textContent = val("matches")
      ? [
          g.genre,
          g.bpm + " BPM",
          g.steps + " steps",
          g.energy,
          g.description,
        ].join(" · ")
      : "No matching grooves";
    on("star", fav.includes(i));
    button("audition").disabled = button("star").disabled = !val("matches");
  }
  function spin(type) {
    if (!preview) {
      protect();
      preview = copy(p);
    }
    snapshot();
    const locked = (k) => q('[data-lock="' + k + '"]').checked;
    const pick = (n) => {
      p.seed = (Math.imul(p.seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((p.seed * n) / 4294967296);
    };
    const any = type === "Everything" || type === "Ridiculous";
    const choices = presets
      .map((g, i) => ({ ...g, i }))
      .filter((g) =>
        type === "Genre"
          ? g.genre === kits[p.kit].genre
          : !locked("tempo") || Math.abs(g.bpm - p.bpm) < 25,
      );
    const g = choices[pick(choices.length)] || presets[pick(presets.length)];
    if ((any || ["Groove", "Genre"].includes(type)) && !locked("groove")) {
      p.patterns[p.pattern] = pattern(g);
      p.preset = g.i;
    }
    if ((any || type === "Kit") && !locked("kit")) kit(g.kit);
    if ((any || type === "Tempo") && !locked("tempo")) p.bpm = g.bpm;
    if ((any || type === "Swing") && !locked("swing")) p.swing = g.swing;
    if ((any || type === "Effect") && !locked("effect"))
      p.effect = effects[1 + pick(effects.length - 1)];
    if (type === "Pattern") {
      p.chain = [];
      audio.jump((p.pattern + 1 + pick(3)) % 4);
    }
    if (type === "Sample" && !pad().lock && !locked("kit"))
      p.pads[sel] = makePad(kits[g.kit].pads[sel], sel);
    if (type === "Fill") fill();
    if (type === "Challenge")
      msg(
        [
          "Play a bar with just your left hand.",
          "Answer every snare with a rim shot.",
          "Mute the kick for four bars.",
        ][pick(3)],
      );
    if (
      ["Heavier", "Weirder", "Funkier", "Ridiculous"].includes(type) &&
      !locked("groove")
    ) {
      for (let j = 0; j < track().length; j += 4) {
        const h = {
          ...brush,
          pad: type === "Heavier" ? 0 : type === "Funkier" ? 5 : pick(16),
          step: j + pick(2) * 2 + 1,
        };
        if (!track().hits.some((a) => a.step === h.step && a.pad === h.pad))
          track().hits.push(h);
      }
    }
    const result =
      {
        Kit: kits[p.kit].name,
        Groove: presets[p.preset].name,
        Genre: presets[p.preset].genre,
        Tempo: p.bpm + " BPM",
        Swing: p.swing + "%",
        Effect: p.effect,
        Pattern: letters[p.pattern],
        Sample: pad().name,
        Everything: presets[p.preset].name,
      }[type] ?? type;
    const labels =
      {
        Kit: kits.map((k) => k.name),
        Genre: kits.map((k) => k.genre),
        Tempo: presets.map((g) => g.bpm + " BPM"),
        Swing: presets.map((g) => g.swing + "%"),
        Effect: effects,
        Pattern: [...letters],
        Sample: kits.flatMap((k) => k.pads.map((d) => d.name)),
      }[type] || presets.map((g) => g.name);
    const sectors = [...new Set(labels)]
      .filter((l) => l !== result)
      .slice(0, 7);
    const index = p.seed % (sectors.length + 1);
    sectors.splice(index, 0, result);
    el("disc").textContent = result;
    if (host.paint && page === "spin") {
      host.paint(el("wheel"), sectors, index);
      if (!matchMedia("(prefers-reduced-motion:reduce)").matches)
        el("wheel").animate(
          [{ transform: "rotate(-720deg)" }, { transform: "rotate(0deg)" }],
          { duration: 620, easing: "ease-out" },
        );
    }
    audio.mix();
    changed();
  }
  function wave() {
    const c = el("wave"),
      ctx = c.getContext("2d"),
      data = audio.peaks(pad().id);
    ctx.clearRect(0, 0, 512, 74);
    data.forEach((v, i) => {
      ctx.fillStyle =
        i / 256 < pad().start || i / 256 > pad().end ? "#456" : "#79eeec";
      ctx.fillRect(i * 2, 37 - v * 35, 2, Math.max(1, 70 * v));
    });
    ctx.fillStyle = "#ff735d";
    for (const x of manual) ctx.fillRect(x * 512, 0, 2, 74);
  }
  el("wave").onclick = (e) => {
    if (val("slice") === "Manual" && manual.length < 15) {
      manual.push(e.offsetX / el("wave").clientWidth);
      wave();
    }
  };
  async function importAudio(file) {
    if (!file || file.size > 32 * 1024 * 1024 || pad().lock)
      throw Error("Choose an unlocked pad and audio up to 32 MB");
    const i = sel,
      id = "user-" + crypto.randomUUID(),
      buf = await file.arrayBuffer();
    const stats = await audio.addSample(id, buf);
    await store(id, buf);
    loaded.set(id, stats);
    snapshot();
    p.pads[i] = makePad({ id, name: file.name.slice(0, 48) }, i);
    manual = [];
    select(i);
    viewPage("edit");
    changed();
  }
  function slice() {
    const d = pad(),
      type = val("slice"),
      { start, end } = d;
    const cuts =
      type === "Manual"
        ? manual
        : type === "Transients"
          ? loaded.get(d.id)?.transients || []
          : indices(16).map((i) => start + ((end - start) * i) / 16);
    const bounds = [
      start,
      ...[...new Set(cuts)]
        .filter((v) => v > start && v < end)
        .sort((a, b) => a - b)
        .slice(0, 15),
      end,
    ];
    if (bounds.length === 2) throw Error("Add slice markers or choose Equal");
    snapshot();
    p.pads = p.pads.map((a, i) =>
      a.lock || i >= bounds.length - 1
        ? a
        : {
            ...d,
            start: bounds[i],
            end: bounds[i + 1],
            name: "Slice " + (i + 1),
          },
    );
    manual = [];
  }
  function download(blob, ext) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (val("name").trim() || "SP-16") + "." + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function saved() {
    const names = (await store())
      .filter((k) => k.startsWith("beat/"))
      .map((k) => k.slice(5));
    const favs = (await store("stars")) || [],
      history = (await store("order")) || [];
    const weight = (n) =>
      (favs.includes(n) ? -1000 : 0) +
      (history.includes(n) ? history.indexOf(n) : 999);
    names.sort((a, b) => weight(a) - weight(b));
    options(
      "saved",
      names.map((n) => (favs.includes(n) ? "★ " + n : n)),
      names,
    );
    return names;
  }
  async function remember(name) {
    const order = (await store("order")) || [];
    await store(
      "order",
      [name, ...order.filter((v) => v !== name)].slice(0, 100),
    );
  }
  async function save(name) {
    const names = await saved();
    let n = name.trim() || "Untitled",
      title = n;
    for (let i = 2; names.includes(title); i++) title = n + " " + i;
    await store("beat/" + title, copy(validate(p)));
    await remember(title);
    await saved();
    set("saved", title);
    msg("Saved " + title);
  }
  async function openProject(next) {
    validate(next);
    halt();
    snapshot();
    const { hydrate } = await import("./samples.js");
    await hydrate(next, audio, loaded, msg);
    restore(next);
  }
  function bind(k, fn) {
    el(k).onchange = guard(fn);
  }
  bind("file", () => importAudio(el("file").files[0]));
  bind("import", async () =>
    openProject(
      await (await import("./samples.js")).importProject(el("import").files[0]),
    ),
  );
  bind("seed", () => {
    p.seed = Number(val("seed")) >>> 0;
    changed();
  });
  bind("feel", () => {
    snapshot();
    p.feel = +val("feel");
    p.swing = 0;
    changed();
  });
  bind("kit", () => {
    snapshot();
    kit(+val("kit"));
    changed();
  });
  bind("preset", () => load(+val("preset")));
  bind("bar", () => {
    bar = +val("bar");
    drawSteps();
  });
  bind("track", () => select(+val("track")));
  bind("color", () => {
    pad().color = val("color");
    changed();
  });
  bind("length", () => {
    snapshot();
    const t = track();
    t.length = 16 * Number(val("length"));
    t.hits = t.hits.filter((h) => h.step < t.length);
    changed();
  });
  bind("keys", () => {
    if (val("keys") === "Custom") {
      el("map").focus();
      return;
    }
    p.keys = val("keys") === "Grid" ? grid : home;
    changed();
  });
  for (const [k, key] of Object.entries({
    division: "swingDivision",
    sub: "repeat",
    bus: "fxPad",
    winner: "winner",
  }))
    bind(k, () => {
      if (k === "winner") agentWinner = null;
      p[key] = +val(k);
      audio.mix();
      changed();
    });
  bind("filter", search);
  el("search").oninput = search;
  bind("matches", info);
  bind("finish", () => {
    root.dataset.finish = val("finish");
    store("finish", val("finish")).catch(msg);
  });
  root.addEventListener("change", (e) => {
    if (e.target.tagName === "SELECT" && document.activeElement === e.target)
      root.focus({ preventScroll: true });
  });
  root.addEventListener(
    "pointerdown",
    () => {
      if (audio.ctx?.state !== "running") audio.unlock().catch(msg);
    },
    true,
  );
  root.addEventListener(
    "click",
    guard(async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.view) {
        viewPage(b.dataset.view);
        if (innerWidth <= 820)
          q("[data-page=" + page + "]").scrollIntoView({ block: "nearest" });
        return;
      }
      const a = b.dataset.do;
      if (!a || ["connect", "learn", "overlay"].includes(a)) return;
      if (/^p[0-3]$/.test(a))
        return execute({ action: "pattern", value: +a[1], when: val("when") });
      if (["mute", "solo", "lock", "reverse", "normalise"].includes(a)) {
        snapshot();
        pad()[a] = !pad()[a];
        changed();
        return;
      }
      if (
        [
          "copy",
          "clear",
          "double",
          "correct",
          "reset",
          "clone",
          "swap",
          "erase",
          "bank",
        ].includes(a)
      )
        snapshot();
      const t = track(),
        dest = +val("target");
      switch (a) {
        case "backing": {
          const index = +val("band");
          snapshot();
          stopJam();
          p.backing = index;
          p.bpm = backing[index].bpm;
          p.loopMute = true;
          p.loopSolo = false;
          audio.mix();
          audio.play();
          break;
        }
        case "join":
          p.loopMute = !p.loopMute;
          p.loopSolo = false;
          break;
        case "unplug":
          p.backing = -1;
          p.loopMute = false;
          audio.mix();
          break;
        case "agent":
          viewPage("agent");
          if (innerWidth <= 820)
            el("agent").scrollIntoView({ block: "nearest" });
          break;
        case "hide":
          hide();
          return;
        case "board":
          hide();
          dock.hidden = !audio.playing;
          host.board();
          return;
        case "loopMute":
        case "loopSolo":
          p[a] = !p[a];
          if (p[a]) p[a === "loopMute" ? "loopSolo" : "loopMute"] = false;
          break;
        case "metro":
          p.metro = !p.metro;
          break;
        case "count":
          count = !count;
          break;
        case "repeat":
          release();
          repeat = !repeat;
          break;
        case "cut":
        case "layer":
          p.layer = a === "layer";
          break;
        case "levels":
          levels = !levels;
          break;
        case "bank":
          [p.pads, p.bank] = [
            p.bank || kits[(p.kit + 1) % kits.length].pads.map(makePad),
            p.pads,
          ];
          p.bankB = !p.bankB;
          break;
        case "clear":
          protect();
          t.hits = [];
          break;
        case "copy":
          protect();
          p.patterns[+val("dest")] = copy(t);
          msg("Copied to pattern " + letters[+val("dest")]);
          break;
        case "double":
          if (t.length < 128) {
            t.hits.push(
              ...t.hits.map((h) => ({ ...h, step: h.step + t.length })),
            );
            t.length *= 2;
          }
          break;
        case "ghost":
        case "accent":
          brush.velocity = a === "ghost" ? 0.28 : 1;
          if (stepEdit) stepEdit.velocity = brush.velocity;
          break;
        case "chain": {
          snapshot();
          const s = val("song").toUpperCase().replace(/\s/g, "");
          if (/[^ABCD]/.test(s)) throw Error("Use A, B, C or D");
          p.chain = [...s].map((c) => letters.indexOf(c));
          if (p.chain.length) audio.jump(p.chain[0]);
          break;
        }
        case "reset":
          p.swing = presets[p.preset].swing;
          p.feel = p.human = p.variation = 0;
          p.patterns[p.pattern] = pattern(presets[p.preset]);
          break;
        case "half":
        case "twice":
          p.bpm = clamp(
            Math.round(p.bpm * (a === "half" ? 0.5 : 2) * 10) / 10,
            40,
            240,
          );
          break;
        case "correct":
          for (const h of t.hits) h.offset *= 1 - p.quantise;
          break;
        case "map":
          p.keys = validate({ ...p, keys: val("map").toUpperCase() }).keys;
          break;
        case "clone":
        case "swap":
        case "erase":
          if (pad().lock || (a !== "erase" && p.pads[dest].lock))
            throw Error("Unlock the pad first");
          if (a === "clone") p.pads[dest] = copy(pad());
          if (a === "swap") [p.pads[sel], p.pads[dest]] = [p.pads[dest], pad()];
          if (a === "erase")
            p.pads[sel] = makePad({ id: "silent", name: "Empty" }, sel);
          break;
        case "listen":
          hit(sel);
          return;
        case "trim": {
          const stats = loaded.get(pad().id);
          if (!stats) throw Error("Import a sample first");
          snapshot();
          pad().start = stats.start;
          pad().end = stats.end;
          break;
        }
        case "markers":
          manual = [];
          break;
        case "chop":
          protect();
          slice();
          break;
        case "latch":
          latch = !latch;
          break;
        case "clean":
          fx("clean");
          return;
        case "surprise":
        case "roll": {
          const type = a === "surprise" ? "Everything" : val("spin");
          schedule(type, () => spin(type), val("when"));
          if (a === "surprise" && !audio.playing) audio.play();
          break;
        }
        case "keep":
          preview = null;
          break;
        case "reject":
        case "restore":
          if (preview) {
            restore(preview);
            preview = null;
          }
          break;
        case "star": {
          const i = +val("matches");
          fav = fav.includes(i) ? fav.filter((v) => v !== i) : [...fav, i];
          await store("fav", fav);
          info();
          break;
        }
        case "audition":
          preview ??= copy(p);
          load(+val("matches"));
          audio.play();
          break;
        case "save":
          return save(val("name"));
        case "recover": {
          const recovery = await store("recovery");
          if (!recovery) throw Error("No previous beat yet");
          await openProject(recovery);
          break;
        }
        case "bookmark": {
          const n = val("saved");
          if (!n) return;
          const stars = (await store("stars")) || [];
          await store(
            "stars",
            stars.includes(n) ? stars.filter((a) => a !== n) : [...stars, n],
          );
          await saved();
          set("saved", n);
          break;
        }
        case "load":
          if (val("saved")) {
            await remember(val("saved"));
            await openProject(await store("beat/" + val("saved")));
          }
          break;
        case "delete":
        case "rename": {
          const n = val("saved");
          if (!n) return;
          if (a === "rename") {
            const name = val("name").trim();
            if (!name || (await store("beat/" + name)))
              throw Error("Enter a new, unused name");
            await store("beat/" + name, await store("beat/" + n));
          } else if (!confirm("Delete " + n + "?")) return;
          await store("beat/" + n, null, true);
          await saved();
          break;
        }
        case "wav":
        case "stem":
          download(
            await audio.exportWav(a === "stem" ? sel : undefined),
            "wav",
          );
          return;
        case "mid":
          download(audio.exportMidi(), "mid");
          return;
        case "json":
          download(new Blob([JSON.stringify(validate(p))]), "json");
          return;
        case "bundle":
          download(await (await import("./samples.js")).bundle(p), "json");
          return;
        case "share": {
          const link =
            location.origin +
            (location.pathname === "/spin" ? "/spin" : "/") +
            "?sp16=1#beat=" +
            (await encode(p));
          try {
            await navigator.clipboard.writeText(link);
            msg("Beat link copied");
          } catch {
            prompt("Copy beat link", link);
          }
          return;
        }
        case "offline":
        case "remove":
          msg(await (await import("./offline.js")).offline(a === "remove"));
          return;
        case "stash": {
          snapshot();
          const { pattern, volume, effect, wet, tone, fxPad } = p;
          p.scenes[+val("scene")] = {
            pattern,
            drumVolume: p.drumVolume,
            clickVolume: p.clickVolume,
            bandVolume: p.bandVolume,
            volume,
            effect,
            wet,
            tone,
            fxPad,
            pads: p.pads.map((d) => [d.volume, d.pan, d.mute, d.solo]),
          };
          msg("Scene stored");
          break;
        }
        case "recall": {
          const s = p.scenes[+val("scene")];
          if (!s) throw Error("Store this scene before recall");
          schedule(
            "Scene",
            () => {
              snapshot();
              const { pattern, volume, effect, wet, tone, fxPad } = s;
              Object.assign(p, { volume, effect, wet, tone, fxPad, chain: [] });
              for (const k of ["drumVolume", "clickVolume", "bandVolume"])
                if (s[k] != null) p[k] = s[k];
              p.pads.forEach((d, i) => {
                [d.volume, d.pan, d.mute, d.solo] = s.pads[i];
              });
              audio.jump(pattern);
              audio.mix(0.08);
              changed();
            },
            val("when"),
          );
          return;
        }
        case "expand":
          show("live");
          break;
        case "compact":
          root.close();
          root.classList.add(a);
          root.show();
          root.scrollTop = 0;
          break;
        case "stream":
          root.classList.toggle(a);
          root.scrollTop = 0;
          break;
        case "full":
          if (document.fullscreenElement) await document.exitFullscreen();
          else if (document.fullscreenEnabled) {
            await document.documentElement.requestFullscreen();
            // WebKit draws fullscreen above existing dialogs. Reopen on the new top layer.
            if (root.open) {
              root.close();
              root.showModal();
            }
          } else root.classList.toggle("maximised");
          break;
        case "fade":
          return execute({ action: a, value: 0, seconds: 8 });
        default:
          return execute({ action: a });
      }
      changed();
    }),
  );
  const entry = host.entry || new URL(location.href);
  const params = entry.searchParams;
  const linkedPreset =
    params.get("groove") ?? (params.has("sp16") ? params.get("preset") : null);
  const grooveId =
    linkedPreset !== null &&
    /^\d+$/.test(linkedPreset) &&
    presets[Number(linkedPreset)]
      ? Number(linkedPreset)
      : null;
  const kitId =
    params.has("kit") && kits[Number(params.get("kit"))]
      ? Number(params.get("kit"))
      : null;
  if (params.has("band") && backing[Number(params.get("band"))])
    set("band", Number(params.get("band")));
  try {
    const [last, stars, history, finish] = await Promise.all(
      ["current", "fav", "recent", "finish"].map((k) => store(k)),
    );
    fav = stars || [];
    recent = history || [];
    if (finish) {
      root.dataset.finish = finish;
      set("finish", finish);
    }
    if (last) p = validate(last);
    if (sampleIds(p).size)
      await (await import("./samples.js")).hydrate(p, audio, loaded, msg);
    if (entry.hash.startsWith("#beat=")) {
      const linked = await decode(entry.hash.slice(6));
      if (last) protect();
      snapshot();
      p = linked;
      if (p.pads.some((d) => d.id === "silent"))
        msg("Local samples are silent in shared beats.");
    } else if (grooveId !== null) {
      snapshot();
      p = fresh(grooveId);
    }
    if (kitId !== null) {
      snapshot();
      kit(kitId);
    }
    if (
      kitId !== null ||
      grooveId !== null ||
      entry.hash.startsWith("#beat=")
    ) {
      if (last) await store("recovery", last);
      const url = new URL(location.href);
      url.searchParams.delete("kit");
      url.searchParams.delete("groove");
      if (url.searchParams.get("preset") === linkedPreset)
        url.searchParams.delete("preset");
      if (url.hash.startsWith("#beat=")) url.hash = "";
      window.history.replaceState(window.history.state, "", url);
      persist();
    }
  } catch (e) {
    msg(e);
  }
  window.addEventListener("pagehide", () => {
    if (saveTimer) flush();
    audio.panic();
    disconnect();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      release();
      if (saveTimer) flush();
    } else audio.recover();
  });
  return {
    show,
    hide,
    visible: () => root.open,
    landed: (text) => {
      winner = text;
      const due = queue.filter((v) => v.at === "winner");
      queue = queue.filter((v) => v.at !== "winner");
      for (const v of due) v.fn();
      broadcast(lastStep);
      lcd();
      if (p.winner >= 0) hit(p.winner, 1, true);
    },
  };
}
