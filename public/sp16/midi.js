// Listen to one explicitly connected input. Never request SysEx.
export function midi(root, read, hit, selected, changed, message, execute) {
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
  function receive({ data: [status, note, value] }) {
    if (!input) return;
    if (status === 250 || status === 251) return execute({ action: "play" });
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
      p.midi[note] = learning;
      message("Note " + note + " plays pad " + (learning + 1));
      arm();
      changed();
    }
    const pad = p.midi[note] ?? note - 36;
    if (pad >= 0 && pad < 16) {
      release(key);
      held.set(key, hit(pad, value / 127, key));
    }
  }
  function select(next) {
    if (input !== next) {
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
    preferred = device.value;
    refresh();
  };
  refresh();
}
