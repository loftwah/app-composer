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
 <label>Drumless practice tracks<select></select></label>
 <p></p>
 <div class="sp-row"><button id="jam-match">Match BPM</button><button id="jam-open">Match & open YouTube ↗</button></div>
 <p>Start the video, then click back here to play. Matching tempo leaves the downbeat to you. Check the creator’s terms before streaming.</p>
 <hr>
 <label>Your own backing track<input type="file" accept="audio/*"></label>
 <audio controls preload="metadata"></audio>
 <div class="sp-row"><label>Track BPM<input type="number" min="40" max="240" step="0.1"></label><button id="jam-set">Set BPM</button><label><input type="checkbox"> Loop</label><button id="jam-clear">Unload</button></div>
 <p>Local audio stays in this tab and out of exports. Stop All also stops local playback.</p>`;
  const el = (s) => container.querySelector(s);
  const player = el("audio"),
    list = el("select"),
    file = el("[type=file]");
  player.volume = 0.4;
  tracks.forEach(([genre, bpm], i) =>
    list.add(new Option(genre + " · " + bpm + " BPM", i)),
  );
  const current = () => tracks[list.selectedIndex];
  list.onchange = () =>
    (el("p").textContent =
      current()[3] || "Drumless Backing Tracks · Drum! Drum! Drum!");
  list.onchange();
  el("#jam-match").onclick = () => tempo(current()[1]);
  el("#jam-open").onclick = () => {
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
  return () => player.pause();
}
