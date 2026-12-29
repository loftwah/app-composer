// Listen to one explicitly connected input. Never request SysEx.
export function midi(
  root,
  read,
  hit,
  selected,
  changed,
  message,
  execute,
  audio,
) {
  const connect = root.querySelector('[data-do="connect"]');
  const learn = root.querySelector('[data-do="learn"]');
  const device = root.querySelector("#sp-device");
  let access,
    input,
    preferred,
    learning = -1;
  const held = new Map();
  function release(key) {
    const stop = held.get(key);
    if (typeof stop === "function") stop();
    held.delete(key);
  }
  function arm(pad = -1) {
    learning = pad;
    learn.textContent = pad < 0 ? "Learn pad" : "Cancel learn";
    learn.setAttribute("aria-pressed", String(pad >= 0));
    if (pad >= 0) message("Play a note for pad " + (pad + 1));
  }
  const el = (id) => root.querySelector("#sp-" + id);
  const keyName = "sp16-routing-v1";
  let output,
    config = {},
    pulse = 0,
    position = 0,
    previous = 0,
    timer,
    sending = false;
  try {
    config = JSON.parse(localStorage.getItem(keyName)) || {};
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(keyName, JSON.stringify(config));
    } catch {}
  };
  preferred = config.input;
  const channels = Array.from({ length: 16 }, (_, i) => String(i + 1));
  const maps = ["Linear", "Drums", "Custom"];
  function setup(id, options, initial) {
    const field = el(id);
    if (!field) return;
    field.replaceChildren(...options.map((v) => new Option(v, v)));
    field.value = options.includes(config[id]) ? config[id] : initial;
    config[id] = field.value;
    field.onchange = () => {
      if (audio?.playing) execute({ action: "stop" });
      stop();
      config[id] = field.value;
      save();
      sync();
    };
  }
  setup("rx", ["Any", ...channels], "Any");
  setup("tx", channels, "10");
  setup("mode", ["Instrument", "Controller", "Both"], "Instrument");
  setup("inMap", [...maps, "Legacy"], "Legacy");
  setup("outMap", maps, "Drums");
  setup("sync", ["Internal", "Send", "Follow"], "Internal");
  function sync() {
    if (audio) {
      audio.external = !!input && config.sync === "Follow";
      audio.externalInterval = 0;
    }
    previous = pulse = position = 0;
    clearTimeout(timer);
  }
  sync();
  for (const id of ["liveSend", "seqSend", "thru"]) {
    const box = el(id);
    if (!box) continue;
    box.checked = id === "thru" ? false : config[id] !== false;
    box.onchange = () => {
      if (id !== "thru") {
        config[id] = box.checked;
        save();
      }
    };
  }
  function mapping(name) {
    const notes = Array.from({ length: 16 }, (_, i) => 36 + i);
    if (name === "Drums")
      return [36, 38, 42, 46, 39, 37, 45, 50, 56, 70, 49, 51, 35, 75, 76, 81];
    if (name === "Custom")
      for (const [note, i] of Object.entries(read().midi)) {
        const other = notes.indexOf(+note);
        if (other >= 0) notes[other] = notes[i];
        notes[i] = +note;
      }
    return notes;
  }
  const activity = (text) => {
    if (el("activity")) el("activity").textContent = text;
  };
  function send(data, time) {
    if (!output) return;
    try {
      output.send(data, time);
    } catch {
      message("MIDI output lost. Reconnect the port.");
    }
  }
  // Web MIDI takes performance timestamps. Pin one origin per transport run
  // instead of adding the main thread's wake-up jitter to each individual hit.
  let origin;
  function timestamp(at) {
    const now = performance.now();
    const estimate = now - audio.ctx.currentTime * 1000;
    if (
      origin === undefined ||
      Math.abs(estimate - origin) > 500 ||
      audio.external
    )
      origin = estimate;
    return Math.max(now, origin + at * 1000);
  }
  function noteOut(i, v, when = performance.now()) {
    if (!output) return;
    const n = mapping(config.outMap)[i],
      ch = +config.tx - 1;
    send([144 + ch, n, Math.max(1, Math.round(v * 127))], when);
    send([128 + ch, n, 0], when + 25);
    activity("Out " + n);
  }
  function stop() {
    origin = undefined;
    clearTimeout(timer);
    for (const k of held.keys()) release(k);
    try {
      output?.clear?.();
    } catch {}
    if (sending) send([252]);
    sending = false;
    if (output) {
      send([175 + Number(config.tx), 123, 0]);
      send([175 + Number(config.tx), 120, 0]);
    }
  }
  const route = {
    mapping,
    ahead: () =>
      output && (config.sync === "Send" || config.mode !== "Instrument")
        ? 0.26
        : 0.095,
    local: () => !output || config.mode !== "Controller",
    live(i, v, d) {
      if (config.mode !== "Instrument" && el("liveSend")?.checked)
        noteOut(i, v, performance.now() + 1000 * d);
    },
    sequence(i, v, t) {
      if (config.mode !== "Instrument" && el("seqSend")?.checked)
        noteOut(i, v, timestamp(t));
    },
    clock(t, dt, step) {
      if (config.sync !== "Send" || !output || step < 0) return;
      const start = timestamp(t);
      if (!sending) {
        send([250], start);
        sending = true;
      }
      for (let i = 0; i < 6; i++) send([248], start + (i * dt * 1000) / 6);
    },
    stop,
  };
  if (audio) audio.route = route;
  if (el("out")) {
    el("out").onchange = () => {
      config.output = el("out").value;
      save();
      refresh();
    };
    el("testNote").onclick = () =>
      output ? noteOut(selected(), 0.75) : message("Choose an output first.");
    el("resetMap").onclick = () => {
      read().midi = {};
      arm();
      changed();
      message("Learned notes cleared.");
    };
    window.addEventListener("pagehide", stop);
    window.addEventListener("blur", () => {
      for (const k of held.keys()) release(k);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && (output || input)) execute({ action: "stop" });
    });
  }
  function watch() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      execute({ action: "stop" });
      previous = 0;
      message("Clock lost. Restart the sender.");
    }, 600);
  }
  function receive({
    data: [status, note, value],
    timeStamp = performance.now(),
  }) {
    if (!input) return;
    if (status >= 240 && config.sync === "Send") return;
    if (audio?.external) {
      if (status === 242) {
        position = note + 128 * value;
        pulse = 0;
        return;
      }
      if (status === 250 || status === 251) {
        if (status === 250) position = 0;
        pulse = previous = 0;
        execute({ action: "stop" });
        execute({ action: "play" });
        watch();
        return;
      }
      if (status === 248 && audio.playing) {
        watch();
        const dt = (timeStamp - previous) * 0.006;
        if (previous && dt >= 0.0625 && dt <= 0.375)
          audio.externalInterval = audio.externalInterval
            ? 0.8 * audio.externalInterval + 0.2 * dt
            : dt;
        previous = timeStamp;
        if (pulse++ % 6 === 0) {
          const p = read();
          const order = p.chain?.length ? p.chain : [p.pattern];
          let offset =
            position %
            order.reduce((sum, id) => sum + p.patterns[id].length, 0);
          for (const [index, id] of order.entries()) {
            if (offset < p.patterns[id].length) {
              audio.chainIndex = index;
              p.pattern = id;
              break;
            }
            offset -= p.patterns[id].length;
          }
          audio.step = offset;
          audio.absolute = position++;
          audio.tick(true);
          if (pulse % 24 === 1)
            activity(
              "Clock " +
                Math.round(15 / (audio.externalInterval || 15 / p.bpm)) +
                " BPM",
            );
        }
        return;
      }
    }
    if (status === 250 || status === 251) return execute({ action: "play" });
    if (
      status < 240 &&
      config.rx &&
      config.rx !== "Any" &&
      (status & 15) !== +config.rx - 1
    )
      return;
    if (status === 252) return execute({ action: "stop" });
    const type = status & 240,
      key = (status & 15) * 128 + note;
    if (type === 128 || (type === 144 && value === 0)) return release(key);
    const p = read();
    if (type === 176) {
      if (note === 120 || note === 123) {
        for (const key of held.keys()) release(key);
        return;
      }
      if (note !== 7 && note !== 74) return;
      p[note === 7 ? "volume" : "tone"] = value / 127;
      changed();
    }
    if (type !== 144 || !(value > 0)) return;
    if (learning >= 0) {
      for (const n in p.midi) if (p.midi[n] === learning) delete p.midi[n];
      p.midi[note] = learning;
      if (el("inMap")) {
        config.inMap = el("inMap").value = "Custom";
        save();
      }
      message("Note " + note + " plays pad " + (learning + 1));
      arm();
      changed();
    }
    const pad =
      config.inMap === "Drums"
        ? mapping("Drums").indexOf(note)
        : config.inMap === "Custom"
          ? mapping("Custom").indexOf(note)
          : config.inMap === "Linear"
            ? note - 36
            : (p.midi[note] ?? note - 36);
    activity("In " + note);
    if (pad >= 0 && pad < 16 && el("thru")?.checked) noteOut(pad, value / 127);
    if (pad >= 0 && pad < 16) {
      release(key);
      held.set(key, hit(pad, value / 127, key));
    }
  }
  function select(next) {
    if (input !== next) {
      if (input && audio?.external) execute({ action: "stop" });
      stop();
      if (input) {
        input.onmidimessage = null;
        input.close?.().catch(() => {});
      }
      for (const key of held.keys()) release(key);
      arm();
      input = next;
      if (input) input.onmidimessage = receive;
    }
    learn.disabled = !input;
    device.value = input?.id || "";
  }
  function refresh() {
    const inputs = Array.from(access?.inputs.values() || []).filter(
      (i) => i.state !== "disconnected",
    );
    device.replaceChildren(
      new Option(inputs.length ? "Choose an input" : "No input", ""),
    );
    for (const port of inputs)
      device.add(new Option(port.name || "MIDI input", port.id));
    device.disabled = !inputs.length;
    if (preferred === undefined && inputs.length === 1)
      preferred = inputs[0].id;
    select(inputs.find((i) => i.id === preferred));
    if (el("out")) {
      const ports = Array.from(access?.outputs?.values() || []).filter(
        (o) => o.state !== "disconnected" && (!input || o.name !== input.name),
      );
      const next = ports.find((o) => o.id === config.output);
      if (next !== output) {
        stop();
        output = next;
      }
      if (output && input && output.name === input.name) output = undefined;
      el("out").replaceChildren(
        new Option("Off", ""),
        ...ports.map((o) => new Option(o.name, o.id)),
      );
      el("out").value = output?.id || "";
    }
    if (audio) audio.external = !!input && config.sync === "Follow";
    connect.textContent = access ? "Disconnect MIDI" : "Connect MIDI";
  }
  connect.onclick = async () => {
    if (access) {
      access.onstatechange = null;
      access = null;
      preferred = undefined;
      refresh();
      return;
    }
    if (!navigator.requestMIDIAccess)
      return message("This browser has no MIDI input. Try Chrome.");
    connect.disabled = true;
    try {
      access = await navigator.requestMIDIAccess({ sysex: false });
      access.onstatechange = refresh;
      refresh();
    } catch {
      message("Couldn’t connect. Check MIDI access in your browser.");
    } finally {
      connect.disabled = false;
    }
  };
  learn.onclick = () => arm(learning < 0 ? selected() : -1);
  device.onchange = () => {
    preferred = config.input = device.value;
    save();
    refresh();
  };
  refresh();
  route.exportFile = () => audio.exportMidi(mapping(config.outMap), +config.tx);
  return route;
}
