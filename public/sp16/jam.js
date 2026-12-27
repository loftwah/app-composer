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
 <div class="sp-row"><label>Play along<select id="sp-band"></select></label></div>
 <p id="jam-tip"></p>
 <div class="sp-row">
 <label>Start bar<input id="sp-bandStart" type="number" step="1" min="1" max="16" value="1"></label>
 <label>Loop bars<input id="sp-bandBars" type="number" step="1" min="1" max="16" value="8"></label>
 </div>
 <div class="sp-row"><button data-do="backing">Play drumless</button><button data-do="join">Add drum loop</button><button data-do="unplug">Drums only</button></div>
 <hr>
 <label>Drumless tracks on YouTube<select id="jam-video"></select></label>
 <p id="jam-credit"></p>
 <div class="sp-row"><button id="jam-link">Link player ↗</button><button id="jam-match">Match BPM</button><button id="jam-open">YouTube only ↗</button></div>
 <p>Link the player to match BPM and use the Backing fader. Start the video in its window, then return here. YouTube only uses its own volume. Check streaming rights.</p>
 <details id="jam-local"><summary>Use your own backing track</summary>
 <label>Your own backing track<input type="file" accept="audio/*"></label>
 <audio controls preload="metadata"></audio>
 <canvas hidden id="jam-wave" width="640" height="88" aria-label="Waveform. Tap to seek or use the player controls."></canvas>
 <p role="status" id="jam-estimate"></p>
 <div class="sp-row"><label>Track BPM<input id="jam-bpm" type="number" min="40" max="240" step="0.1"></label>
 <label>Speed<select id="jam-speed"><option value="1">100%</option><option value=".9">90%</option><option value=".75">75%</option><option value=".5">50%</option><option value="1.1">110%</option></select></label>
 <button id="jam-set">Set BPM</button></div>
 <p>Set BPM uses the selected speed. The player runs on a separate clock. Mark the first beat with In.</p>
 <div class="sp-row"><button id="jam-in">In</button><button id="jam-out">Out</button><label><input id="jam-loop" type="checkbox"> Loop</label><button id="jam-reset">Whole file</button></div>
 <div class="sp-row"><button id="jam-cue">Cue In</button><button id="jam-back">−20 ms</button><button id="jam-ahead">+20 ms</button><button id="jam-clear">Unload</button></div>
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
    const idChannel = channel;
    channel.onmessage = ({ data }) => {
      if (!channel || channel !== idChannel) return;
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
    stopLocal();
    tempo(current()[1]);
    el("#jam-link").textContent = "Close player";
  };
  backing.forEach((s, i) =>
    el("#sp-band").add(
      new Option(s.bpm + " · " + s.style + " · " + s.title, i),
    ),
  );
  function info(index) {
    const song = backing[index];
    if (!song) return;
    const tip = el("#jam-tip");
    const summary =
      song.key +
      " · " +
      song.bars.length +
      " bars · " +
      song.bpm +
      " BPM. " +
      song.tip;
    if (tip.textContent !== summary) {
      tip.textContent = summary;
      el("#sp-bandStart").max = el("#sp-bandBars").max = song.bars.length;
    }
  }
  info(0);
  tracks.forEach(([genre, bpm], i) =>
    list.add(new Option(genre + " · " + bpm + " BPM", i)),
  );
  const current = () => tracks[list.selectedIndex];
  list.onchange = () => {
    closePlayer();
    el("#jam-credit").textContent =
      current()[3] || "Drumless Backing Tracks · Drum! Drum! Drum!";
  };
  list.onchange();
  el("#jam-match").onclick = () => tempo(current()[1]);
  el("#jam-open").onclick = () => {
    closePlayer();
    stopLocal();
    tempo(current()[1]);
    window.open(
      "https://www.youtube.com/watch?v=" + current()[2],
      "_blank",
      "noopener,noreferrer,popup,width=840,height=540",
    );
  };
  const stopLocal = localTrack(el, player, file, tempo, notify);
  player.onplay = () => {
    if (player.paused) return;
    closePlayer();
    tempo();
  };
  return {
    info,
    level,
    stop() {
      stopLocal();
      closePlayer();
    },
  };
}
// Analyse only short, user-selected files. Playback remains native if a
// browser cannot decode the file for the waveform or the file exceeds budget.
function analyse(samples, rate, width) {
  const peaks = new Float32Array(width);
  const hop = Math.round(rate / 100);
  const attacks = new Float32Array(Math.ceil(samples.length / hop));
  let power = 0,
    last = 0;
  for (let i = 0; i < samples.length; i++) {
    const j = Math.floor((i * width) / samples.length);
    peaks[j] = Math.max(peaks[j], Math.abs(samples[i]));
    power += samples[i] * samples[i];
    if ((i + 1) % hop === 0) {
      const rms = Math.sqrt(power / hop);
      attacks[Math.floor(i / hop)] = Math.max(0, rms - last);
      last = rms;
      power = 0;
    }
  }
  // Compare onset energy at candidate beat intervals. Use cosine similarity
  // rather than raw overlap, so the loudest transient cannot set the tempo.
  let best = 0,
    bpm = 0;
  if (attacks.length >= 400)
    for (let lag = 33; lag <= 100; lag++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = lag; i < attacks.length; i++) {
        const x = attacks[i],
          y = attacks[i - lag];
        xx += x * x;
        yy += y * y;
        xy += x * y;
      }
      const score = xy / Math.sqrt(xx * yy);
      if (score > best) {
        best = score;
        bpm = Math.round((60 * rate) / (hop * lag));
      }
    }
  return { peaks, bpm: best > 0.17 ? bpm : 0 };
}
function localTrack(el, player, file, tempo, notify) {
  const canvas = el("#jam-wave"),
    ctx = canvas.getContext("2d");
  const readout = el("#jam-estimate"),
    input = el("#jam-bpm");
  const loop = el("#jam-loop"),
    speed = el("#jam-speed");
  let url,
    peaks,
    start = 0,
    end = 0,
    frame = 0,
    decoding = false,
    stopped = false;
  function paint() {
    if (!peaks) return;
    const w = canvas.width,
      h = canvas.height,
      scale = w / player.duration;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#184641";
    ctx.fillRect(start * scale, 0, (end - start) * scale, h);
    ctx.fillStyle = "#8de6bf";
    peaks.forEach((value, x) => {
      const height = Math.min(h, Math.max(2, h * value));
      ctx.fillRect(x, (h - height) / 2, 1, height);
    });
    ctx.fillStyle = "#ffb253";
    ctx.fillRect(player.currentTime * scale, 0, 3, h);
  }
  function marks() {
    const full = start === 0 && end === player.duration;
    player.loop = loop.checked && full;
    el("#jam-in").textContent = "In " + start.toFixed(2) + " s";
    el("#jam-out").textContent = "Out " + end.toFixed(2) + " s";
    if (
      loop.checked &&
      (player.currentTime < start || player.currentTime >= end)
    )
      player.currentTime = start;
    paint();
  }
  function seek(t) {
    if (!end) return;
    player.currentTime = Math.max(
      loop.checked ? start : 0,
      Math.min(loop.checked ? end : player.duration, t),
    );
    paint();
  }
  function limit() {
    if (
      loop.checked &&
      !player.loop &&
      end &&
      player.currentTime >= end &&
      !player.seeking
    ) {
      player.currentTime = start;
    }
  }
  function follow() {
    cancelAnimationFrame(frame);
    if (player.paused || !loop.checked || player.loop) return;
    limit();
    frame = requestAnimationFrame(follow);
  }
  function clear() {
    player.pause();
    cancelAnimationFrame(frame);
    player.removeAttribute("src");
    player.load();
    if (url) URL.revokeObjectURL(url);
    url = peaks = null;
    canvas.hidden = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    input.value = readout.textContent = "";
    start = end = 0;
    speed.value = "1";
    player.playbackRate = 1;
    loop.checked = false;
    marks();
  }
  file.onchange = () => {
    const f = file.files[0];
    if (!f) return;
    clear();
    url = URL.createObjectURL(f);
    player.src = url;
  };
  player.onloadedmetadata = async () => {
    const current = url,
      f = file.files[0];
    if (!current || !f || !Number.isFinite(player.duration)) return;
    end = player.duration;
    marks();
    if (decoding || end > 360 || f.size > 32 * 1024 * 1024) {
      readout.textContent =
        "Enter the BPM by ear. Waveforms use files up to six minutes and 32 MiB, one at a time.";
      return;
    }
    decoding = true;
    readout.textContent = "Listening for the pulse…";
    try {
      const decoder = new OfflineAudioContext(1, 1, 11025);
      const buffer = await decoder.decodeAudioData(await f.arrayBuffer());
      if (current !== url) return;
      const analysis = analyse(
        buffer.getChannelData(0),
        buffer.sampleRate,
        canvas.width,
      );
      peaks = analysis.peaks;
      canvas.hidden = false;
      paint();
      if (analysis.bpm && !input.value) {
        input.value = analysis.bpm;
        readout.textContent =
          "Estimate " + analysis.bpm + " BPM. Check for half or double time.";
      } else
        readout.textContent = analysis.bpm
          ? ""
          : "No clear pulse. Enter the BPM by ear.";
    } catch {
      if (current === url)
        readout.textContent =
          "Waveform unavailable. Try the player and enter the BPM.";
    } finally {
      decoding = false;
    }
  };
  player.onerror = () => {
    if (url) notify("Try a WAV or MP3 your browser can play.");
  };
  canvas.onclick = (e) =>
    seek((e.offsetX / canvas.clientWidth) * player.duration);
  el("#jam-back").onclick = () => seek(player.currentTime - 0.02);
  el("#jam-ahead").onclick = () => seek(player.currentTime + 0.02);
  el("#jam-cue").onclick = () => seek(start);
  el("#jam-in").onclick = () => {
    if (!end) return;
    if (player.currentTime > end - 0.25)
      return notify("Leave at least a quarter second before Out.");
    start = player.currentTime;
    marks();
    follow();
  };
  el("#jam-out").onclick = () => {
    if (!end) return;
    if (player.currentTime < start + 0.25)
      return notify("Move at least a quarter second past In.");
    end = player.currentTime;
    marks();
    follow();
  };
  el("#jam-reset").onclick = () => {
    if (!end) return;
    start = 0;
    end = player.duration;
    marks();
    follow();
  };
  el("#jam-clear").onclick = () => {
    clear();
    file.value = "";
  };
  el("#jam-set").onclick = () => {
    const bpm = input.valueAsNumber * player.playbackRate;
    if (!(bpm >= 40 && bpm <= 240))
      return notify("Choose a speed and tempo that give 40 to 240 BPM.");
    tempo(Math.round(bpm * 10) / 10);
  };
  loop.onchange = () => {
    marks();
    follow();
  };
  speed.onchange = () => {
    player.playbackRate = +speed.value;
  };
  player.addEventListener("play", () => {
    if (!player.paused) stopped = false;
    follow();
  });
  player.ontimeupdate = () => {
    limit();
    paint();
  };
  player.onseeked = paint;
  player.onended = () => {
    if (!stopped && loop.checked && url && player.ended) {
      player.currentTime = start;
      player.play().catch(() => notify("Press play to resume."));
    }
  };
  return () => {
    stopped = true;
    player.pause();
    cancelAnimationFrame(frame);
  };
}
