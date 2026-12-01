import { createPlayer } from "./player.mjs";
import { preferenceNote, textures } from "./signal.mjs";

const output = document.querySelector("#output");
const choose = document.querySelector("#choose-output");
const acknowledgement = document.querySelector("#checked-output");
const help = document.querySelector("#output-help");
const status = document.querySelector("#status");
const stop = document.querySelector("#stop");
const sounds = { a: document.querySelector("#sound-a"), b: document.querySelector("#sound-b") };
const buttons = [...document.querySelectorAll("[data-play]")];
const devices = navigator.mediaDevices;
const routes = new Map();
const audioAvailable = typeof AudioContext !== "undefined" && typeof AudioContext.prototype.setSinkId === "function";
let playing = false;
let routeRevision = 0;

function updateControls() {
  const physical = output.value !== "silent";
  acknowledgement.parentElement.hidden = !physical;
  const ready = audioAvailable && (!physical || (routes.has(output.value) && acknowledgement.checked));
  for (const button of buttons) button.disabled = playing || !ready;
  for (const field of Object.values(sounds)) field.disabled = playing;
  stop.disabled = !playing;
  output.disabled = playing;
  choose.disabled = playing;
}

function disarm() {
  acknowledgement.checked = false;
  updateControls();
}

const player = createPlayer({
  createContext: () => new AudioContext({ sinkId: { type: "none" } }),
  visible: () => document.visibilityState === "visible",
  notify(message, active) {
    playing = active;
    status.textContent = message;
    updateControls();
  },
  invalidate: disarm,
});

function addRoute(device) {
  const id = device.deviceId;
  if (device.kind !== "audiooutput" || !device.label || !id || ["silent", "default", "communications"].includes(id)) return;
  if (!routes.has(id)) output.append(new Option(device.label, id));
  routes.set(id, device.label);
  help.textContent = "Physical output uses the named device. The browser can’t measure sound pressure or detect every system-level change.";
}

async function refreshRoutes() {
  const revision = ++routeRevision;
  for (const option of [...output.options].slice(1)) option.remove();
  routes.clear();
  output.value = "silent";
  disarm();
  const entries = await devices?.enumerateDevices().catch(() => []);
  if (revision !== routeRevision) return;
  for (const device of entries ?? []) addRoute(device);
}

for (const [key, field] of Object.entries(sounds)) {
  for (const [id, texture] of Object.entries(textures)) field.append(new Option(texture.name, id));
  field.value = key === "a" ? "rain" : "breeze";
}

output.onchange = disarm;
acknowledgement.onchange = updateControls;
for (const button of buttons) {
  button.onclick = () => {
    if (output.value !== "silent" && (!acknowledgement.checked || !routes.has(output.value))) return;
    void player.play(sounds[button.dataset.play].value, output.value);
  };
}
stop.onclick = () => player.stop();
choose.hidden = !audioAvailable || typeof devices?.selectAudioOutput !== "function";
choose.onclick = async () => {
  try {
    const device = await devices.selectAudioOutput();
    addRoute(device);
    if (routes.has(device.deviceId)) output.value = device.deviceId;
  } catch {
    status.textContent = "No output was selected.";
  }
  disarm();
};

function interrupt(message) {
  player.stop(message);
  disarm();
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") interrupt("Stopped when the tab went into the background.");
});
window.addEventListener("blur", () => interrupt("Stopped when this window lost focus."));
window.addEventListener("pagehide", () => interrupt("Stopped when the page closed."));
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && playing) player.stop();
});
devices?.addEventListener("devicechange", () => {
  interrupt("Output devices changed. Choose an output again.");
  void refreshRoutes();
});

document.querySelector("#download").onclick = () => {
  const selected = document.querySelector("[name='preference']:checked")?.value ?? "skip";
  const text = preferenceNote(sounds.a.value, sounds.b.value, selected);
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "tinnitus-lab-sound-preference.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

document.querySelector("#bench-controls").hidden = false;
updateControls();
if (audioAvailable) void refreshRoutes();
else status.textContent = "This browser can’t verify the audio route. Playback is disabled.";
