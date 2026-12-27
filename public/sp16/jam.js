import { backing } from "./backing.js";
// Artist-published tempos. Opening a link is the only external request.
const tracks = [
  [
    "Neo soul",
    84,
    "2syyBk-iLjU",
    "Free Music Resources · Cristian R. Villagra",
  ],
  ["Funk groove", 100, "21QQQUeLhlM"],
  ["Hip hop", 105, "H0CurEZ8Ylw"],
  ["Funk with cues", 125, "dtc1JqPjneI"],
  ["Reggae dub", 140, "lvCGDLwEUHg"],
  ["Metal", 155, "cRbmFtsBEyM"],
];
export function jam(container, tempo, notify) {
  container.innerHTML = `
 <div class="sp-row"><label>In sync · eight bars<select id="sp-band"></select></label></div>
 <div class="sp-row"><button data-do="backing">Play drumless</button><button data-do="join">Add drum loop</button><button data-do="unplug">Drums only</button></div>
 <hr>
 <label>Drumless tracks on YouTube<select id="jam-video"></select></label>
 <p></p>
 <div class="sp-row"><button id="jam-link">Link player ↗</button><button id="jam-match">Match BPM</button><button id="jam-open">YouTube only ↗</button></div>
 <p>Link the player to match BPM and use the Backing fader. Start the video in its window, then return here. YouTube only uses its own volume. Check streaming rights.</p>
 <details id="jam-local"><summary>Use your own backing track</summary>
 <label>Your own backing track<input type="file" accept="audio/*"></label>
 <audio controls preload="metadata"></audio>
 <div class="sp-row"><label>Track BPM<input type="number" min="40" max="240" step="0.1"></label><button id="jam-set">Set BPM</button><label><input type="checkbox"> Loop</label><button id="jam-clear">Unload</button></div>
 <p>Local audio stays in this tab and out of exports. Stop All also stops local playback.</p></details>`;
  const el = (s) => container.querySelector(s);
  const player = el("audio"),
    list = el("#jam-video"),
    file = el("[type=file]");
  let volume, channel, popup;
  function level(value) {
    if (volume === value) return;
    volume = value;
    if (player.volume !== value) player.volume = value;
    const percent = Math.round(100 * value);
    if (channel && percent !== channel.last) {
      channel.last = percent;
      channel.postMessage({ volume: percent });
    }
  }
  function unlink() {
    channel?.close();
    channel = null;
    popup = null;
    el("#jam-link").textContent = "Link player ↗";
  }
  function closePlayer() {
    if (popup && !popup.closed) popup.close();
    unlink();
  }
  window.addEventListener("pagehide", closePlayer);
  el("#jam-link").onclick = () => {
    if (popup && !popup.closed) {
      closePlayer();
      return;
    }
    unlink();
    if (!window.BroadcastChannel || !crypto.randomUUID)
      return notify("Try YouTube only in this browser.");
    const id = crypto.randomUUID();
    channel = new BroadcastChannel("jam-" + id);
    channel.onmessage = ({ data }) => {
      if (data === "ready")
        channel.postMessage({
          video: current()[2],
          volume: Math.round(volume * 100),
        });
      if (data === "left") unlink();
      if (data === "error") notify("Player unavailable. Try YouTube only.");
    };
    popup = window.open(
      "/sp16/youtube.html#" + id,
      "_blank",
      "popup,width=740,height=480",
    );
    if (!popup) {
      unlink();
      return notify("Allow the player window and try again.");
    }
    player.pause();
    tempo(current()[1]);
    el("#jam-link").textContent = "Close player";
  };
  backing.forEach((s, i) =>
    el("#sp-band").add(new Option(s.bpm + " BPM · " + s.title, i)),
  );
  tracks.forEach(([genre, bpm], i) =>
    list.add(new Option(genre + " · " + bpm + " BPM", i)),
  );
  const current = () => tracks[list.selectedIndex];
  list.onchange = () => {
    closePlayer();
    el("p").textContent =
      current()[3] || "Drumless Backing Tracks · Drum! Drum! Drum!";
  };
  list.onchange();
  el("#jam-match").onclick = () => tempo(current()[1]);
  el("#jam-open").onclick = () => {
    closePlayer();
    player.pause();
    tempo(current()[1]);
    window.open(
      "https://www.youtube.com/watch?v=" + current()[2],
      "_blank",
      "noopener,noreferrer,popup,width=840,height=540",
    );
  };
  el("#jam-set").onclick = () => {
    const bpm = el("[type=number]").valueAsNumber;
    if (!(bpm >= 40 && bpm <= 240))
      return notify("Enter a tempo from 40 to 240 BPM");
    tempo(Math.round(bpm * 10) / 10);
  };
  let url;
  function clear() {
    player.pause();
    player.removeAttribute("src");
    player.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  file.onchange = () => {
    const f = file.files[0];
    if (!f) return;
    clear();
    url = URL.createObjectURL(f);
    player.src = url;
  };
  player.onerror = () => {
    if (url) notify("Try a WAV or MP3 your browser can play.");
  };
  el("[type=checkbox]").onchange = (e) => (player.loop = e.target.checked);
  el("#jam-clear").onclick = () => {
    clear();
    file.value = "";
  };
  player.onplay = () => {
    closePlayer();
    tempo();
  };
  return {
    level,
    stop() {
      player.pause();
      closePlayer();
    },
  };
}
